import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class HeadersTest(unittest.TestCase):
    def test_play_modules_revalidate(self):
        rules, path = {}, None
        for line in (ROOT / "_headers").read_text().splitlines():
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            if not line[0].isspace():
                path = line.strip()
                rules[path] = []
            else:
                rules[path].append(line.strip())
        for p in ("/play/src/*", "/play/assets/flags/*"):
            self.assertIn("Cache-Control: no-cache", rules.get(p, []), p)

    def test_workflow_copies_headers_into_site(self):
        wf = (ROOT / ".github/workflows/status.yml").read_text()
        loop = re.search(r"for file in ([^;]+); do", wf)
        self.assertIsNotNone(loop)
        self.assertIn("_headers", loop.group(1).split())


if __name__ == "__main__":
    unittest.main()
