import unittest

from server import parse_budget, qualify


class QualificationTests(unittest.TestCase):
    def test_parses_budget_in_millions(self):
        self.assertEqual(parse_budget("до 18 млн"), 18_000_000)
        self.assertEqual(parse_budget("бюджет 9,5 млн рублей"), 9_500_000)

    def test_complete_property_request_is_ready(self):
        result = qualify(
            "Алексей Петров",
            "Авито",
            "Ищу двухкомнатную квартиру в Хамовниках, бюджет до 18 млн. Рассматриваю семейную ипотеку.",
            "+7 999 000-00-00",
        )
        self.assertEqual(result["status"], "ready")
        self.assertEqual(result["score"], 100)
        self.assertEqual(result["budget"], 18_000_000)
        self.assertIn("Хамовники", result["districts"])
        self.assertEqual(result["mortgage"], "Рассматривает")

    def test_suspicious_link_is_flagged(self):
        result = qualify("Спам", "Сайт", "Заработок без вложений: https://example.invalid", "")
        self.assertEqual(result["status"], "spam")
        self.assertLess(result["score"], 20)

    def test_missing_fields_prompt_for_one_detail(self):
        result = qualify("Ирина Смирнова", "Сайт", "Ищу квартиру", "")
        self.assertEqual(result["status"], "new")
        self.assertIn("бюджет", result["assistant_reply"])


if __name__ == "__main__":
    unittest.main()
