"""Render the article drawings to the theme's articles/ folder as WebP, 1600 and 800 pixels wide.

Usage: python3 render_article_pictures.py [SLUG ...]     Needs Playwright, a Chromium browser and Pillow.
"""
from io import BytesIO
from pathlib import Path
import os
import shutil
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

from build_article_pictures import PICTURES, draw

OUT = Path(__file__).resolve().parents[1] / "themes" / "electrical-workbench-savoy" / "articles"


def main(slugs):
    OUT.mkdir(exist_ok=True)
    chrome = os.environ.get("CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome)
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        for slug in slugs:
            page.set_content(f'<style>body{{margin:0}}svg{{display:block}}</style>{draw(slug)}')
            image = Image.open(BytesIO(page.screenshot())).convert("RGB")
            for width, name in ((1600, slug), (800, f"{slug}-800")):
                image.resize((width, width * 9 // 16), Image.LANCZOS).save(OUT / f"{name}.webp", quality=80, method=5)
        browser.close()


if __name__ == "__main__":
    main(sys.argv[1:] or list(PICTURES))
    print("Rendered", len(sys.argv[1:] or PICTURES))
