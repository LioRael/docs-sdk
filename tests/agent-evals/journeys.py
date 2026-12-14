"""Counterbalanced order and objective metrics from the Codex JSONL event stream."""

import json


TOOL_KINDS = {"command_execution", "file_change", "mcp_tool_call", "web_search",
              "dynamic_tool_call", "collab_tool_call", "image_view"}


def order_cases(tasks, arms, order):
    """Alternate arm order by task; reverse it on the repeat."""
    return [(task, arm) for index, task in enumerate(tasks)
            for arm in (arms[::-1] if (index % 2 == 1) != (order == "reverse") else arms)]


def trace_metrics(trace):
    started = {}
    completed = {}
    usages = []
    completed_turns = 0
    failed_turns = 0
    errors = 0
    for line in trace.splitlines():
        if not line.lstrip().startswith("{"):
            continue
        try:
            event = json.loads(line)
        except ValueError:
            errors += 1
            continue
        kind = event.get("type")
        if kind == "turn.completed":
            completed_turns += 1
            usages.append(event.get("usage"))
        elif kind == "turn.failed":
            failed_turns += 1
        elif kind in ("item.started", "item.completed"):
            item = event.get("item", {})
            if item.get("type") in TOOL_KINDS:
                # Codex JSONL item IDs are stable across started/completed events.
                (started if kind == "item.started" else completed)[item["id"]] = item
    commands = [item for item in completed.values() if item["type"] == "command_execution"]
    command_texts = [item["command"] for item in commands if item.get("command")]

    def failed(item):
        return (item.get("exit_code") not in (None, 0)
                or item.get("status") == "failed"
                or item.get("error") is not None)

    # Usage from incomplete turns is not reported by Codex. Never fill it with zero.
    keys = ("input_tokens", "cached_input_tokens", "output_tokens")
    usage = (
        {key: sum(item[key] for item in usages) for key in keys}
        if usages and not failed_turns and not errors and
        all(isinstance(item, dict) and all(isinstance(item.get(key), int) for key in keys)
            for item in usages)
        else None
    )
    return {
        "usage": usage,
        "completedTurns": completed_turns,
        "failedTurns": failed_turns,
        "traceErrors": errors,
        "toolCalls": len(set(started) | set(completed)),
        "failedTools": sum(failed(item) for item in completed.values()),
        "unfinishedTools": len(set(started) - set(completed)),
        "commands": len(commands),
        "observedCommands": len(commands),
        "failedCommands": sum(failed(item) for item in commands),
        "repeatedCommands": len(command_texts) - len(set(command_texts)),
        "commandTexts": command_texts,
    }
