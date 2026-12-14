import json
import unittest

from costs import paired_results, summarize
from journeys import order_cases, trace_metrics


def event(kind, **fields):
    return json.dumps({"type": kind, **fields})


class JourneysTests(unittest.TestCase):
    def test_pair_order_alternates_and_reverses(self):
        self.assertEqual(order_cases(["a", "b"], ["E", "F"], "forward"),
                         [("a", "E"), ("a", "F"), ("b", "F"), ("b", "E")])
        self.assertEqual(order_cases(["a", "b"], ["E", "F"], "reverse"),
                         [("a", "F"), ("a", "E"), ("b", "E"), ("b", "F")])

    def test_counts_unique_tool_calls_failed_repeated_and_unfinished(self):
        command = {"id": "c1", "type": "command_execution", "command": "docs help"}
        usage = {"input_tokens": 12, "cached_input_tokens": 4, "output_tokens": 3}
        rows = [
            event("item.started", item=command),
            event("item.completed", item={**command, "exit_code": 1}),
            event("item.completed", item={**command, "id": "c2", "exit_code": 0}),
            event("item.started", item={"id": "unfinished", "type": "mcp_tool_call"}),
            event("item.completed", item={"id": "search", "type": "web_search"}),
            event("item.completed", item={"id": "answer", "type": "agent_message"}),
            event("turn.completed", usage=usage),
        ]
        result = trace_metrics("\n".join(rows))
        self.assertEqual(result["usage"], usage)
        for key, expected in {
            "completedTurns": 1, "toolCalls": 4, "failedTools": 1, "unfinishedTools": 1,
            "commands": 2, "failedCommands": 1, "repeatedCommands": 1, "traceErrors": 0,
        }.items():
            self.assertEqual(result[key], expected, key)

    def test_interrupted_and_corrupt_traces_never_fill_missing_usage_with_zero(self):
        self.assertIsNone(trace_metrics("")["usage"])
        self.assertIsNone(trace_metrics(event("turn.completed", usage={"input_tokens": 4}))["usage"])
        usage = {"input_tokens": 12, "cached_input_tokens": 4, "output_tokens": 3}
        trace = event("turn.completed", usage=usage)
        self.assertEqual(trace_metrics(trace + "\n" + trace)["usage"]["input_tokens"], 24)
        self.assertIsNone(trace_metrics(trace + "\n" + event("turn.failed"))["usage"])
        self.assertIsNone(trace_metrics(trace + "\n{")["usage"])

    def test_paired_quality_gate_excludes_failed_agent_from_cost_deltas(self):
        def case(arm, tokens, complete):
            return {"task": "edit", "arm": arm, "complete": complete, "seconds": tokens,
                    "toolCalls": 3, "firstBuild": complete, "agentExit": 0,
                    "oneShot": complete,
                    "usage": {"input_tokens": tokens, "output_tokens": 3, "cached_input_tokens": 2}}
        first = case("E", 12, True)
        second = case("F", 8, True)
        regression = case("F", 4, False)
        report = paired_results([[first, second], [first, regression]])["edit"]
        self.assertEqual(report["totalTokenDeltas"], [-4])
        self.assertEqual(report["regressedPass"], 1)
        group = summarize([first, second, regression])["edit"]["F"]
        self.assertEqual(group["oneShotPassed"], 1)
        self.assertEqual(group["totalTokens"]["perSuccess"], 18)


if __name__ == "__main__":
    unittest.main()
