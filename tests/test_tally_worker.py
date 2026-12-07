"""AN850 tally Worker (Pages Function /api/tally): the files are the reviewed copy and the D1 binding is in the config."""
import hashlib
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def tree8(root):
    # same walk as scripts/farm/mapquirk-tree.py: sorted os.walk, relpath + NUL + sha256(file)
    h = hashlib.sha256()
    for dp, dn, fn in os.walk(root):
        dn.sort()
        for f in sorted(fn):
            p = os.path.join(dp, f)
            rel = os.path.relpath(p, root).replace(os.sep, '/')
            with open(p, 'rb') as fh:
                h.update(rel.encode() + b'\0' + hashlib.sha256(fh.read()).digest())
    return h.hexdigest()[:8]


class TallyWorker(unittest.TestCase):
    def test_function_files_are_the_reviewed_copy(self):
        # usa-heavy re-pin, laneR2 R-AN850TALLY-14 + -15 (tally.js 71de9c8a: mode usa-heavy, WINDOW_FLIGHTS 16)
        self.assertEqual(tree8(os.path.join(ROOT, 'functions')), "6613d37c")  # b9t14 destinations.js (game-v2g copy, ~2 flights/day per US place); was 707dd31b
        self.assertEqual(tree8(os.path.join(ROOT, 'shared')), "69989c8f")

    def test_d1_binding_in_the_project_config(self):
        with open(os.path.join(ROOT, 'wrangler.toml'), encoding='utf-8') as fh:
            toml = fh.read()
        self.assertIn('pages_build_output_dir = "_site"', toml)
        self.assertIn('[[d1_databases]]', toml)
        self.assertIn('binding = "TALLY"', toml)
        self.assertIn('database_id = "f110f9bf-c243-465e-ae35-5b43fc96fde8"', toml)

    def test_function_reads_no_visitor_data(self):
        with open(os.path.join(ROOT, 'functions', 'api', 'tally.js'), encoding='utf-8') as fh:
            js = fh.read()
        # the only request headers read are origin and content-type (no IP, cookie or user agent)
        import re
        read = set(h.lower() for h in re.findall(r"headers\.get\(\s*['\"]([^'\"]+)['\"]", js))
        self.assertEqual(read, {'origin', 'content-type'})
        self.assertNotIn('request.cf', js)


if __name__ == '__main__':
    unittest.main()
