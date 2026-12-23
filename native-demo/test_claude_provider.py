"""Run without Claude credentials, a network or a ship."""
from unittest import TestCase, main
from unittest.mock import patch

import claude_provider as target

REQUEST = dict(model="claude-sonnet", messages=[{"role": "user", "content": "private example"}])


class ProviderTests(TestCase):
    def test_client_cannot_choose_an_executable_or_dir(self):
        with self.assertRaises(ValueError):
            target.prompt_for(dict(REQUEST, model="--version"))
        with self.assertRaises(ValueError):
            target.prompt_for(dict(REQUEST, messages=[dict(role="user", content=[{}])]))

    def test_only_context_uses_stdin(self):
        with patch.object(target, "signed_in", return_value=True), patch.object(target, "cli") as run:
            run.return_value = dict(result="ok", subtype="success", is_error=False)
            response = target.infer(dict(REQUEST, path="/tmp/private", token="nope"))
            args, body = run.call_args.args
        self.assertIn(b"private example", body)
        self.assertNotIn(b"nope", body)
        self.assertNotIn(b"/tmp/private", body)
        self.assertNotIn("private example", str(args))
        self.assertEqual("", args[args.index("--tools") + 1])
        self.assertIn("--safe-mode", args)
        self.assertIn("--no-session-persistence", args)
        self.assertEqual("ok", response["choices"][0]["message"]["content"])

    def test_rejects_api_login_and_inherited_keys(self):
        with patch.object(target, "cli", return_value=dict(
            loggedIn=True, authMethod="api-key", apiProvider="firstParty"
        )), patch.dict(target.os.environ, {"ANTHROPIC_API_KEY":"ignore", "OPENAI_API_KEY":"ignore"}):
            self.assertFalse(target.signed_in())
            with self.assertRaises(RuntimeError):
                target.infer(REQUEST)
            self.assertFalse({"ANTHROPIC_API_KEY","OPENAI_API_KEY"} & target.cli_environment().keys())

    def test_deadline_includes_time_spent_waiting(self):
        with patch.object(target, "signed_in", return_value=True), patch.object(target, "cli") as run:
            run.return_value = dict(result="ok", subtype="success")
            with self.assertRaises(TimeoutError):
                target.infer(REQUEST, seconds=10)
            run.assert_not_called()
            target.infer(REQUEST, seconds=100)
            self.assertEqual(run.call_args.kwargs["timeout"], 85)
            target.infer(REQUEST)
            self.assertEqual(run.call_args.kwargs["timeout"], 125)

    def test_uses_only_the_tools_harness_exposed(self):
        raw = '{"tlon_tool":"calculate","arguments":{"operation":"sum","values":[4,3]}}'
        with self.assertRaises(ValueError):
            target.completion(raw, set())
        result = target.completion(raw, {"calculate"})["choices"][0]
        self.assertEqual("tool_calls", result["finish_reason"])
        self.assertEqual("calculate", result["message"]["tool_calls"][0]["function"]["name"])
        self.assertEqual("stop", target.completion('{"result":7}', set())["choices"][0]["finish_reason"])


if __name__ == "__main__":
    main()
