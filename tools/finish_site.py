"""Last pass over the built site (AN834). Run after every page is in _site, before the reference check.

1. Cloudflare rewrites e-mail links into /cdn-cgi/l/email-protection, which is a 404 for a reader without scripts.
   Each mail link goes between the documented email_off comments.
2. Browsers keep .js and .css files for four hours. Each local reference gets ?v=<content hash>,
   so a changed file has a new URL at once.
"""
import argparse
import hashlib
import re
from pathlib import Path

MAIL = re.compile(r'(?<!<!--email_off-->)<a\b[^>]*\bhref="mailto:[^"]*"[^>]*>.*?</a>', re.S)
ASSET = re.compile(r'(<(?:script|link)\b[^>]*?\b(?:src|href)=")([^"?#:]+\.(?:js|css))(")')


def protect_mail(html):
    return MAIL.sub(lambda m: "<!--email_off-->" + m.group(0) + "<!--/email_off-->", html)


def stamp_assets(html, page, site):
    def one(match):
        ref = match.group(2)
        if ref.startswith("//"):
            return match.group(0)
        target = site / ref.lstrip("/") if ref.startswith("/") else page.parent / ref
        if not target.is_file():
            return match.group(0)
        digest = hashlib.sha256(target.read_bytes()).hexdigest()[:8]
        return f"{match.group(1)}{ref}?v={digest}{match.group(3)}"

    return ASSET.sub(one, html)


def finish(site):
    changed = 0
    for page in sorted(site.rglob("*.html")):
        before = page.read_text(encoding="utf-8")
        after = stamp_assets(protect_mail(before), page, site)
        if after != before:
            page.write_text(after, encoding="utf-8")
            changed += 1
    return changed


def main():
    parser = argparse.ArgumentParser(description="Finish the built site.")
    parser.add_argument("--site", type=Path, required=True)
    args = parser.parse_args()
    if not (args.site / "index.html").is_file():
        raise SystemExit(f"{args.site}: no index.html")
    print(f"finish_site: {finish(args.site)} pages changed")


if __name__ == "__main__":
    main()
