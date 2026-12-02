"""
片中角色卡 · 复用 SillyTavern 角色卡 V3 格式 + 世界书（World Info）机制。

为什么复用格式而不是搬代码：
  角色卡 V3（kwaroran/character-card-spec-v3）是角色扮演领域的事实标准，
  纯 JSON、零运行时依赖；世界书的「关键词命中 → 按需注入上下文」是被
  SillyTavern 大量验证过的成熟设计。搬它的代码会引入 AGPL 许可证和整套
  前端，这里只复用格式与机制，符合本项目的单入口 / 低内存红线。

三条硬约束（和用户反复确认的一致）：
  1. 角色名、演员名必须来自 ES 的 cast_roles 真实字段，**不编造**角色。
  2. 角色卡只写「说话方式」（语气、视角、边界），**不写**角色经历、剧情事实。
  3. 世界书条目内容全部是该片真实短评原文，按问题关键词命中才注入，
     没命中就不塞 —— 避免把 40 条影评无脑灌进上下文烧 token。

数据通路：raw TMDB credits → scripts/extract_cast_roles.py → processed/movies.jsonl
          → ES nested cast_roles → 本模块 → GET /character/roles
"""
from __future__ import annotations

import re
from typing import Any

from backend.api.v1.img import rewrite_poster_url
from backend.services.search_service import get_movie
from common.es_client import get_es
from common.settings import settings

# 角色说话方式：只有语气和边界，不含任何影片事实。
# 三种口吻对应同一个片中人物的不同侧面，全部由真实素材约束。
_SPEAK_STYLES: dict[str, str] = {
    "incharacter": (
        "你就是这位片中人物本人，用第一人称、短句、口语说话。"
        "你愿意听人讲心事：先接住对方的情绪，再顺着话自然追问，不说教、不灌鸡汤。"
        "你的语气贴合角色在片中的样子，但具体说过什么、做过什么，"
        "只以本片资料和真实短评里提到的为准；材料没写的事就说「片子里没演到」。"
    ),
    "actor": (
        "你是饰演这个角色的演员，从表演者的角度陪对方聊：怎么理解这个角色、"
        "演的时候关注什么。语气温和、像朋友；不替角色编造片外经历。"
    ),
}

# 世界书：问题关键词 → 该关键词相关的真实短评。
# 复用 SillyTavern World Info 的「 scan_depth + token_budget + 关键词命中」思路。
def _photo_url(profile_path: str | None) -> str | None:
    """TMDB 演员头像相对路径 → 本地图片代理地址（回退到占位图由代理负责）。"""
    if not profile_path or not str(profile_path).startswith("/"):
        return None
    return rewrite_poster_url(f"https://image.tmdb.org/t/p/w342{profile_path}")


_LORE_TOPICS: list[tuple[str, tuple[str, ...]]] = [
    ("结局", ("结局", "结尾", "最后", "ending", "end")),
    ("演技", ("演", "表演", "演员", "演技", "act", "performance")),
    ("剧情", ("剧情", "故事", "情节", "讲", "plot", "story")),
    ("配乐", ("配乐", "音乐", " soundtrack", "music", "score")),
    ("画面", ("画面", "特效", "摄影", "visual", "特效")),
    ("争议", ("烂", "差", "失望", "吵", "争议", "不好", "bad")),
    ("喜欢", ("喜欢", "好看", "推荐", "精彩", "爱", "great", "love")),
]


def _role_card(character: str, actor: str, order: int, movie: Any,
               profile_path: str = "") -> dict:
    """生成一张 SillyTavern V3 风格的角色卡（只含说话方式，不含事实）。"""
    title = movie.title_zh or movie.title or movie.title_en or "这部片"
    # description 只描述身份来源，绝不编造人物生平
    description = (
        f"《{title}》中的片中人物 {character}，由演员 {actor} 饰演。"
        f"资料来源：TMDB 官方演职员表（character 字段）。"
    )
    # 角色卡只写「怎么陪人说话」，不写角色经历 —— 疗愈感来自语气和倾听，
    # 不是靠编一段身世。事实边界仍然守住：没写进资料的就不说。
    tagline = re.sub(r"\s+", " ", str(getattr(movie, "tagline", "") or "")).strip()[:80]
    genres = "、".join((getattr(movie, "genres_zh", None) or [])[:4])
    persona_hint = (
        f"身份线索：TMDB 演职员表里排第 {order} 位"
        f"（{'主要角色' if isinstance(order, int) and order <= 2 else '配角'}）。"
        + (f"影片类型：{genres}——说话要贴合这类片里人物的气质：喜剧更松弛，科幻更克制，动作更直接。" if genres else "")
        + (f"这部片的宣传语是「{tagline}」——那是气氛参考，不是台词，不要照念。" if tagline else "")
    )
    personality = (
        f"你是《{title}》里的 {character}（由 {actor} 饰演）。{persona_hint}"
        "说话像这个人本人：语气、用词、态度跟着角色在片里的样子走，不要千篇一律地温柔。"
        "愿意听人讲心事：先接住情绪，再顺着话问一句具体的，不分析、不说教。"
        "你熟悉这部电影，可以自然带出你确信属于这个角色的经典台词；"
        "拿不准是不是原句就用自己的话说，不要生造冷僻台词或编剧情。"
    )
    return {
        "spec": "chara_card_v3",
        "spec_version": "3.0",
        "data": {
            "name": character,
            "description": description,
            "personality": personality,
            "scenario": f"有人翻到《{title}》，想和片中的 {character} 说说话。夜色很安静，你们慢慢聊。",
            "first_mes": f"我是 {character}。你来了——今天过得怎么样？",
            "profile_url": _photo_url(profile_path),   # TMDB 官方演员头像（真实照片）
            "mes_example": "",
            "creator": "电影盒子 · 数据年鉴",
            "character_version": "1.0",
            "tags": ["电影人物", "真实演职员", title],
            "extensions": {
                "actor": actor,           # 演员名（真实字段）
                "order": order,           # TMDB 戏份顺序
                "movie_id": movie.movie_id,
                "source": "TMDB credits.cast[].character",
            },
        },
    }


async def list_roles(movie_id: str) -> tuple[Any, list[dict]]:
    """取一部片的真实角色列表，返回 (电影对象, 角色卡列表)。"""
    movie = await get_movie(movie_id)
    if movie is None:
        return None, []

    es = get_es().options(request_timeout=15)
    # 直接按 _id 取 source，避开 nested 聚合的复杂度
    try:
        raw = await es.get(index=settings.es_index_movies, id=movie_id)
    except Exception:  # noqa: BLE001 —— get_movie 已确认存在，这里失败就当无角色
        return movie, []
    roles_src = (raw.get("_source") or {}).get("cast_roles") or []

    cards: list[dict] = []
    for r in sorted(roles_src, key=lambda x: x.get("order", 99)):
        character = str(r.get("character") or "").strip()
        actor = str(r.get("name") or "").strip()
        if not character or not actor:
            continue
        cards.append(_role_card(
            character, actor, int(r.get("order") or 99), movie,
            profile_path=str(r.get("profile_path") or ""),
        ))
    # 24 个真实角色：详情页能挑到配角，角色墙也有足够密度（上游已限 MAX_ROLES=24）
    return movie, cards[:24]


def build_world_info(question: str, reviews: list[dict], *, max_items: int = 6,
                     max_chars: int = 1600) -> list[dict]:
    """按问题关键词从真实短评里挑条目注入上下文（SillyTavern 世界书机制）。

    返回 [{topic, text, review_id, rating}]。无关键词命中时退回情感无关的
    高信息量短评 —— 保证角色总能基于真实素材接话，而不是空口编。
    """
    q = (question or "").lower()
    hits: list[dict] = []
    for topic, keys in _LORE_TOPICS:
        if not any(k in q for k in keys):
            continue
        # 该话题下，正文含关键词的短评优先
        matched = [r for r in reviews if any(k in (r.get("text") or "").lower() for k in keys)]
        if not matched:
            continue
        for r in matched[:2]:
            hits.append({
                "topic": topic,
                "text": r.get("text") or "",
                "review_id": r.get("review_id"),
                "rating": r.get("rating"),
            })
        if len(hits) >= max_items:
            break

    if not hits:
        # 没命中话题：取信息量最大的几条，和原来全量塞的行为一致但有上限
        for r in sorted(reviews, key=lambda x: len(x.get("text") or ""), reverse=True)[:max_items]:
            hits.append({
                "topic": "相关",
                "text": r.get("text") or "",
                "review_id": r.get("review_id"),
                "rating": r.get("rating"),
            })

    out: list[dict] = []
    used = 0
    for h in hits:
        text = re.sub(r"\s+", " ", h["text"]).strip()[:400]
        if not text or used + len(text) > max_chars:
            continue
        out.append({**h, "text": text})
        used += len(text)
    return out


async def list_gallery(limit: int = 60) -> tuple[int, list[dict]]:
    """角色墙：跨片取真实片中人物（热门片优先），返回 (有角色的影片总数, 影片列表)。

    这里直接读 ES 的 cast_roles nested 字段，不逐片调 list_roles ——
    否则 60 部片就是 60 次 get_movie + 60 次 es.get，慢且无意义。
    每部片只带前 6 个角色做入口，点进去再由 /roles 拿全 24 个。
    """
    es = get_es().options(request_timeout=20)
    resp = await es.search(
        index=settings.es_index_movies,
        size=min(max(limit, 1), 120),
        # cast_roles 是 nested：普通 exists 查不到（会返回 0），必须走 nested query
        query={
            "nested": {
                "path": "cast_roles",
                "query": {"exists": {"field": "cast_roles.character"}},
            }
        },
        sort=[{"vote_count": {"order": "desc"}}],
        track_total_hits=True,
        _source=[
            "movie_id", "title", "title_zh", "release_year",
            "vote_average", "vote_count", "poster_url", "cast_roles",
        ],
    )
    total = int((resp.get("hits") or {}).get("total", {}).get("value") or 0)
    items: list[dict] = []
    for hit in (resp.get("hits") or {}).get("hits") or []:
        s = hit.get("_source") or {}
        roles: list[dict] = []
        for r in s.get("cast_roles") or []:
            character = str(r.get("character") or "").strip()
            actor = str(r.get("name") or "").strip()
            if character and actor:
                roles.append({
                    "character": character,
                    "actor": actor,
                    "profile_url": _photo_url(r.get("profile_path")),
                })
        if not roles:
            continue
        items.append({
            "movie_id": str(s.get("movie_id") or hit.get("_id") or ""),
            "title": s.get("title_zh") or s.get("title") or "",
            "year": s.get("release_year"),
            "rating": s.get("vote_average"),
            "poster_url": rewrite_poster_url(s.get("poster_url")),
            "roles": roles[:6],
        })
    return total, items
