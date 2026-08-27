import json
from pathlib import Path

import pytest

from test.golden_baseline import load_manifest, validate_manifest


MANIFEST = Path(__file__).parent / "golden" / "manifest.json"


def test_golden_manifest_is_the_authoritative_case_index():
    manifest = load_manifest(MANIFEST)
    assert manifest["manifest_schema_version"] == "golden.manifest/v1"
    assert [case["case_id"] for case in manifest["cases"]] == [
        "java_path_traversal",
        "python_command_injection",
        "cpp_buffer_overflow",
        "javascript_command_injection",
        "python_sql_injection",
        "java_command_injection",
        "cpp_command_injection",
        "javascript_path_traversal",
        "python_path_traversal",
        "python_ssrf",
        "python_unsafe_deserialization",
        "javascript_eval_injection",
        "javascript_file_write",
        "javascript_ssrf",
        "java_sql_injection",
        "java_ssrf",
        "java_file_write",
        "cpp_popen_command_injection",
        "cpp_path_traversal",
        "cpp_allocation_size",
    ]
    for case in manifest["cases"]:
        fixture = MANIFEST.parent / case["fixture_root"]
        assert (fixture / case["source"]["vulnerable"]).is_dir()
        assert (fixture / case["source"]["fixed"]).is_dir()
        assert (fixture / case["reference"]["query"]).is_file()
        assert (fixture / case["reference"]["qlpack"]).is_file()


def test_golden_manifest_rejects_invalid_case_contract():
    payload = json.loads(MANIFEST.read_text(encoding="utf-8"))
    payload["cases"][0]["expected"]["vulnerable"]["min_results"] = 2
    payload["cases"][0]["expected"]["vulnerable"]["max_results"] = 1
    with pytest.raises(ValueError, match="bounds are inverted"):
        validate_manifest(payload)


def test_committed_baseline_report_has_comparable_semantic_results():
    report = json.loads((MANIFEST.parent / "baseline.json").read_text(encoding="utf-8"))
    assert report["report_schema_version"] == "golden.baseline/v1"
    assert report["manifest_schema_version"] == "golden.manifest/v1"
    assert report["semantic"]["all_passed"] is True
    assert all(case["vulnerable"]["matched"] and case["fixed"]["matched"] for case in report["semantic"]["cases"])
