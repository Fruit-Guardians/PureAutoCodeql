import shutil
from pathlib import Path

import pytest

from test.golden_baseline import collect_tool_info, load_manifest, run_case


MANIFEST = Path(__file__).parent / "golden" / "manifest.json"
CASE_IDS = [case["case_id"] for case in load_manifest(MANIFEST)["cases"]]


@pytest.mark.real_codeql
@pytest.mark.parametrize("case_id", CASE_IDS)
def test_real_codeql_golden_reference_contract(case_id, tmp_path):
    executable = shutil.which("codeql")
    if executable is None:
        pytest.skip("CodeQL CLI is not installed")
    manifest = load_manifest(MANIFEST)
    case = next(case for case in manifest["cases"] if case["case_id"] == case_id)
    tool = collect_tool_info(executable)
    semantic, runtime = run_case(MANIFEST.parent, case, executable, tool)
    assert runtime["failure_classification"] is None, runtime
    assert semantic["passed"], semantic
