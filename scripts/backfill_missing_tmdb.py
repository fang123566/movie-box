"""补抓「在库但没有 TMDB 详情 raw」的电影，让它们也能有真实片中角色。

背景：
  库里 492 部电影中 76 部只有合并后的 processed 记录，没有 raw/tmdb/movie/<id>.json，
  所以 extract_cast_roles.py 抽不到 credits.cast[].character —— 详情页对话入口
  对这批片是空的（包括《V字仇杀队》《星球大战3》《致命魔术》这类明显有角色的片）。

做法：
  只补这 76 部，不重抓已有 raw；走宿主机代理（容器出网不稳），复用 .env 的
  TMDB_API_KEY / TMDB_BASE，保存成和原采集一致的 {_request, _response} 格式。

用法：
  .venv/Scripts/python.exe scripts/backfill_missing_tmdb.py
  .venv/Scripts/python.exe scripts/backfill_missing_tmdb.py --dry-run
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))  # 直接跑脚本时把项目根加入 import 路径

from common.settings import settings  # noqa: E402
RAW_DIR = ROOT / "data_lake" / "raw" / "tmdb" / "movie"
PROCESSED = ROOT / "data_lake" / "processed" / "movies.jsonl"
PROXY = "127.0.0.1:12001"  # 宿主机代理；容器里用不了，补抓只在宿主机跑
APPEND = "credits,keywords,external_ids,release_dates"


def missing_ids() -> list[str]:
    rows = [json.loads(line) for line in PROCESSED.read_text(encoding="utf-8").splitlines() if line.strip()]
    out: list[str] = []
    for row in rows:
        tid = row.get("tmdb_id")
        if not tid:
            continue
        tid = str(tid)
        if not (RAW_DIR / f"{tid}.json").exists():
            out.append(tid)
    return out


def fetch(tid: str) -> dict:
    params = {
        "api_key": settings.tmdb_api_key,
        "language": settings.tmdb_lang,
        "append_to_response": APPEND,
    }
    url = f"{settings.tmdb_base.rstrip('/')}/movie/{tid}?{urllib.parse.urlencode(params)}"
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({"https": f"http://{PROXY}", "http": f"http://{PROXY}"}),
    )
    opener.addheaders = [("User-Agent", "MovieBox/1.0 (educational)")]
    for attempt in range(3):
        try:
            with opener.open(url, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception:  # noqa: BLE001 —— 网络抖动，重试
            if attempt == 2:
                raise
            time.sleep(1.5 * (attempt + 1))
    return {}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    ids = missing_ids()
    print(f"missing raw: {len(ids)}")
    if args.dry_run or not ids:
        print(", ".join(ids[:15]))
        return

    ok = 0
    failed: list[str] = []
    for i, tid in enumerate(ids, 1):
        try:
            data = fetch(tid)
            if "credits" not in data:
                failed.append(tid)
                print(f"  [{i}/{len(ids)}] {tid}: no credits")
                continue
            # 不把 Key 写进 raw（raw 不入库，但仍按最小暴露原则处理）
            safe_params = {"language": settings.tmdb_lang, "append_to_response": APPEND}
            payload = {
                "_request": {"path": f"/movie/{tid}", "params": safe_params},
                "_response": data,
            }
            (RAW_DIR / f"{tid}.json").write_text(
                json.dumps(payload, ensure_ascii=False), encoding="utf-8",
            )
            ok += 1
            if i % 10 == 0:
                print(f"  [{i}/{len(ids)}] fetched={ok}")
        except Exception as exc:  # noqa: BLE001
            failed.append(tid)
            print(f"  [{i}/{len(ids)}] {tid}: {type(exc).__name__}")
        time.sleep(0.35)  # 礼貌限速，TMDB 约 4 req/s

    print(f"fetched: {ok}/{len(ids)}")
    if failed:
        print("failed ids:", ", ".join(failed[:20]))


if __name__ == "__main__":
    main()
