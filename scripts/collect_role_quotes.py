"""采集**按角色归属**的真实电影台词（英文维基语录 + GLM 中文翻译）。

为什么做这个：
  中文维基语录覆盖少且不按角色分节，模型会把台词安错人；实测模型还会编台词。
  英文维基语录的电影条目按角色分节（<h2>Cobb</h2> → <li>台词</li>），
  正好能和 TMDB 的 cast_roles.character 英文名精确配对 —— 只有确认是这个人说的
  才注入这个角色的对话上下文，从根上避免张冠李戴和编造。

数据通路：
  en.wikiquote REST HTML → 角色台词（英文原句）→ GLM 批量翻成自然中文
  → processed/role_quotes.jsonl → merge → ES nested role_quotes → 角色提示词

用法：
  .venv/Scripts/python.exe scripts/collect_role_quotes.py --limit 80
  .venv/Scripts/python.exe scripts/collect_role_quotes.py --limit 80 --no-translate
"""
from __future__ import annotations

import argparse
import difflib
import html as html_mod
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from common.settings import settings  # noqa: E402

PROCESSED = ROOT / "data_lake" / "processed" / "movies.jsonl"
OUT = ROOT / "data_lake" / "processed" / "role_quotes.jsonl"
API = "https://en.wikiquote.org/w/api.php"
REST = "https://en.wikiquote.org/api/rest_v1/page/html"
PROXY = "http://127.0.0.1:12001"
UA = "MovieBoxResearch/1.0 (https://example.com; moviebox@example.com) python-urllib"

opener = urllib.request.build_opener(
    urllib.request.ProxyHandler({"https": PROXY, "http": PROXY}),
)
opener.addheaders = [("User-Agent", UA)]

_SECTION = re.compile(
    r'<section[^>]*>\s*<h[23][^>]*?id="([^"]+)"[^>]*>(.*?)</h[23]>(.*?)</section>',
    re.S,
)
_LI = re.compile(r"<li[^>]*>(.*?)</li>", re.S)
_TAG = re.compile(r"<[^>]+>")
_STAGE = re.compile(r"\[[^\]]*\]")
_SKIP = re.compile(r"(ISBN|Retrieved|Category|External links|Taglines|film\)|wikipedia)", re.I)


def get(url: str) -> str:
    for attempt in range(3):
        try:
            with opener.open(url, timeout=30) as resp:
                return resp.read().decode("utf-8", "ignore")
        except Exception:  # noqa: BLE001
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))
    return ""


def norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text or "").lower())


def find_page(title: str) -> str | None:
    url = f"{API}?{urllib.parse.urlencode({'action': 'query', 'list': 'search', 'srsearch': title + ' film', 'format': 'json', 'srlimit': 5})}"
    try:
        data = json.loads(get(url))
    except Exception:  # noqa: BLE001
        return None
    hits = [h["title"] for h in data.get("query", {}).get("search", [])]
    if not hits:
        return None
    # 优先片名完全匹配（含 (film) 消歧），否则按相似度
    for h in hits:
        if norm(h.replace("(film)", "")) == norm(title):
            return h
    best = max(hits, key=lambda h: difflib.SequenceMatcher(None, norm(h), norm(title)).ratio())
    return best if difflib.SequenceMatcher(None, norm(best), norm(title)).ratio() >= 0.55 else None


def lines_by_role(page_html: str, characters: list[str]) -> dict[str, list[str]]:
    """按 H2 角色节切台词，再用 TMDB 角色名配对。"""
    sections: dict[str, list[str]] = {}
    for m in _SECTION.finditer(page_html):
        heading = _TAG.sub("", m.group(2))
        heading = html_mod.unescape(heading).strip()
        body = m.group(3)
        lines: list[str] = []
        for li in _LI.findall(body):
            text = _STAGE.sub("", _TAG.sub("", li))
            text = html_mod.unescape(text).strip()
            if len(text) < 12 or len(text) > 180 or _SKIP.search(text):
                continue
            lines.append(text)
        if lines:
            sections[norm(heading)] = lines[:8]

    matched: dict[str, list[str]] = {}
    for character in characters:
        key = norm(character)
        if len(key) < 3:
            continue
        for heading, lines in sections.items():
            # 角色名互相包含（Cooper / Cooper's son 不误配：要求短的至少 4 字符）
            if key == heading or (len(key) >= 5 and len(heading) >= 4 and (key in heading or heading in key)):
                matched[character] = lines
                break
    return matched


def translate(lines: list[str]) -> list[str]:
    """GLM 批量翻译成自然中文；行数不齐就整批放弃，保留英文原句。"""
    if not lines or not (_configured := bool(settings.llm_api_key and settings.llm_base_url)):
        return lines
    base = settings.llm_base_url.rstrip("/")
    url = base if base.endswith("/chat/completions") else f"{base}/chat/completions"
    out: list[str] = []
    for start in range(0, len(lines), 25):
        batch = lines[start:start + 25]
        prompt = (
            "把下面这些电影台词逐句翻成自然的简体中文口语，保留人物说话的语气。"
            "按原顺序每行输出一句译文，不要编号、不要解释、不要加引号：\n"
            + "\n".join(f"{i + 1}. {s}" for i, s in enumerate(batch))
        )
        body = json.dumps({
            "model": settings.llm_model,
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0.3,
            "max_tokens": 1800,
        }).encode("utf-8")
        req = urllib.request.Request(url, data=body, headers={
            "Authorization": f"Bearer {settings.llm_api_key}",
            "Content-Type": "application/json",
        })
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                answer = json.loads(resp.read().decode("utf-8"))["choices"][0]["message"]["content"]
            parts = [re.sub(r"^\s*\d+[.、)]\s*", "", x).strip(" \"'“”") for x in answer.splitlines() if x.strip()]
            parts = [x for x in parts if x]
            if len(parts) == len(batch):
                out.extend(parts)
            else:
                # 行数不齐时按位置对齐，缺的留空给 --translate-only 再补
                out.extend(parts[:len(batch)] + [""] * max(0, len(batch) - len(parts)))
        except Exception:  # noqa: BLE001
            out.extend(batch)
        time.sleep(0.3)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=80)
    ap.add_argument("--no-translate", action="store_true")
    ap.add_argument("--translate-only", action="store_true", help="只补翻已采集但缺中文的台词")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    if args.translate_only:
        existing = [json.loads(l) for l in OUT.read_text(encoding="utf-8").splitlines() if l.strip()]
        missing = sorted({
            item["en"] for r in existing for v in r["by_role"].values() for item in v
            if not re.search(r"[\u4e00-\u9fff]", item.get("zh") or "")
        })
        print(f"missing translations: {len(missing)}", flush=True)
        zh = translate(missing)
        zmap = dict(zip(missing, zh))
        for r in existing:
            for items in r["by_role"].values():
                for item in items:
                    if not re.search(r"[\u4e00-\u9fff]", item.get("zh") or ""):
                        item["zh"] = zmap.get(item["en"], "")
        OUT.write_text(
            "\n".join(json.dumps(x, ensure_ascii=False) for x in existing) + "\n",
            encoding="utf-8",
        )
        done = sum(1 for r in existing for v in r["by_role"].values() for x in v if x.get("zh"))
        print(f"translated total: {done}", flush=True)
        return

    rows = [json.loads(l) for l in PROCESSED.read_text(encoding="utf-8").splitlines() if l.strip()]
    rows = [r for r in rows if r.get("cast_roles")]
    rows.sort(key=lambda r: r.get("vote_count") or 0, reverse=True)
    rows = rows[:args.limit]
    print(f"candidates: {len(rows)}", flush=True)
    if args.dry_run:
        for r in rows[:8]:
            print(' -', r.get("title"), [x["character"] for x in r["cast_roles"][:3]])
        return

    out: list[dict] = []
    hit = 0

    def flush() -> None:
        OUT.write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in out) + "\n", encoding="utf-8")

    for i, row in enumerate(rows, 1):
        # 英文维基语录要用英文片名搜；processed 的 title 是中文，title_en 才是原名
        title = str(row.get("title_en") or row.get("original_title") or row.get("title") or "")
        try:
            page = find_page(title)
            if page:
                page_html = get(f"{REST}/{urllib.parse.quote(page, safe='')}")
                time.sleep(0.5)
                raw = lines_by_role(page_html, [x["character"] for x in row["cast_roles"]])
                if raw:
                    by_role: dict[str, list[dict]] = {}
                    all_en: list[str] = []
                    for char, lines in raw.items():
                        by_role[char] = [{"en": x} for x in lines]
                        all_en.extend(lines)
                    zh = translate(sorted(set(all_en))) if not args.no_translate else []
                    zmap = dict(zip(sorted(set(all_en)), zh))
                    for char, items in by_role.items():
                        for item in items:
                            item["zh"] = zmap.get(item["en"], "")
                    out.append({
                        "movie_id": row.get("movie_id"),
                        "title": row.get("title_zh") or title,
                        "page": page,
                        "source": "en.wikiquote",
                        "by_role": by_role,
                    })
                    hit += 1
        except Exception as exc:  # noqa: BLE001
            print(f"  [{i}] {title}: {type(exc).__name__}", flush=True)
        if i % 10 == 0:
            print(f"  [{i}/{len(rows)}] movies={hit}", flush=True)
            flush()

    flush()
    total = sum(len(v) for x in out for v in x["by_role"].values())
    print(f"done: {hit}/{len(rows)} movies, {total} role entries -> {OUT}", flush=True)


if __name__ == "__main__":
    main()
