"""把按角色归属的真实台词写回 processed/movies.jsonl，随索引进 ES。

数据通路：
  collect_role_quotes.py → processed/role_quotes.jsonl → 本脚本 → movies.jsonl
                          → index.run_index build --recreate --only movies
                          → MovieHit.role_quotes → 该角色的对话提示词

每条台词都来自英文维基语录对应角色的小节，并翻成中文；只有匹配到当前角色的
才会注入，从根上避免把别人的台词安到自己身上。

用法：.venv/Scripts/python.exe scripts/merge_movie_quotes.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROCESSED = ROOT / "data_lake" / "processed" / "movies.jsonl"
QUOTES = ROOT / "data_lake" / "processed" / "role_quotes.jsonl"


def norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text or "").lower())


def main() -> None:
    if not QUOTES.exists():
        raise SystemExit(f"先运行 collect_role_quotes.py 生成 {QUOTES}")

    qmap: dict[str, list[dict]] = {}
    for line in QUOTES.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        row = json.loads(line)
        mid = str(row.get("movie_id") or "")
        entries: list[dict] = []
        for character, items in (row.get("by_role") or {}).items():
            zh = [str(x.get("zh") or "").strip() for x in items]
            en = [str(x.get("en") or "").strip() for x in items]
            # 没翻出来的保留英文原句，至少不是编的
            lines = [z if re.search(r"[\u4e00-\u9fff]", z) else e for z, e in zip(zh, en)]
            lines = [x for x in lines if x][:6]
            if lines:
                entries.append({"character": character, "lines": lines, "lines_en": en[:6]})
        if entries:
            qmap[mid] = entries

    rows = [json.loads(line) for line in PROCESSED.read_text(encoding="utf-8").splitlines() if line.strip()]
    updated = 0
    total = 0
    for row in rows:
        entries = qmap.get(str(row.get("movie_id") or ""))
        row["role_quotes"] = entries or []
        if entries:
            updated += 1
            total += sum(len(e["lines"]) for e in entries)

    tmp = PROCESSED.with_suffix(".jsonl.tmp")
    tmp.write_text(
        "\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n",
        encoding="utf-8",
    )
    tmp.replace(PROCESSED)
    print(f"movies with role quotes: {updated}")
    print(f"total real lines: {total}")


if __name__ == "__main__":
    main()
