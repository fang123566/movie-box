"""
数据流水线 · 真实状态接口。

给 /dashboard/crawl 提供**可核查的真实数字**，取代原来的前端假动画：
  - ES 各索引的真实文档数（count API，不是 cat/indices 的段计数）
  - 电影库的真实来源分布、年代跨度、多源融合占比（ES 聚合）
  - 最近一次入库时间（collected_at 聚合）

所有数字来自运行中的 Elasticsearch，接口本身不写任何数据、不造假。
采集动作在宿主机执行 `python -m ingest.run_collect ...`，本接口只负责如实汇报结果。
"""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter

from backend.api.v1.errors import es_unavailable
from common.es_client import get_es
from common.settings import settings

router = APIRouter(tags=["数据流水线"])


def _index(kind: str) -> str:
    return getattr(settings, f"es_index_{kind}")


@router.get("/status", summary="真实数据流水线状态（ES 实数统计）")
async def pipeline_status() -> dict:
    """从 ES 实时统计电影/影评等索引的真实文档数与来源分布。"""
    es = get_es()
    try:
        counts = {}
        for kind in ("movies", "reviews", "news", "tmdb_videos", "douban_nowplaying"):
            # count API 直接返回精确总数，不能带 track_total_hits（search 才支持）
            res = await es.count(index=_index(kind), query={"match_all": {}})
            counts[kind] = res["count"]

        movie_agg = await es.search(
            index=_index("movies"),
            body={
                "size": 0,
                "track_total_hits": True,
                "aggs": {
                    "source_count": {"terms": {"field": "source_count", "size": 10}},
                    "multi_source": {"terms": {"field": "is_multi_source", "size": 2}},
                    "years": {"stats": {"field": "release_year"}},
                    "latest": {"max": {"field": "collected_at"}},
                },
            },
        )
        aggs = movie_agg["aggregations"]
    except Exception as exc:  # noqa: BLE001 - 统一走 ES 不可用异常
        raise es_unavailable(exc) from exc

    # 来源分布：把「融合了几个源」翻译成直观标签，数字全部来自 ES 聚合桶
    src_buckets = aggs["source_count"]["buckets"]
    by_source = [
        {"name": f"{b['key']} 个来源融合", "count": b["doc_count"]}
        for b in src_buckets
    ]
    multi = {b["key_as_string"]: b["doc_count"] for b in aggs["multi_source"]["buckets"]}
    years = aggs["years"]

    latest_ms = (aggs["latest"].get("value") or None)
    latest_iso = None
    if latest_ms:
        latest_iso = datetime.fromtimestamp(latest_ms / 1000, tz=timezone.utc).isoformat()

    return {
        "counts": counts,
        "movies": {
            "sources": by_source,
            "multi_source": multi.get("true", 0),
            "single_source": multi.get("false", 0),
            "year_min": int(years["min"]) if years.get("min") is not None else None,
            "year_max": int(years["max"]) if years.get("max") is not None else None,
            "latest_collected_at": latest_iso,
        },
        "stages": [
            {"key": "collect", "name": "多源采集", "detail": "TMDB / IMDb / Wikidata / Kaggle / 豆瓣公开页"},
            {"key": "transform", "name": "清洗融合", "detail": "按 imdb_id / tmdb_id / 片名+年份去重合并"},
            {"key": "index", "name": "ES 入库", "detail": "strict mapping + 别名原子切换"},
            {"key": "serve", "name": "检索与可视化", "detail": "全部走真实 API，无 mock"},
        ],
    }
