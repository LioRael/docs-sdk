"""Compare costs for the same task, counting failed attempts and unknown usage."""

import json
from pathlib import Path
from statistics import median
import sys


def metrics(values, passed):
    observed = [value for value in values if value is not None]
    return {
        "observed": len(observed),
        "median": median(observed) if observed else None,
        "min": min(observed, default=None),
        "max": max(observed, default=None),
        "perSuccess": sum(observed) / passed if passed and len(observed) == len(values) else None,
    }


def summarize(outcomes):
    report = {}
    for entry in outcomes:
        report.setdefault(entry["task"], {}).setdefault(entry["arm"], []).append(entry)
    for groups in report.values():
        for arm, rows in groups.items():
            passed = sum(row["complete"] for row in rows)
            usage = [row.get("usage") or {} for row in rows]
            inputs = [u.get("input_tokens") for u in usage]
            uncached = [
                total - u["cached_input_tokens"]
                if total is not None and u.get("cached_input_tokens") is not None
                else None
                for total, u in zip(inputs, usage)
            ]
            groups[arm] = {
                "attempts": len(rows),
                "passed": passed,
                "timeouts": sum(row["agentExit"] is None for row in rows),
                "firstBuilds": sum(row["firstBuild"] is not None for row in rows),
                "firstBuildAndGradePassed": sum(row["complete"] and row["firstBuild"] is True for row in rows),
                "seconds": metrics([row["seconds"] for row in rows], passed),
                "input": metrics(inputs, passed),
                "uncachedInput": metrics(uncached, passed),
                "output": metrics([u.get("output_tokens") for u in usage], passed),
                "commands": metrics([row.get("commands") for row in rows], passed),
                "failedCommands": metrics([row.get("failedCommands") for row in rows], passed),
            }
    return report


if __name__ == "__main__":
    paths = [Path(arg) for arg in sys.argv[1:]]
    if not paths:
        raise SystemExit("Supply one or more run directories.")
    baseline = None
    rows = []
    for path in paths:
        experiment = json.loads((path / "environment.json").read_text())
        if baseline is not None and experiment != baseline:
            raise SystemExit(f"Different experiment settings or inputs in {path}.")
        baseline = experiment
        rows.extend(json.loads(result.read_text()) for result in path.glob("*/result.json"))
    print(json.dumps(summarize(rows), indent=2))
