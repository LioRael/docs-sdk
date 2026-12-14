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
            totals = [
                u["input_tokens"] + u["output_tokens"]
                if u.get("input_tokens") is not None and u.get("output_tokens") is not None
                else None for u in usage
            ]
            groups[arm] = {
                "attempts": len(rows),
                "passed": passed,
                "oneShotPassed": sum(row.get("oneShot", False) for row in rows),
                "oneShotObserved": sum("oneShot" in row for row in rows),
                "timeouts": sum(row["agentExit"] is None for row in rows),
                "firstBuilds": sum(row["firstBuild"] is not None for row in rows),
                "firstBuildAndGradePassed": sum(row["complete"] and row["firstBuild"] is True for row in rows),
                "seconds": metrics([row["seconds"] for row in rows], passed),
                "input": metrics(inputs, passed),
                "totalTokens": metrics(totals, passed),
                "cachedInput": metrics([u.get("cached_input_tokens") for u in usage], passed),
                "tools": metrics([row.get("toolCalls") for row in rows], passed),
                "failedTools": metrics([row.get("failedTools") for row in rows], passed),
                "unfinishedTools": metrics([row.get("unfinishedTools") for row in rows], passed),
                "repeatedCommands": metrics([row.get("repeatedCommands") for row in rows], passed),
                "uncachedInput": metrics(uncached, passed),
                "output": metrics([u.get("output_tokens") for u in usage], passed),
                "commands": metrics([row.get("commands") for row in rows], passed),
                "failedCommands": metrics([row.get("failedCommands") for row in rows], passed),
            }
    return report


def paired_results(runs, control="E", candidate="F"):
    """Retain quality regressions; compare cost deltas only between two correct runs."""
    reports = {}
    for run in runs:
        cases = {(row["task"], row["arm"]): row for row in run}
        for (task, arm), first in cases.items():
            if arm != control or (task, candidate) not in cases:
                continue
            second = cases[task, candidate]
            report = reports.setdefault(task, {
                "pairs": 0, "bothPassed": 0, "improvedPass": 0,
                "regressedPass": 0, "bothFailed": 0, "totalTokenDeltas": [],
                "elapsedSecondDeltas": [], "toolCallDeltas": [],
            })
            report["pairs"] += 1
            if first["complete"] and second["complete"]:
                report["bothPassed"] += 1
                report["elapsedSecondDeltas"].append(round(second["seconds"] - first["seconds"], 3))
                if first.get("toolCalls") is not None and second.get("toolCalls") is not None:
                    report["toolCallDeltas"].append(second["toolCalls"] - first["toolCalls"])
                usage = [row.get("usage") for row in (first, second)]
                if all(u and u.get("input_tokens") is not None
                       and u.get("output_tokens") is not None for u in usage):
                    before, after = [u["input_tokens"] + u["output_tokens"] for u in usage]
                    report["totalTokenDeltas"].append(after - before)
            elif second["complete"]:
                report["improvedPass"] += 1
            elif first["complete"]:
                report["regressedPass"] += 1
            else:
                report["bothFailed"] += 1
    return reports


if __name__ == "__main__":
    paths = [Path(arg) for arg in sys.argv[1:]]
    if not paths:
        raise SystemExit("Supply one or more run directories.")
    baseline = None
    rows = []
    runs = []
    for path in paths:
        experiment = json.loads((path / "environment.json").read_text())
        experiment.pop("pairOrder", None)  # Deliberately mix forward and reverse repeats.
        if baseline is not None and experiment != baseline:
            raise SystemExit(f"Different experiment settings or inputs in {path}.")
        baseline = experiment
        run = [json.loads(result.read_text()) for result in path.glob("*/result.json")]
        runs.append(run)
        rows.extend(run)
    pairs = paired_results(runs)
    result = summarize(rows)
    print(json.dumps({"byTask": result, "installedPairs": pairs} if pairs else result, indent=2))
