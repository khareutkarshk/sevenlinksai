#!/usr/bin/env python3
"""iStock search + numbered contact sheets.

  istock.py search <name> "<phrase>" [--film] [--pages N] [--param k=v ...]
      writes <data>/<name>.json  (list of assets: n, id, title, collection, thumb, url)
  istock.py sheet <name> [--cols 5] [--start 1] [--count 30]
      downloads thumbs and writes <data>/<name>-sheet-<k>.jpg with big index numbers

Data lands in ./data under the current working directory: run it from a scratch folder, never from
the project, and read the downloaded pages and thumbnails with `python3 -I`.
"""
import json, os, re, sys, time, urllib.parse, urllib.request, html as htmlmod
from concurrent.futures import ThreadPoolExecutor

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
DATA = os.path.abspath("data")
os.makedirs(DATA, exist_ok=True)


def get(url, binary=False):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9"})
    with urllib.request.urlopen(req, timeout=40) as r:
        b = r.read()
    return b if binary else b.decode("utf-8", "ignore")


def parse(page):
    m = re.search(r"<script type=\"application/json\" data-component='Search'>\s*(\{.*?\})\s*</script>", page, re.S)
    if not m:
        return [], None
    data = json.loads(m.group(1))
    g = data.get("search", {}).get("gallery", {})
    return g.get("assets", []), g


def search(name, phrase, film=False, pages=1, params=None):
    kind = "film" if film else "image"
    out, seen = [], set()
    for p in range(1, pages + 1):
        q = {"phrase": phrase, "sort": "best", "page": str(p)}
        if not film:
            q["mediatype"] = "photography"
        q.update(params or {})
        url = f"https://www.istockphoto.com/search/2/{kind}?" + urllib.parse.urlencode(q)
        assets, g = parse(get(url))
        if g and p == 1:
            print(f"{name}: {g.get('totalNumberOfResults')} results, lastPage {g.get('lastPage')}  <- {url}")
        for a in assets:
            if a["id"] in seen:
                continue
            seen.add(a["id"])
            thumb = htmlmod.unescape(a.get("thumbUrl") or "")
            title = re.sub(r"\s+(stock pictures|stock videos|stock photo|royalty-free).*$", "", a.get("altText") or "", flags=re.I)
            slug = (a.get("landingUrl") or a.get("assetDetailUrl") or "")
            out.append({
                "n": len(out) + 1,
                "id": a["id"],
                "title": title[:160],
                "collection": a.get("istockCollection"),
                "thumb": thumb,
                "preview": htmlmod.unescape(a.get("filmPreviewUrl") or ""),
                "clip": a.get("clipLength"),
                "def": a.get("filmDefinition"),
                "url": ("https://www.istockphoto.com" + slug) if slug.startswith("/") else slug,
            })
        if not assets:
            break
        time.sleep(0.8)
    json.dump(out, open(os.path.join(DATA, f"{name}.json"), "w"), indent=1)
    print(f"saved {len(out)} -> {name}.json")


def sheet(name, cols=5, start=1, count=30):
    from PIL import Image, ImageDraw, ImageFont
    items = json.load(open(os.path.join(DATA, f"{name}.json")))
    sel = [a for a in items if start <= a["n"] < start + count]
    tdir = os.path.join(DATA, "thumbs")
    os.makedirs(tdir, exist_ok=True)

    def fetch(a):
        path = os.path.join(tdir, f"{a['id']}.jpg")
        if not os.path.exists(path) and a["thumb"]:
            try:
                open(path, "wb").write(get(a["thumb"], binary=True))
            except Exception as e:
                print("thumb fail", a["id"], e)
        return path

    with ThreadPoolExecutor(8) as ex:
        paths = list(ex.map(fetch, sel))
    W, H = 400, 300
    rows = (len(sel) + cols - 1) // cols
    im = Image.new("RGB", (cols * W, rows * H), "white")
    d = ImageDraw.Draw(im)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 30)
        small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 13)
    except Exception:
        font = small = ImageFont.load_default()
    for i, (a, p) in enumerate(zip(sel, paths)):
        x, y = (i % cols) * W, (i // cols) * H
        try:
            t = Image.open(p).convert("RGB")
            t.thumbnail((W - 6, H - 24))
            im.paste(t, (x + 3 + (W - 6 - t.width) // 2, y + 3 + (H - 24 - t.height) // 2))
        except Exception:
            pass
        d.rectangle([x + 3, y + 3, x + 58, y + 40], fill="black")
        d.text((x + 8, y + 5), str(a["n"]), fill="white", font=font)
        tag = ("S " if (a.get("collection") or "").lower().startswith("signature") else "E ") + (a["title"][:52])
        d.text((x + 5, y + H - 20), tag, fill="black", font=small)
    k = (start - 1) // count + 1
    out = os.path.join(DATA, f"{name}-sheet-{k}.jpg")
    im.save(out, quality=82)
    print(out)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "search":
        film = "--film" in a
        pages = int(a[a.index("--pages") + 1]) if "--pages" in a else 1
        params = {}
        for i, v in enumerate(a):
            if v == "--param":
                k, val = a[i + 1].split("=", 1)
                params[k] = val
        search(a[1], a[2], film=film, pages=pages, params=params)
    elif a[0] == "sheet":
        cols = int(a[a.index("--cols") + 1]) if "--cols" in a else 5
        start = int(a[a.index("--start") + 1]) if "--start" in a else 1
        count = int(a[a.index("--count") + 1]) if "--count" in a else 30
        sheet(a[1], cols, start, count)
