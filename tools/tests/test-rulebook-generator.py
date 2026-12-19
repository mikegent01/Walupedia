#!/usr/bin/env python3
"""Tests for the generic rulebook generator, forms discovery and new-book creation.

  python tools/tests/test-rulebook-generator.py

No LM Studio calls: --book mages must stay byte-identical, --book iron-legion
must point at its own files, discover() must find forms, and create_book(blank)
must write a valid entry/theme/outline into a temporary copy (the real
books.json is never touched).
"""
from __future__ import annotations

import importlib.util
import json
import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / "tools"
sys.path.insert(0, str(TOOLS))
BOOKS = ROOT / "Reputation-Matrix2" / "data" / "laws" / "books.json"


def load(name: str, file: str):
    spec = importlib.util.spec_from_file_location(name, TOOLS / file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class MagesUnchanged(unittest.TestCase):
    def test_default_and_book_mages_identical(self):
        ref = load("gen_ref", "gen-mages-guild-code.py")
        mod = load("gen_mages", "gen-mages-guild-code.py")
        mod.apply_book("mages")
        for name in ("OUT", "OUTLINE", "PROGRESS", "VOICE", "BOOK_TITLE", "LORE_HINT", "SOURCE_MARKERS", "PACK_MARKERS"):
            self.assertEqual(getattr(mod, name), getattr(ref, name), name)
        self.assertEqual(mod.BROWSE, ref.BROWSE)
        self.assertIsNone(mod.PARTS)
        self.assertTrue(str(mod.OUT).endswith("mages-guild-code.json"))
        self.assertTrue(mod.VOICE.startswith("You are a clerk of the Mages' Guild Accords Desk"))
        self.assertEqual(mod.BOOK_TITLE, "Mages' Guild Codex")
        data = {"sections": []}
        mod.ensure_book(data)
        self.assertEqual(data["parts"][1]["title"], "Organization, Seals, and Who May Speak for the Guild")
        self.assertEqual(len(data["parts"]), 15)
        # the lore query keeps the old hint words
        import lore_search
        self.assertTrue(str(lore_search.CODE_PATH).endswith("mages-guild-code.json"))
        self.assertEqual(lore_search.SLOT_HINT, "mages guild autumnwood accords")

    def test_forms_default_unchanged(self):
        forms = load("forms_m", "gen-mages-forms.py")
        forms.apply_book("mages")
        self.assertEqual(forms.PREFIX, "MG")
        self.assertTrue(str(forms.OUT).endswith("mages-forms.json"))
        self.assertEqual(len(forms.WANT_FORMS), 6)
        self.assertIn("Guild Marks", forms.VOICE_FORM)
        self.assertEqual(forms.validate_form({"id": "MG-400A", "cite": "400.1", "title": "t", "status": "active",
                                              "fields": [{"name": "a", "label": "A", "type": "text"}]}, set()), [])


class IronLegionPaths(unittest.TestCase):
    def test_book_iron_legion(self):
        mod = load("gen_il", "gen-mages-guild-code.py")
        entry = mod.apply_book("iron-legion")
        try:
            self.assertEqual(mod.OUT, ROOT / entry["data"])
            self.assertEqual(mod.OUTLINE, ROOT / entry["generator"]["outline"])
            self.assertEqual(mod.PROGRESS, ROOT / entry["generator"]["progress"])
            self.assertEqual(mod.VOICE, entry["generator"]["voice"])
            self.assertEqual(mod.LORE_HINT, "Iron Legion")
            self.assertEqual(mod.BROWSE, [ROOT / p for p in entry["generator"]["browse"]])
            self.assertTrue(mod.PARTS and mod.PARTS[0]["id"] == "front")
            data = mod.blank_book_data()
            mod.ensure_book(data)
            self.assertEqual(data["meta"]["title"], "Iron Legion Field Regulations")
            self.assertGreaterEqual(len(data["sections"]), 40)
            self.assertTrue(all(s["status"] == "reserved" for s in data["sections"]))
            import lore_search
            self.assertEqual(Path(lore_search.CODE_PATH), mod.OUT)
            self.assertEqual(lore_search.SLOT_HINT, "iron legion")
        finally:
            import lore_search
            lore_search.configure(code_path=lore_search.DATA / "laws" / "mages-guild-code.json",
                                  slot_hint="mages guild autumnwood accords")

    def test_outline_clean(self):
        o = json.loads((ROOT / "Reputation-Matrix2/data/laws/iron-legion-regulations-outline.json").read_text(encoding="utf-8"))
        ids = {p["id"] for p in o["parts"]}
        cites = [s["cite"] for s in o["slots"]]
        self.assertEqual(len(cites), len(set(cites)))
        self.assertTrue(all(s["part"] in ids for s in o["slots"]))
        blob = json.dumps(o).lower()
        self.assertNotRegex(blob, r"\bmike\b")

    def test_forms_book(self):
        forms = load("forms_il", "gen-mages-forms.py")
        forms.apply_book("iron-legion")
        self.assertEqual(forms.PREFIX, "IL")
        self.assertTrue(str(forms.OUT).endswith("iron-legion-forms.json"))
        self.assertEqual(forms.WANT_FORMS, {})
        self.assertNotIn("Guild Marks", forms.VOICE_FORM)
        self.assertIn('"help"', forms.VOICE_FORM)
        self.assertTrue(forms.validate_form({"id": "MG-400A", "cite": "400.1", "title": "t", "status": "active",
                                             "fields": [{"name": "a", "label": "A", "type": "text"}]}, set()))
        import lore_search
        lore_search.configure(code_path=lore_search.DATA / "laws" / "mages-guild-code.json",
                              slot_hint="mages guild autumnwood accords")


class Discover(unittest.TestCase):
    def test_discover(self):
        forms = load("forms_d", "gen-mages-forms.py")
        secs = [
            {"cite": "1.1", "kind": "intro", "title": "Short Title", "brief": "filing rules", "body": []},
            {"cite": "300.4", "title": "Courts", "brief": "", "body": [{"text": "File Form IL-3004B with the Tribune and Form 500-A."}]},
            {"cite": "500.2", "title": "Requisition from Stores", "brief": "", "body": []},
            {"cite": "500.3", "title": "Requisition from Civilians", "brief": "", "body": []},
            {"cite": "600.1", "title": "Doctrine", "brief": "Ends wars", "body": []},
        ]
        found = forms.discover(secs, [{"id": "IL-5003A", "cite": "500.3"}], prefix="IL", want={})
        ids = [f for _c, f, _w in found]
        self.assertIn("IL-3004B", ids)          # explicit, cite resolved by digits
        self.assertIn("IL-500A", ids)           # "Form 500-A" style
        self.assertIn("IL-5002A", ids)          # keyword title
        self.assertNotIn("IL-5003A", ids)       # already has a form
        self.assertFalse(any(c == "1.1" for c, _f, _w in found))  # front matter skipped
        self.assertFalse(any(c == "600.1" for c, _f, _w in found))
        cites = dict((f, c) for c, f, _w in found)
        self.assertEqual(cites["IL-3004B"], "300.4")
        # next free letter
        found2 = forms.discover([{"cite": "500.2", "title": "Requisition", "body": []}],
                                [{"id": "IL-5002A", "cite": "900.9"}], prefix="IL", want={})
        self.assertEqual(found2[0][1], "IL-5002B")


class NewBook(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="rulebook-test-"))
        laws = self.tmp / "Reputation-Matrix2" / "data" / "laws"
        laws.mkdir(parents=True)
        shutil.copy(BOOKS, laws / "books.json")
        self.books = laws / "books.json"
        self.real_before = BOOKS.read_bytes()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)
        self.assertEqual(BOOKS.read_bytes(), self.real_before, "real books.json must not change")

    def test_blank_book(self):
        nb = load("nb", "rulebook_newbook.py")
        before = self.books.read_text(encoding="utf-8")
        res = nb.create_book(id="harbour-code", title="Rogueport Harbour Code", brief="dock dues and berths",
                             blank=True, root=self.tmp)
        self.assertTrue(res["ok"])
        after = self.books.read_text(encoding="utf-8")
        # existing text untouched, entry appended
        self.assertTrue(after.startswith(before[: before.rindex("}\n  ]")]))
        reg = json.loads(after)
        self.assertEqual(reg["books"][-1]["id"], "harbour-code")
        e = reg["books"][-1]
        self.assertRegex(e["formPrefix"], r"^[A-Z]{2,3}$")
        for k in ("data", "forms", "theme"):
            self.assertTrue((self.tmp / e[k]).exists(), k)
        self.assertEqual(e["data"], "Reputation-Matrix2/data/laws/harbour-code.json")
        self.assertEqual(e["generator"]["progress"], "Reputation-Matrix2/data/laws/harbour-code-progress.json")
        css = (self.tmp / e["theme"]).read_text(encoding="utf-8")
        body = re.sub(r"/\*.*?\*/", "", css, flags=re.S).strip()
        self.assertTrue(body.startswith(":root {") and body.endswith("}"))
        self.assertEqual(body.count("{"), 1)
        for v in nb.THEME_VARS:
            self.assertIn(v + ":", css)
        outline = json.loads((self.tmp / e["generator"]["outline"]).read_text(encoding="utf-8"))
        self.assertTrue(20 <= len(outline["slots"]) <= 60)
        data = json.loads((self.tmp / e["data"]).read_text(encoding="utf-8"))
        self.assertEqual(len(data["sections"]), len(outline["slots"]))
        self.assertEqual(data["meta"]["title"], "Rogueport Harbour Code")
        forms = json.loads((self.tmp / e["forms"]).read_text(encoding="utf-8"))
        self.assertEqual(forms["forms"], [])
        # refusals
        with self.assertRaises(nb.BookError):
            nb.create_book(id="harbour-code", title="Again", blank=True, root=self.tmp)
        with self.assertRaises(nb.BookError):
            nb.create_book(id="Bad_Id", title="x", blank=True, root=self.tmp)
        with self.assertRaises(nb.BookError):
            nb.create_book(id="outside", title="x", blank=True, root=self.tmp, sources=["../../etc/passwd"])

    def test_validators(self):
        nb = load("nb2", "rulebook_newbook.py")
        pal = nb.valid_palette({"--bg": "#000", "--ink": "red; } body{x", "--body-font": "Georgia, serif", "--accent": "rgb(1,2,3)"})
        self.assertEqual(pal["--bg"], "#000")
        self.assertEqual(pal["--ink"], nb.DEFAULT_THEME["--ink"])
        self.assertEqual(pal["--accent"], "rgb(1,2,3)")
        self.assertEqual(nb.valid_outline({"parts": [], "slots": []}, "T", None), nb.blank_outline("T", None))
        e = nb.merge_entry(nb.blank_entry("x", "Some Book", None, None, self.tmp),
                           {"formPrefix": "toolong", "cover": {"motto": "<script>x</script>hi mike"}, "data": "../evil"})
        self.assertNotEqual(e["formPrefix"], "TOOLONG")
        self.assertEqual(e["data"], "Reputation-Matrix2/data/laws/x.json")
        self.assertNotIn("<script>", e["cover"]["motto"])
        self.assertNotRegex(e["cover"]["motto"].lower(), r"\bmike\b")


if __name__ == "__main__":
    unittest.main(verbosity=2)
