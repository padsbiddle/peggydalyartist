#!/usr/bin/env python3
"""
Copy the paintings from Peggy's Google Sheet into content.json.

The "Paintings" tab of the sheet is published to the web as CSV
(Google Sheets: File > Share > Publish to web > "Website (publish this tab)" > CSV).
That tab only pulls the public columns from the Paintings tab, so costs and
profit never leave the sheet.
Run from the site folder:

    python3 tools/sheet-to-json.py "https://docs.google.com/spreadsheets/d/e/.../pub?gid=0&single=true&output=csv"

or with a downloaded CSV file instead of the link. If SHEET_CSV_URL is set,
it is used when no argument is given (that is how the hourly GitHub job runs it).

Every row is checked first. If anything is wrong (missing title, no image
for the id, unknown status...), nothing is written and the problems are listed,
so a typo in the sheet never breaks the site.

Only the "artworks" list in content.json is replaced. Email, Instagram,
print prices and everything else in content.json are left alone.
Plain Python 3, no extra packages needed.
"""
import csv
import io
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content.json"
IMAGES = ROOT / "images"
STATUSES = {"available", "sold", "not for sale"}
REQUIRED = ["id", "title", "status", "alt text"]


def read_csv(src):
    if re.match(r"https?://", src):
        req = urllib.request.Request(src, headers={"User-Agent": "sheet-to-json"})
        with urllib.request.urlopen(req, timeout=30) as r:
            text = r.read().decode("utf-8-sig")
    else:
        text = Path(src).read_text(encoding="utf-8-sig")
    if text.lstrip().lower().startswith("<!doctype") or "<html" in text[:500].lower():
        sys.exit("That link returned a web page, not CSV. Use File > Share > Publish to web, pick the Website (publish this tab) tab and CSV.")
    rows = list(csv.reader(io.StringIO(text)))
    if not rows:
        sys.exit("The sheet is empty.")
    head = [h.strip().lower() for h in rows[0]]
    missing = [c for c in REQUIRED if c not in head]
    if missing:
        sys.exit(f"The sheet's first row is missing these column headings: {', '.join(missing)}")
    return [dict(zip(head, (c.strip() for c in r))) for r in rows[1:] if any(c.strip() for c in r)]


def build(rows):
    errors, seen, out = [], set(), []
    drafts, no_photo = [], []
    for n, r in enumerate(rows, start=2):  # row 1 is the headings
        where = f"Row {n} ({r.get('title') or r.get('id') or 'no title'})"
        if not r.get("status", "").strip():
            # No status yet = a painting still being added (no photo, no details).
            # Left off the site until a status is chosen.
            drafts.append(r.get("title") or r.get("id") or f"row {n}")
            continue
        pid = r.get("id", "")
        if re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", pid) and not (ROOT / f"images/{pid}.jpg").exists():
            # No photo yet: left off the site until images/<id>.jpg is added.
            no_photo.append(r.get("title") or pid)
            continue
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", pid):
            errors.append(f"{where}: id must be lowercase letters, numbers and hyphens, e.g. muckross-abbey")
        elif pid in seen:
            errors.append(f"{where}: id '{pid}' is used twice")
        seen.add(pid)
        if not r.get("title"):
            errors.append(f"{where}: title is empty")
        if not r.get("alt text"):
            errors.append(f"{where}: alt text is empty (describe the painting for blind visitors)")
        status = r.get("status", "").lower()
        if status not in STATUSES:
            errors.append(f"{where}: status must be available, sold or not for sale")
        price_txt = r.get("price", "").replace("€", "").replace(",", "").strip()
        price = None
        if price_txt:
            try:
                price = int(float(price_txt))
            except ValueError:
                errors.append(f"{where}: price '{r.get('price')}' is not a number")
        image = f"images/{pid}.jpg"
        if pid and not (ROOT / image).exists():
            errors.append(f"{where}: no image found at {image}")
        photos = []
        for f in [p.strip() for p in r.get("in-situ photos", "").split(",") if p.strip()]:
            if not (IMAGES / f).exists():
                errors.append(f"{where}: in-situ photo images/{f} not found")
            photos.append({"src": f"images/{f}", "alt": f"{r.get('title')} by Peggy Daly, hanging on a wall"})
        print_url = r.get("print link", "")
        if print_url and not print_url.startswith("https://"):
            errors.append(f"{where}: print link must start with https://")
        stock = []
        for part in [x.strip() for x in r.get("prints in stock", "").split(";") if x.strip()]:
            bits = [b.strip() for b in part.split("|")]
            if len(bits) != 4 or not bits[3].isdigit():
                errors.append(f"{where}: can't read 'Prints in stock' entry '{part}'")
                continue
            try:
                sprice = int(float(bits[2])) if bits[2] else None
            except ValueError:
                sprice = None
            stock.append({"product": bits[0], "print": bits[1], "price": sprice, "count": int(bits[3])})
        out.append({
            "id": pid,
            "title": r.get("title", ""),
            "image": image,
            "alt": r.get("alt text", ""),
            "medium": r.get("medium", ""),
            "size": r.get("size", ""),
            "framedSize": r.get("framed size", ""),
            "price": price,
            "status": status,
            "photos": photos,
            "description": r.get("description", ""),
            "printUrl": print_url,
            "printStock": stock,
        })
    if drafts:
        print(f"Not on the site yet (no status chosen): {', '.join(drafts)}")
    if no_photo:
        print(f"Not on the site yet (no photo in images/): {', '.join(no_photo)}")
    if not out:
        errors.append("The sheet has no paintings in it.")
    return out, errors


def write(artworks):
    text = CONTENT.read_text(encoding="utf-8")
    json.loads(text)  # make sure the current file is valid before touching it
    start = text.index('"artworks": [')
    end = text.rindex("]")
    lines = ",\n".join("    " + json.dumps(a, ensure_ascii=False).replace('{"', '{ "').replace('"}', '" }').replace('null}', 'null }') for a in artworks)
    new = text[:start] + '"artworks": [\n' + lines + "\n  " + text[end:]
    json.loads(new)
    if new == text:
        print("No changes: content.json already matches the sheet.")
        return
    CONTENT.write_text(new, encoding="utf-8")
    print(f"content.json updated: {len(artworks)} paintings.")


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("SHEET_CSV_URL", "")
    if not src:
        sys.exit("Give the sheet's published CSV link (or a CSV file) as the first argument.")
    artworks, errors = build(read_csv(src))
    if errors:
        print("Nothing was changed. Please fix these in the sheet:")
        for e in errors:
            print("  - " + e)
        sys.exit(1)
    write(artworks)


if __name__ == "__main__":
    main()
