import base64
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import main
from app.paper_import import (
    compute_record_fingerprint,
    match_household_register,
    parse_paper_record_text,
)
from app.register import load_or_create_register


class Layer1PaperImportTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(main.app)
        self.households = load_or_create_register()
        self.sample_hh = self.households[0]

    def test_extract_and_exact_household_match(self) -> None:
        hh_id = self.sample_hh["id"]
        village = self.sample_hh["village"]
        head_name = self.sample_hh["headName"]
        sample_ocr = (
            f"Date: 2026-10-26\n"
            f"Household ID: {hh_id}\n"
            f"Village: {village}\n"
            f"Member Name: {head_name}\n"
            f"Visit Status: Completed\n"
            f"Follow-up Date: 2026-11-02\n"
            f"Notes: Routine ANC check done.\n"
        )
        dummy_b64 = base64.b64encode(b"fake-jpeg-bytes-for-test").decode("ascii")
        with patch("app.main.call_online_ocr", return_value=(sample_ocr, "ocr.space-online-v2")):
            resp = self.client.post(
                "/api/paper-import/extract",
                json={"imageBase64": dummy_b64, "mimeType": "image/jpeg"},
            )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["provider"], "ocr.space-online-v2")
        self.assertEqual(data["extracted"]["householdId"], hh_id)
        self.assertEqual(data["extracted"]["visitStatus"], "Completed")
        self.assertEqual(data["match"]["confidence"], "high")
        self.assertFalse(data["match"]["needsConfirmation"])
        self.assertTrue(len(data["fingerprint"]) > 8)

    def test_low_confidence_and_emergency_flag(self) -> None:
        raw_text = (
            "Date: 2026-10-26\n"
            "Member Name: Unknown Person XYZ\n"
            "Village: Unknown\n"
            "Notes: Pregnant woman has severe headache and high BP, refer immediately\n"
        )
        parsed = parse_paper_record_text(raw_text)
        self.assertTrue(parsed["emergencyFlag"])
        match = match_household_register(parsed)
        self.assertFalse(match["matched"])
        self.assertEqual(match["confidence"], "low")
        self.assertTrue(match["needsConfirmation"])

    def test_fuzzy_name_and_village_spelling_variation(self) -> None:
        hh_id = self.sample_hh["id"]
        village = self.sample_hh["village"]
        head_name = self.sample_hh["headName"]
        # Simulate slight OCR typo on name + village
        typo_name = f"{head_name}a"
        typo_village = village[:-1] + "r" if len(village) > 4 else village
        parsed = parse_paper_record_text(
            f"{typo_name}\nVillage: {typo_village}\nVisit: Done\n"
        )
        match = match_household_register(parsed)
        self.assertTrue(match["matched"])
        self.assertEqual(match["householdId"], hh_id)
        self.assertEqual(match["village"], village)
        self.assertGreaterEqual(match["confidenceScore"], 75)

    def test_duplicate_fingerprint_deterministic(self) -> None:
        parsed = parse_paper_record_text("Date: 2026-10-26\nHousehold ID: HH-008MLZ\nVisit Status: Completed\n")
        match = {"householdId": "HH-008MLZ"}
        fp1 = compute_record_fingerprint(parsed, match)
        fp2 = compute_record_fingerprint(parsed, match)
        self.assertEqual(fp1, fp2)


if __name__ == "__main__":
    unittest.main()
