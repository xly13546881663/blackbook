#!/usr/bin/env python3
"""生成单文件审核预览(内联 CSS/种子/JS)。仅供打开审核, 正式版仍是多文件 PWA。
用法: python3 tools/make-preview.py [输出路径]"""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
html = (ROOT / "index.html").read_text(encoding="utf-8")
css = (ROOT / "styles.css").read_text(encoding="utf-8")
seed = (ROOT / "data/seed.js").read_text(encoding="utf-8")
app = (ROOT / "app.js").read_text(encoding="utf-8")
html = html.replace('<link rel="manifest" href="./manifest.webmanifest">', "")
html = html.replace('<link rel="icon" href="./icons/icon.svg" type="image/svg+xml">', "")
html = html.replace('<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">', "")
html = html.replace('<link rel="stylesheet" href="./styles.css">', f"<style>\n{css}\n</style>")
html = html.replace('<script src="./data/seed.js"></script>', f"<script>\n{seed}\n</script>")
html = html.replace('<script src="./app.js"></script>', f"<script>\n{app}\n</script>")
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "BlackBook-preview.html"
out.write_text(html, encoding="utf-8")
print("wrote", out, len(html), "bytes")
