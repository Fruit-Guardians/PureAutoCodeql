"""Deterministic, reference-query-only Golden Case baseline runner.

The runner writes databases and SARIF only below a TemporaryDirectory. The
semantic section of its report is stable/comparable; runtime timing and host
details are kept under a separate runtime section.
"""

from __future__ import annotations

import argparse
import json
import platform
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse


MANIFEST_SCHEMA_VERSION = "golden.manifest/v1"
CASE_SCHEMA_VERSION = "golden.case/v1"
REPORT_SCHEMA_VERSION = "golden.baseline/v1"
MAX_DIAGNOSTIC_CHARS = 8_192


def load_manifest(path: Path) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    validate_manifest(payload)
    return payload


def validate_manifest(payload: Any) -> None:
    if not isinstance(payload, dict) or payload.get("manifest_schema_version") != MANIFEST_SCHEMA_VERSION:
        raise ValueError("manifest_schema_version must be golden.manifest/v1")
    cases = payload.get("cases")
    if not isinstance(cases, list) or not cases:
        raise ValueError("manifest cases must be a non-empty list")
    seen: set[str] = set()
    for case in cases:
        if not isinstance(case, dict):
            raise ValueError("each Golden Case must be an object")
        required = {
            "case_schema_version", "case_id", "fixture_root", "language", "cwe",
            "vulnerability_category", "description", "source", "build", "reference",
            "expected", "timeout_seconds", "platforms", "extractor_preconditions", "provenance",
        }
        missing = required - case.keys()
        if missing:
            raise ValueError(f"{case.get('case_id', '<unknown>')} missing fields: {sorted(missing)}")
        case_id = case["case_id"]
        if case["case_schema_version"] != CASE_SCHEMA_VERSION or not isinstance(case_id, str) or not case_id:
            raise ValueError(f"invalid case schema or id: {case_id!r}")
        if case_id in seen:
            raise ValueError(f"duplicate case id: {case_id}")
        seen.add(case_id)
        if not isinstance(case["timeout_seconds"], int) or case["timeout_seconds"] <= 0:
            raise ValueError(f"{case_id} timeout_seconds must be positive")
        source = case["source"]
        if not isinstance(source, dict) or not source.get("vulnerable") or not source.get("fixed"):
            raise ValueError(f"{case_id} must define vulnerable and fixed source roots")
        build = case["build"]
        if not isinstance(build, dict) or build.get("mode") not in {"none", "autobuild", "manual"}:
            raise ValueError(f"{case_id} has an invalid build mode")
        reference = case["reference"]
        if not isinstance(reference, dict) or not reference.get("query") or not reference.get("qlpack"):
            raise ValueError(f"{case_id} must define reference query and qlpack")
        expected = case["expected"]
        if not isinstance(expected, dict) or "vulnerable" not in expected or "fixed" not in expected:
            raise ValueError(f"{case_id} must define vulnerable and fixed expectations")
        for variant in ("vulnerable", "fixed"):
            expectation = expected[variant]
            if not isinstance(expectation, dict):
                raise ValueError(f"{case_id}/{variant} expectation must be an object")
            for field in ("min_results", "max_results", "min_code_flows", "max_code_flows", "requires_code_flow", "rule_id"):
                if field not in expectation:
                    raise ValueError(f"{case_id}/{variant} missing {field}")
            if expectation["min_results"] > expectation["max_results"]:
                raise ValueError(f"{case_id}/{variant} result bounds are inverted")
            if expectation["min_code_flows"] > expectation["max_code_flows"]:
                raise ValueError(f"{case_id}/{variant} code-flow bounds are inverted")
        for path_value in (
            case["fixture_root"],
            source["vulnerable"],
            source["fixed"],
            reference["query"],
            reference["qlpack"],
        ):
            if not isinstance(path_value, str) or not path_value or Path(path_value).is_absolute() or ".." in Path(path_value).parts:
                raise ValueError(f"{case_id} contains an unsafe relative path: {path_value!r}")


def run_baseline(manifest_path: Path, output_path: Path, codeql: str | None = None) -> dict[str, Any]:
    manifest = load_manifest(manifest_path)
    executable = codeql or shutil.which("codeql")
    started_at = datetime.now(timezone.utc).isoformat()
    started = time.monotonic()
    tool = collect_tool_info(executable)
    semantic_cases: list[dict[str, Any]] = []
    runtime_cases: list[dict[str, Any]] = []

    for case in manifest["cases"]:
        semantic, runtime = run_case(manifest_path.parent, case, executable, tool)
        semantic_cases.append(semantic)
        runtime_cases.append(runtime)

    all_passed = executable is not None and all(case["passed"] for case in semantic_cases)
    report = {
        "report_schema_version": REPORT_SCHEMA_VERSION,
        "manifest_schema_version": manifest["manifest_schema_version"],
        "tool": tool,
        "semantic": {
            "all_passed": all_passed,
            "cases": semantic_cases,
        },
        "runtime": {
            "started_at": started_at,
            "duration_ms": round((time.monotonic() - started) * 1000),
            "platform": platform.platform(),
            "python": platform.python_version(),
            "cases": runtime_cases,
        },
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return report


def collect_tool_info(executable: str | None) -> dict[str, Any]:
    if executable is None:
        return {"codeql_cli": None, "extractors": [], "extractor_versions": {}, "available": False}
    version = run_command([executable, "version"], Path.cwd(), 30)
    languages = run_command([executable, "resolve", "languages"], Path.cwd(), 30)
    extractors = sorted(
        {
            line.strip().split(" (", 1)[0]
            for line in languages["stdout"].splitlines()
            if line.strip() and not line.lstrip().startswith(("{", "["))
        }
    )
    codeql_version = first_line(version["stdout"] or version["stderr"])
    return {
        "available": version["status"] == "passed" and languages["status"] == "passed",
        "codeql_cli": codeql_version,
        "extractors": extractors,
        "extractor_versions": {language: codeql_version for language in extractors},
    }


def run_case(case_root: Path, case: dict[str, Any], executable: str | None, tool: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    case_id = case["case_id"]
    fixture = (case_root / case["fixture_root"]).resolve()
    query = (fixture / case["reference"]["query"]).resolve()
    source_roots = {
        "vulnerable": (fixture / case["source"]["vulnerable"]).resolve(),
        "fixed": (fixture / case["source"]["fixed"]).resolve(),
    }
    semantic: dict[str, Any] = {
        "case_id": case_id,
        "case_schema_version": case["case_schema_version"],
        "language": case["language"],
        "cwe": case["cwe"],
        "reference_query": case["reference"]["query"],
        "reference_qlpack": case["reference"]["qlpack"],
        "build_mode": case["build"]["mode"],
        "timeout_seconds": case["timeout_seconds"],
        "tool_version": tool["codeql_cli"],
        "expected": case["expected"],
        "vulnerable": {"result_count": None, "code_flow_count": None, "matched": False},
        "fixed": {"result_count": None, "code_flow_count": None, "matched": False},
        "passed": False,
    }
    runtime: dict[str, Any] = {"case_id": case_id, "failure_classification": None, "compile": None, "variants": {}}
    if executable is None:
        runtime["failure_classification"] = "tool_missing"
        runtime["error"] = "CodeQL CLI is not installed"
        return semantic, runtime
    if case["language"] not in tool["extractors"]:
        runtime["failure_classification"] = "extractor_missing"
        runtime["error"] = f"extractor not found: {case['language']}"
        return semantic, runtime

    timeout = case["timeout_seconds"]
    compile_record = run_command([executable, "query", "compile", str(query), "--threads=1"], fixture, timeout)
    runtime["compile"] = public_command_record(compile_record)
    if compile_record["status"] != "passed":
        runtime["failure_classification"] = "query_compile_failed"
        return semantic, runtime

    with tempfile.TemporaryDirectory(prefix=f"pure-auto-codeql-golden-{case_id}-") as temporary:
        temporary_root = Path(temporary)
        for variant, source_root in source_roots.items():
            database = temporary_root / f"{variant}-database"
            sarif = temporary_root / f"{variant}.sarif"
            create_args = [
                executable,
                "database",
                "create",
                str(database),
                f"--language={case['language']}",
                f"--source-root={source_root}",
                "--overwrite",
            ]
            if case["build"]["mode"] == "none":
                create_args.append("--build-mode=none")
            elif case["build"].get("command"):
                create_args.append(f"--command={case['build']['command']}")
            create_record = run_command(create_args, source_root, timeout)
            variant_runtime: dict[str, Any] = {"database_create": public_command_record(create_record), "analysis": None}
            runtime["variants"][variant] = variant_runtime
            if create_record["status"] != "passed":
                runtime["failure_classification"] = "database_create_failed"
                continue
            analyze_record = run_command(
                [
                    executable,
                    "database",
                    "analyze",
                    str(database),
                    str(query),
                    "--format=sarif-latest",
                    f"--output={sarif}",
                    "--rerun",
                    "--threads=1",
                ],
                fixture,
                timeout,
            )
            variant_runtime["analysis"] = public_command_record(analyze_record)
            if analyze_record["status"] != "passed":
                runtime["failure_classification"] = "analysis_failed"
                continue
            try:
                payload = json.loads(sarif.read_text(encoding="utf-8"))
                semantic_variant = evaluate_results(payload, fixture, case["expected"][variant])
                semantic[variant] = semantic_variant
                if not semantic_variant["matched"]:
                    runtime["failure_classification"] = "expectation_failed"
            except (OSError, json.JSONDecodeError, ValueError) as error:
                runtime["failure_classification"] = "sarif_invalid"
                variant_runtime["error"] = str(error)

    semantic["passed"] = all(semantic[variant]["matched"] for variant in ("vulnerable", "fixed"))
    if semantic["passed"]:
        runtime["failure_classification"] = None
    return semantic, runtime


def evaluate_results(payload: Any, fixture: Path, expected: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("SARIF root is not an object")
    runs = payload.get("runs")
    if not isinstance(runs, list) or not runs:
        raise ValueError("SARIF has no runs")
    results: list[dict[str, Any]] = []
    for run in runs:
        if isinstance(run, dict) and isinstance(run.get("results"), list):
            results.extend(result for result in run["results"] if isinstance(result, dict))
    code_flow_count = sum(
        len(result.get("codeFlows", []))
        for result in results
        if isinstance(result.get("codeFlows"), list)
    )
    errors: list[str] = []
    result_count = len(results)
    if not expected["min_results"] <= result_count <= expected["max_results"]:
        errors.append(f"result_count={result_count} outside [{expected['min_results']}, {expected['max_results']}]")
    if not expected["min_code_flows"] <= code_flow_count <= expected["max_code_flows"]:
        errors.append(f"code_flow_count={code_flow_count} outside [{expected['min_code_flows']}, {expected['max_code_flows']}]")
    if expected["requires_code_flow"] and code_flow_count == 0:
        errors.append("manifest requires a code flow")
    if result_count > 0:
        if any(result.get("ruleId") != expected["rule_id"] for result in results):
            errors.append("rule_id mismatch")
        location = expected.get("location")
        if location and not any(location_matches(item, location, fixture) for result in results for item in result_locations(result)):
            errors.append("result location mismatch")
        source = expected.get("source")
        sink = expected.get("sink")
        if source and sink and not any(
            flow_matches(flow, source, sink, fixture)
            for result in results
            for flow in result.get("codeFlows", [])
            if isinstance(result.get("codeFlows"), list) and isinstance(flow, dict)
        ):
            errors.append("source/sink code-flow location mismatch")
    return {
        "result_count": result_count,
        "code_flow_count": code_flow_count,
        "matched": not errors,
        "errors": errors,
    }


def result_locations(result: dict[str, Any]) -> list[dict[str, Any]]:
    locations = result.get("locations")
    return [location for location in locations if isinstance(location, dict)] if isinstance(locations, list) else []


def flow_matches(flow: dict[str, Any], source: dict[str, Any], sink: dict[str, Any], fixture: Path) -> bool:
    thread_flows = flow.get("threadFlows")
    if not isinstance(thread_flows, list):
        return False
    locations = [
        location
        for thread in thread_flows
        if isinstance(thread, dict) and isinstance(thread.get("locations"), list)
        for location in thread["locations"]
        if isinstance(location, dict)
    ]
    return (
        any(location_matches(location.get("location", {}), source, fixture) for location in locations)
        and any(location_matches(location.get("location", {}), sink, fixture) for location in locations)
    )


def location_matches(location: dict[str, Any], expected: dict[str, Any], fixture: Path) -> bool:
    physical = location.get("physicalLocation")
    if not isinstance(physical, dict):
        return False
    artifact = physical.get("artifactLocation")
    region = physical.get("region")
    if not isinstance(artifact, dict) or not isinstance(region, dict):
        return False
    uri = artifact.get("uri")
    line = region.get("startLine")
    if not isinstance(uri, str) or line != expected["line"]:
        return False
    decoded = unquote(urlparse(uri).path) if uri.startswith("file:") else uri
    normalized_uri = decoded.replace("\\", "/")
    normalized_expected = str((fixture / expected["path"]).resolve()).replace("\\", "/")
    return (
        normalized_uri == normalized_expected
        or normalized_uri.endswith(f"/{expected['path']}")
        or normalized_uri == Path(expected["path"]).name
    )


def run_command(args: list[str], cwd: Path, timeout: int) -> dict[str, Any]:
    started = time.monotonic()
    try:
        completed = subprocess.run(args, cwd=cwd, capture_output=True, text=True, timeout=timeout, check=False)
        return {
            "status": "passed" if completed.returncode == 0 else "failed",
            "exit_code": completed.returncode,
            "stdout": completed.stdout,
            "stderr": completed.stderr,
            "duration_ms": round((time.monotonic() - started) * 1000),
        }
    except subprocess.TimeoutExpired as error:
        return {
            "status": "timeout",
            "exit_code": None,
            "stdout": str(error.stdout or ""),
            "stderr": str(error.stderr or ""),
            "duration_ms": round((time.monotonic() - started) * 1000),
        }
    except OSError as error:
        return {
            "status": "crashed",
            "exit_code": None,
            "stdout": "",
            "stderr": str(error),
            "duration_ms": round((time.monotonic() - started) * 1000),
        }


def public_command_record(record: dict[str, Any]) -> dict[str, Any]:
    return {
        "status": record["status"],
        "exit_code": record["exit_code"],
        "duration_ms": record["duration_ms"],
        "diagnostic": sanitize(record["stderr"] or record["stdout"]) if record["status"] != "passed" else "",
    }


def sanitize(value: str) -> str:
    return value[-MAX_DIAGNOSTIC_CHARS:]


def first_line(value: str) -> str:
    return value.strip().splitlines()[0] if value.strip() else "unknown"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=Path("test/golden/manifest.json"))
    parser.add_argument("--output", type=Path, default=Path("test/golden/baseline.json"))
    parser.add_argument("--codeql")
    arguments = parser.parse_args()
    report = run_baseline(arguments.manifest, arguments.output, arguments.codeql)
    print(json.dumps({"output": str(arguments.output), "all_passed": report["semantic"]["all_passed"]}, sort_keys=True))
    return 0 if report["semantic"]["all_passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
