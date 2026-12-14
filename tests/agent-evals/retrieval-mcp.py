"""Run a frozen, answer-graded retrieval workload against the real focused MCP server."""
import argparse
import json
from pathlib import Path
from statistics import median
import subprocess
from time import perf_counter


def call(server, name, arguments):
    request = {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
               "params": {"name": name, "arguments": arguments}}
    started = perf_counter()
    server.stdin.write(json.dumps(request, ensure_ascii=False) + "\n")
    server.stdin.flush()
    line = server.stdout.readline()
    elapsed_ms = (perf_counter() - started) * 1000
    if not line:
        raise RuntimeError(f"MCP exited while calling {name}")
    response = json.loads(line)
    if response.get("id") != 1 or "error" in response or response["result"].get("isError"):
        raise RuntimeError(response)
    result = response["result"]
    value = result.get("structuredContent") or json.loads(result["content"][0]["text"])
    return value, round(elapsed_ms, 3), len(line.encode())


def contains_evidence(hit, case):
    return hit["route"].split("#", 1)[0].startswith(case["route"]) and all(
        term in hit["markdown"] for term in case["contains"]
    ) and not any(term in hit["markdown"] for term in case.get("excludes", ()))


def trial(server, case, round_index, position):
    query = {"query": case["question"], "context": case["context"]}
    first, elapsed, wire_bytes = call(server, "docs_context", query)
    wide, _, _ = call(server, "docs_context", {**query, "limit": 3})
    if first["buildRevision"] != wide["buildRevision"]:
        raise RuntimeError("Publication changed during the trial")

    top = first["results"][0] if first["results"] else None
    rank = next(
        (i for i, item in enumerate(wide["results"], start=1)
         if case["route"] and contains_evidence(item, case)), None,
    )
    hit = (top is None if case["route"] is None else
           top is not None and contains_evidence(top, case))
    expansion_ms = None
    if top is not None:
        expanded, expansion_ms, _ = call(server, "docs_read", {"citation": top["citation"]})
        if (expanded["buildRevision"] != first["buildRevision"] or
                top["markdown"].strip() not in expanded["markdown"]):
            raise RuntimeError(f"Returned citation does not reopen the evidence: {case['id']}")

    return {
        "id": case["id"], "group": case["group"], "round": round_index,
        "build": first["buildRevision"], "first_pass": hit, "answer_rank": rank,
        "calls_if_widened_once": 1 if hit else 2 if rank else None,
        "query_ms": elapsed, "expand_ms": expansion_ms, "first_wire_bytes": wire_bytes,
        "candidates": [item["route"] for item in wide["results"]], "cold": round_index == 0 and position == 0,
    }


def summarize(rows):
    groups = dict.fromkeys(["all", *(row["group"] for row in rows)])
    for group in groups:
        selected = [row for row in rows if group == "all" or row["group"] == group]
        unique = [row for row in selected if row["round"] == 0]
        spans = [row["expand_ms"] for row in selected if row["expand_ms"] is not None]
        yield {
            "group": group, "questions": len(unique), "trials": len(selected),
            "first_pass": sum(row["first_pass"] for row in unique),
            "within_three": sum(row["first_pass"] or row["answer_rank"] is not None for row in unique),
            "unresolved_after_widening": sum(row["calls_if_widened_once"] is None for row in unique),
            "query_median_ms": round(median(row["query_ms"] for row in selected), 3),
            "expand_median_ms": round(median(spans), 3) if spans else None,
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", required=True, help="Read-only checkout with dist/site already built")
    parser.add_argument("--cli", default="packages/cli/dist/cli.js")
    parser.add_argument("--cases", type=Path, default=Path(__file__).with_name("retrieval-journeys.json"))
    parser.add_argument("--rounds", type=int, default=2)
    parser.add_argument("--require-first-pass", action="store_true",
                        help="Exit unsuccessfully if any expected first result misses")
    parser.add_argument("--require-top-three", action="store_true",
                        help="Exit unsuccessfully if any expected result misses the first three")
    args = parser.parse_args()
    if args.rounds < 1:
        parser.error("--rounds must be positive")
    cases = json.loads(args.cases.read_text())
    server = subprocess.Popen(
        ["node", args.cli, "mcp", "--topic", "agent", "--no-project-code", "--root", args.root],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
    )
    try:
        rows = [trial(server, case, i, j)
                for i in range(args.rounds)
                for j, case in enumerate(cases if i % 2 == 0 else reversed(cases))]
    finally:
        server.stdin.close()
        server.wait(timeout=10)

    if len({row["build"] for row in rows}) != 1:
        raise RuntimeError("Publication changed during the run")
    print(json.dumps({"summary": list(summarize(rows)), "rows": rows}, ensure_ascii=False, indent=2))
    if args.require_first_pass and not all(row["first_pass"] for row in rows):
        raise SystemExit(1)
    if args.require_top_three and any(row["calls_if_widened_once"] is None for row in rows):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
