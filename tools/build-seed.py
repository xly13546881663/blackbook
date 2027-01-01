#!/usr/bin/env python3
"""从 GitHub 公开 API 拉取 curated.json 中仓库的真实元数据，生成 data/seed.js。
只读公开 API，不需要 token，不执行任何外部仓库代码。
用法: python3 tools/build-seed.py
"""
import json, urllib.request, pathlib, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
curated = json.loads((ROOT / "data/curated.json").read_text(encoding="utf-8"))
seed = []
for full_name, meta in curated.items():
    req = urllib.request.Request(
        f"https://api.github.com/repos/{full_name}",
        headers={"Accept": "application/vnd.github+json", "User-Agent": "BlackBook-seed-builder"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        d = json.load(resp)
    seed.append({
        "id": d["id"], "fullName": d["full_name"], "name": d["name"],
        "owner": d["owner"]["login"], "avatar": d["owner"]["avatar_url"],
        "url": d["html_url"], "description": d.get("description") or "",
        "stars": d["stargazers_count"], "forks": d["forks_count"],
        "language": d.get("language") or "—",
        "license": (d.get("license") or {}).get("spdx_id") or "未标注",
        "topics": d.get("topics") or [], "createdAt": d["created_at"],
        "pushedAt": d["pushed_at"], "homepage": d.get("homepage") or "",
        "archived": bool(d.get("archived")), "curated": True, **meta,
    })
    print(full_name, d["stargazers_count"])
out = {"fetchedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(), "repos": seed}
(ROOT / "data/seed.js").write_text(
    "window.BLACKBOOK_SEED=" + json.dumps(out, ensure_ascii=False) + ";\n", encoding="utf-8")
print("wrote", len(seed), "repos -> data/seed.js")
