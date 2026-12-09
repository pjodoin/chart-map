import copy
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest


SKILL = Path(__file__).resolve().parents[1] / ".agents" / "skills" / "grill-with-chart"
RENDER = SKILL / "scripts" / "render.py"
EXAMPLE = SKILL / "references" / "example.json"


class GrillWithChartTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.work = Path(temp.name)
        self.round = json.loads(EXAMPLE.read_text(encoding="utf-8"))

    def write(self, name, payload):
        path = self.work / name
        path.write_text(json.dumps(payload), encoding="utf-8")
        return path

    def call(self, *args):
        return subprocess.run([sys.executable, str(RENDER), *map(str, args)],
                              capture_output=True, text=True, encoding="utf-8")

    def render(self, model, *flags):
        source = self.write("model.json", model)
        target = self.work / "canvas.html"
        result = self.call(source, target, *flags)
        self.assertEqual(result.returncode, 0, result.stderr)
        output = target.read_text(encoding="utf-8")
        data = json.loads(re.search(r"const \{model, revision(?:, initial)?\} = (.+);", output)[1])
        return source, output, data

    def submission(self, data, *, completed):
        answers = []
        for index, question in enumerate(self.round["questions"]):
            choice = question["options"][0] if index == 0 else None
            disposition = "answered" if choice else "deferred" if completed else "open"
            answers.append({"id": question["id"], "question": question["title"],
                            "choice": choice["id"] if choice else "defer" if completed else "",
                            "disposition": disposition, "answer": choice["label"] if choice else None, "note": ""})
        return {"format": "grill-with-chart.round.v1", "interview": self.round["interview"]["id"],
                "round": self.round["round"], "revision": data["revision"], "answers": answers,
                "action": "review-round"}

    def check(self, source, submission):
        return self.call(source, "--check-submission", self.write("submitted.json", submission))

    def test_an_explicit_defer_completes_the_batch(self):
        source, _, data = self.render(self.round)
        partial = self.check(source, self.submission(data, completed=False))
        self.assertEqual(partial.returncode, 0, partial.stderr)
        self.assertFalse(json.loads(partial.stdout)["mayAdvance"])
        full = self.submission(data, completed=True)
        full["answers"][1]["trigger"] = "the reviewer finishes checking verification"
        full["reopened"] = ["organizer-override"]
        full["diagramEdits"] = [{"questionId": "offer-duration", "sectionId": "path/day",
                                 "steps": [["result", "Claim after a four-hour reply."]]}]
        complete = self.check(source, full)
        self.assertEqual(complete.returncode, 0, complete.stderr)
        self.assertTrue(json.loads(complete.stdout)["mayAdvance"])
        full["reopened"] = ["unknown-question"]
        self.assertNotEqual(self.check(source, full).returncode, 0)

    def test_case_update_refreshes_the_same_round(self):
        source, _, data = self.render(self.round)
        submission = self.submission(data, completed=True)
        submission["caseRequests"] = [{"id": "offer-duration", "text": "Try a 26-hour reply."}]
        submission["action"] = "update-cases"
        update = self.check(source, submission)
        self.assertEqual(update.returncode, 0, update.stderr)
        self.assertFalse(json.loads(update.stdout)["mayAdvance"])

        new_round = copy.deepcopy(self.round)
        new_round["questions"][0]["before"][1][1] = "The first eligible signup replies after 26 hours."
        new_round["initial"] = {key: value for key, value in submission.items() if key not in {"action", "caseRequests"}}
        source, _, updated = self.render(new_round)
        self.assertNotEqual(updated["revision"], data["revision"])
        self.assertEqual(updated["initial"]["revision"], updated["revision"])
        self.assertEqual(updated["initial"]["answers"], submission["answers"])
        stale = self.check(source, submission)
        self.assertNotEqual(stale.returncode, 0)
        self.assertIn("older canvas revision", stale.stderr)

    def test_case_clarification_can_travel_to_the_next_round(self):
        self.round["briefing"]["pending"] = [{
            "id": "replacement-offer", "title": "Alternate offer timing", "replacement": "Try a later response.",
            "clarification": "How many hours later?", "chart": self.round["questions"][0]
        }]
        source, _, data = self.render(self.round, "--standalone")
        complete = self.submission(data, completed=True)
        complete["clarifications"] = [{"id": "replacement-offer", "text": "26 hours."}]
        result = self.check(source, complete)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(json.loads(result.stdout)["mayAdvance"])

    def test_confirmation_is_bound_to_the_review_revision(self):
        model = {"interview": self.round["interview"], "review": {
            "summary": [{"title": "Offer window", "detail": "Hold each offer for a day."}],
            "open": ["Organizer override"],
            "flow": {"before": [["prior", "A seat opens."]],
                     "paths": [{"id": "hold", "title": "Hold the seat", "steps": [["result", "Offer it for a day."]]}]},
        }}
        source, output, data = self.render(model)
        self.assertIn("Confirm design", output)
        confirmation = {"format": "grill-with-chart.review.v1", "interview": model["interview"]["id"],
                        "action": "confirm-design", "revision": data["revision"]}
        self.assertEqual(self.check(source, confirmation).returncode, 0)
        model["review"]["summary"][0]["detail"] = "Hold each offer for two hours."
        source, _, _ = self.render(model)
        self.assertNotEqual(self.check(source, confirmation).returncode, 0)

    def test_model_text_is_encoded_inside_the_script(self):
        self.round["interview"]["title"] = "Markup example </script> & canvas"
        _, output, data = self.render(self.round)
        self.assertEqual(output.count("</script>"), 1)
        self.assertEqual(data["model"]["interview"]["title"], self.round["interview"]["title"])
        self.assertNotIn("<!doctype", output.lower())


if __name__ == "__main__":
    unittest.main()
