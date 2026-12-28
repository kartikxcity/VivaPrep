import json
from unittest.mock import patch
from django.core.files.uploadedfile import SimpleUploadedFile as File
from django.test import override_settings
from django.core.cache import cache
from rest_framework.test import APITestCase
from .languages import parse
from .models import Viva

SAMPLES = {
    "py": "class Stats:\n def double(self, x): return x * 2\n",
    "cpp": "class Stats { public: int twice(int x) { return x * 2; } };",
    "js": "class Stats { twice(x) { return x * 2; } }\nconst inc = x => x+1;",
    "java": "class Stats { int twice(int x) { return x * 2; } }",
}


@override_settings(GROQ_API_KEY="")
class FlowTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.profile = dict(email="learner@example.org", password="Rivers!2959learn", name="Kai")
        response = self.client.post("/api/signup/", self.profile)
        self.assertEqual(response.status_code, 200, response.data)
        self.auth(response.data)

    def auth(self, tokens):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + tokens["access"])

    def upload(self, ext="py", body=None, **options):
        file = File("sample." + ext, body if body is not None else SAMPLES[ext].encode())
        return self.client.post("/api/sessions/", {"file": file, **options}, format="multipart")

    def start_learning(self):
        session = self.upload(practice_mode="learning").data
        self.assertEqual(session["practice_mode"], "learning")
        return f"/api/sessions/{session['id']}/"

    def test_interview_blocks_help_even_if_client_switches_modes(self):
        self.assertEqual(self.upload(practice_mode="invalid").status_code, 400)
        for options in ({}, {"practice_mode": "interview"}):
            session = self.upload(**options).data
            self.assertEqual(session["practice_mode"], "interview")
            url = f"/api/sessions/{session['id']}/"
            for action in ("hint", "reveal"):
                result = self.client.post(url, dict(index=0, action=action, hint_number=1, practice_mode="learning"))
                self.assertEqual(result.status_code, 403)
            self.assertEqual(self.client.get(url).data["answered"], 0)

    def test_hint_caps_resume_and_retries(self):
        url = self.start_learning()
        def hint(i, n):
            return self.client.post(url, dict(index=i, action="hint", hint_number=n))
        full = dict(score=10, feedback="Good example.")
        with patch("viva.exam.ask", side_effect=[{"hint": "y = 2 * x", "alternative": "Look at x."}, full,
                                                {"hint": "Try zero."}, {"hint": "Trace the product."},
                                                full, dict(score=7, feedback="Good.")]) as ask:
            self.assertEqual(hint(0, 2).status_code, 400)
            self.assertEqual(hint(0, 1).data["question"]["hints"], ["Look at x."])
            self.assertEqual(hint(0, 1).status_code, 200)
            self.assertEqual(ask.call_count, 1)
            self.assertEqual(self.client.get(url).data["question"]["hints"], ["Look at x."])
            a = self.client.post(url, dict(index=0, answer="first", hints=[])).data
            self.assertEqual(a["answers"][0]["score"], 9)
            self.assertEqual(hint(0, 1).status_code, 409)
            self.assertEqual(hint(1, 1).status_code, 200)
            self.assertEqual(hint(1, 2).status_code, 200)
            self.assertEqual(hint(1, 3).status_code, 400)
            self.client.post(url, dict(index=1, answer="second"))
            data = self.client.post(url, dict(index=2, answer="third")).data
            self.assertEqual([a["score"] for a in data["answers"]], [9, 8, 7])
            self.assertEqual(data["score"], 80)
            self.assertEqual(data["stats"], dict(independent=1, accuracy=70, hints=3, reveals=0))
            self.assertEqual(self.client.get(url).data["stats"], data["stats"])

    def test_reveal_is_final_and_limits_followups(self):
        url = self.start_learning()
        solution = dict(answer="Twice x.", explanation="Multiply x by 2.",
                        interview_response="I return twice the input.", followup="What about x = 3?")
        with patch("viva.exam.ask", return_value=solution) as ask:
            for i in range(5):
                data = self.client.post(url, dict(index=i, action="reveal")).data
                result = data["answers"][-1]
                self.assertEqual(result["score"], 0)
                self.assertEqual(result["solution"]["first"], 1 if result["focus"] == "Stats" else 2)
                self.assertEqual(result["solution"]["last"], 2)
                self.assertEqual(result["solution"]["example"], solution["interview_response"])
                if i == 0:
                    self.assertTrue(data["question"]["followup"])
                if i == 1:
                    self.assertIn("check", result["solution"])
                self.assertEqual(self.client.post(url, dict(index=i, answer="retry")).status_code, 409)
            self.assertEqual(ask.call_count, 5)
        self.assertEqual(data["score"], 0)
        self.assertEqual(data["stats"], dict(independent=0, accuracy=None, hints=0, reveals=5))
        self.assertEqual(self.client.get(url).data["answers"], data["answers"])
        self.assertEqual(self.client.get("/api/sessions/").data[0]["practice_mode"], "learning")

    def test_unusable_help_never_costs_points(self):
        url = self.start_learning()
        for result in (None, {}, {"hint": "", "answer": "partial"}, {"hint": "result = x * 2"}):
            with patch("viva.exam.ask", return_value=result):
                for action in ("hint", "reveal"):
                    response = self.client.post(url, dict(index=0, action=action, hint_number=1))
                    self.assertEqual(response.status_code, 503)
        data = self.client.get(url).data
        self.assertEqual(data["answered"], 0)
        self.assertNotIn("hints", data["question"])
        self.assertIsNone(data["score"])

    def test_reveal_accepts_numeric_result_and_verifies_evidence(self):
        url = self.start_learning()
        result = dict(answer=4, explanation="Double two.", interview_response="I multiply by two.",
                      evidence="def double(self, x): return x * 2")
        with patch("viva.exam.ask", return_value=result):
            data = self.client.post(url, dict(index=0, action="reveal")).data
        solution = data["answers"][0]["solution"]
        self.assertEqual(solution["answer"], "4")
        self.assertEqual((solution["first"], solution["last"]), (2, 2))
        self.assertTrue(data["question"]["followup"])

    def test_help_privacy(self):
        url = self.start_learning()
        self.auth(self.client.post("/api/signup/", dict(self.profile, email="third@example.org")).data)
        with patch("viva.exam.ask") as ask:
            for action in ("hint", "reveal"):
                response = self.client.post(url, dict(index=0, action=action, hint_number=1))
                self.assertEqual(response.status_code, 404)
            ask.assert_not_called()

    def test_all_grammars(self):
        for ext in SAMPLES:
            response = self.upload(ext)
            self.assertEqual(response.status_code, 201, response.data)
            names = {item["name"] for item in response.data["symbols"]}
            self.assertIn("Stats", names)
            self.assertIn("double" if ext == "py" else "twice", names)
            if ext == "js":
                self.assertIn("inc", names)

    def test_native_ranking_and_static_only(self):
        code = b"raise RuntimeError('never run')\ndef outer(n): return helper(n)\ndef helper(n): return n + 1"
        _, _, symbols = parse(File("sample.py", code))
        self.assertEqual(symbols[0]["name"], "helper")
        self.assertIn("outer", symbols[0]["related"])

    def test_complete_each_language(self):
        for ext in SAMPLES:
            data = self.upload(ext).data
            url = f"/api/sessions/{data['id']}/"
            while data["question"]:
                self.assertLess(data["answered"], 5)
                data = self.client.post(url, dict(index=data["answered"], answer=(
                    "The function returns twice the input x. For example, when x is 0 the result is 0. "
                    "The time and space complexity are constant, O(1)."))).data
            self.assertGreater(data["score"], 0)
            self.assertEqual(self.client.get(url).data["topics"], data["topics"])

    def test_limits(self):
        for ext, body in [("exe", b"pass"), ("py", b"x" * 65537), ("js", b"\0"),
                          ("py", b"\xff"), ("py", b"def ("), ("cpp", b"// comment")]:
            self.assertEqual(self.upload(ext, body).status_code, 400)
        self.assertFalse(Viva.objects.exists())

    def test_login_refresh_logout(self):
        self.client.credentials()
        self.assertEqual(self.client.get("/api/sessions/").status_code, 401)
        weak = dict(self.profile, password="123")
        self.assertEqual(self.client.post("/api/signup/", weak).status_code, 400)
        tokens = self.client.post("/api/login/", self.profile).data
        refresh = dict(refresh=tokens["refresh"])
        self.auth(self.client.post("/api/refresh/", refresh).data)
        self.assertEqual(self.client.post("/api/logout/", refresh).status_code, 204)
        self.assertEqual(self.client.post("/api/refresh/", refresh).status_code, 401)

    def test_followups_history_and_privacy(self):
        data = self.upload("java").data
        url = f"/api/sessions/{data['id']}/"
        self.assertEqual(self.client.post(url, dict(index=0, answer=" ")).status_code, 400)
        for i in range(5):
            data = self.client.post(url, dict(index=i, answer="unsure")).data
            self.assertEqual(self.client.post(url, dict(index=i, answer="again")).status_code, 409)
        self.assertEqual(data["score"], 0)
        self.assertEqual(len(data["topics"]), 3)
        self.assertTrue(data["answers"][1]["followup"])
        self.assertEqual(self.client.get("/api/sessions/").data[0]["score"], 0)
        other = self.client.post("/api/signup/", dict(self.profile, email="other@example.org")).data
        self.auth(other)
        self.assertEqual(self.client.get("/api/sessions/").data, [])
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.post(url, dict(index=0, answer="private")).status_code, 404)

    @override_settings(GROQ_API_KEY="test")
    @patch("viva.exam.urlopen")
    def test_hosted_response_and_outage(self, network):
        def response(data):
            network.return_value.__enter__.return_value.read.return_value = json.dumps(
                {"choices": [{"message": {"content": json.dumps(data)}}]}).encode()
        response({"questions": ["What does double do?", "What about zero?", "How many operations?"]})
        session = self.upload().data
        self.assertEqual(session["mode"], "Groq")
        url = f"/api/sessions/{session['id']}/"
        response(dict(score=8, feedback="Good example.", followup="Why multiply by two?"))
        data = self.client.post(url, dict(index=0, answer="It doubles x.")).data
        self.assertTrue(data["question"]["followup"])
        self.assertEqual(data["answers"][0]["score"], 8)
        response(dict(score=101, feedback="invalid"))
        data = self.client.post(url, dict(index=1, answer="Example")).data
        self.assertEqual(data["answers"][1]["mode"], "Local")
        network.side_effect = TimeoutError
        self.assertEqual(self.upload().data["mode"], "Local")
