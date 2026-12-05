import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import finish_site as fs  # noqa: E402


class FinishSiteTest(unittest.TestCase):
    def build(self, html):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        site = Path(tmp.name)
        (site / "help").mkdir()
        (site / "app.js").write_text("one", encoding="utf-8")
        (site / "index.html").write_text(html, encoding="utf-8")
        (site / "help" / "a.html").write_text('<script src="../app.js" defer></script>', encoding="utf-8")
        fs.finish(site)
        return site

    def test_mail_link_is_wrapped_once(self):
        site = self.build('<p><a class="tap" href="mailto:x@example.com">x@example.com</a></p>')
        fs.finish(site)
        text = (site / "index.html").read_text(encoding="utf-8")
        self.assertEqual(text.count("<!--email_off-->"), 1)
        self.assertIn('<!--email_off--><a class="tap" href="mailto:x@example.com">x@example.com</a><!--/email_off-->', text)

    def test_local_script_gets_a_hash_that_follows_the_content(self):
        page = '<script src="app.js" defer></script><script src="https://example.com/b.js"></script>'
        first = (self.build(page) / "index.html").read_text(encoding="utf-8")
        self.assertRegex(first, r'src="app\.js\?v=[0-9a-f]{8}"')
        self.assertIn('src="https://example.com/b.js"', first)
        site = self.build(page)
        (site / "app.js").write_text("two", encoding="utf-8")
        (site / "index.html").write_text(page, encoding="utf-8")
        fs.finish(site)
        self.assertNotEqual(first, (site / "index.html").read_text(encoding="utf-8"))
        self.assertRegex((site / "help" / "a.html").read_text(encoding="utf-8"), r"\.\./app\.js\?v=[0-9a-f]{8}")

    def test_workflow_runs_the_finish_step_before_the_check(self):
        flow = (ROOT / ".github/workflows/status.yml").read_text(encoding="utf-8")
        self.assertLess(flow.index("tools/finish_site.py"), flow.index("tools/check_site.py --site _site"))


if __name__ == "__main__":
    unittest.main()
