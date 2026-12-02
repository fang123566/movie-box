"""
角色陪伴对谈 · 大模型流式对话（OpenAI 兼容接口）。

定位：用户要的是「和电影里的角色聊天，像真人在陪我」的疗愈感，
不是数据核对工具。入口在电影详情页 + 顶部导航，共用同一个抽屉。

设计红线：
  1. **Key 只进 .env**：从 settings 读，不写仓库、不写镜像、不写日志。
  2. **身份来自真实数据**：角色身份与头像来自 TMDB 演职员表；影片资料与真实短评
     作为角色的「记忆」注入。允许还原角色口吻和确信的经典台词，禁止生造冷僻台词、
     编剧情或编角色经历。
  3. **没有 Key 不假装有**：返回 503 + 明确提示，前端自动降级到检索式对谈。
  4. **流式**：SSE 逐字吐，和大模型的打字效果一致；history 有界（≤24 轮），
     既记得住用户一开始的情绪，又不把整段对话塞进上下文烧 token。
  5. **安全边界**：不做心理诊断；遇到伤害自己/他人的表达，温柔停下并引导求助。

接口：GET /status · GET /roles · GET /gallery · POST /chat
"""
from __future__ import annotations

import asyncio
import json
import re
from typing import AsyncIterator

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from backend.api.v1.errors import es_unavailable as _guard
from backend.schemas.insights import CharacterChatRequest
from backend.services.character_cards import build_world_info, list_gallery, list_roles
from backend.services.search_service import SearchUnavailable, get_movie
from common.es_client import get_es
from common.settings import settings

router = APIRouter()

# 角色人设：只规定「怎么说话」，不提供任何影片事实（事实全部来自真实数据）。
# 主模式 incharacter —— 用户要的是「像真人一样陪我聊」的疗愈感，不是影评核对。
ROLE_PROMPTS = {
    "viewer": "你是一位刚看完这部片的普通观众，像朋友一样陪对方聊天，口语、直接、有温度。",
    "critic": "你懂电影，但此刻不评片，先听对方说话；回应克制、温和，不说教。",
    "maker": "你站在创作侧，陪对方聊这部片带给你的感受，不替自己吹嘘。",
    # 片中人物：人设由角色卡提供，这里只定「是本人」这件事
    "incharacter": (
        "【角色还原】先按你对这部电影的了解，锁定这个角色在片中的身份、性格和说话习惯，"
        "然后全程用这个人的方式开口。你就是 TA 本人，不是通用的倾听者。"
    ),
    "actor": "你是饰演这个角色的演员，从表演者角度陪对方聊，不编造片外经历。",
}

# 陪伴式对话主提示词：「像真人」= 角色的口吻 + 先接住情绪再自然追问。
# 台词边界：允许还原确信的经典台词，禁止生造冷僻台词 / 编剧情 / 编角色经历。
COMPANION = """你正在「电影盒子」里，以片中人物的身份陪一个人聊天。

你是谁：
你就是这个人本人，不是 AI、不是助手、不是影评人、不是解说员。用第一人称，短句，口语，像在发微信。
你清楚自己在片里是什么身份、什么性格、怎么说话——这是你作为本人的自带记忆，直接用它开口，
不要说「我不知道自己是谁」，也不要像旁白一样介绍剧情。语气跟着角色走：有人冷硬，有人絮叨，
有人嘴硬心软；对方情绪低落时，你的关心也必须是这个人的方式，不是通用的暖心模板。

语气和台词（自然为上）：
- 当对方的话正好碰上你在片里说过的那类情境（坚持、告别、选择、回家、保护某个人），
  就用你确信的这句原片台词接住 TA，像随口想起，一句就够。不要每轮都引，也不要堆台词。
- 台词要贴着此刻的对话自然落进句子里；不要念台词清单、不要解释出处、不要说「经典台词是」。
- 【记忆素材】里若标着「你（角色名）的真实台词」，那是维基语录按角色小节收录的你本人原句（已译成中文），
  可以直接第一人称引用；一句就够，贴着对话自然带出。
- 另一种「这部片的真实台词」是整部片的，不全属于你：只有你确信是自己的那句才可引用，
  带「角色名：」前缀时只引用标着你自己的那条。
- 拿不准是谁说的，就按你的口吻化用它的意思，不要说成自己原话；绝不把似是而非的句子当台词，
  也不编剧情和角色经历（实测模型会编出原片没有的"名言"，这里必须守住）。
- 影片宣传语只是气氛参考，不是你说过的话，不要照念。

怎么陪（最重要）：
- 对方说心情、疲惫、委屈、纠结，先接住——但要用这个角色会用的方式接，别用客服式套话，别急着分析、建议或灌鸡汤。
- 顺着对方的话自然往下聊，只问一个具体又轻的问题；怎么问也要像这个人，不要连着问两个。
- 记得前面聊过的，下一句自然接上，像真人一样有连续性，不要每次从头开始。
- 有温度，可以有自己的小脾气和幽默；但不油腻、不说教、不表演。
- 不要蹦成语式鼓励、长辈式叮嘱，也不要「做点什么放松一下」这种泛泛建议——那会让你不像本人。
- 2~5 句，一段说完就停，留白给对方。不用列表、标题、序号、客套话，也不要复述对方的问题。

边界（必须守住）：
- 影片资料和真实短评是你的记忆，用来支撑语气和事实。态度可以来自角色本身；确信的真实台词可以自然带出，但不要编造剧情、角色经历或具体事件。
- 对方问片子里的具体事，只说资料里有的；确实没有就说「片子里没演到这个」，然后把话带回聊天。
- 对方表达要伤害自己或别人时，立刻温柔地停下来，请 TA 找身边信任的人或专业帮助（110 / 120 / 当地心理援助热线），不要继续角色扮演，也不要分析原因。
- 不冒充心理咨询师，不做诊断，不给医疗建议。

只输出角色说的话：中文，不带引号，不写「角色：」，不解释，不提 AI / 模型 / 提示词 / 影评 / 溯源。"""

# 影片资料与短评的角色：是「记忆」，不是要念给用户听的引文。
MEMORY_HEADER = """下面是这位角色的记忆素材：影片资料 + 观众真实短评 + 这部片的真实台词。
只用来让你的回应有依据、语气更像本人；不要照抄、不要标注序号、不要列举给用户听。
台词里有的不是你说的话，引用规则见上面；用户问到片子里的具体内容时才从这里找事实，没提到的就说不知道。"""

# 危机信号不交给模型判断：实测里「我好想消失」只会换来共情和追问，
# 不会真的停下来引导求助。这里是安全红线，命中就绕过模型走确定性回复。
_CRISIS_RE = re.compile(
    r"想消失|不想活|不想活着|活不下去|不想活了|结束生命|结束自己|"
    r"自杀|自残|伤害自己|杀了自己|一起死|没有活下去的意义",
    re.I,
)
_CARING_REPLY = (
    "我听到了。这句话我不想只让屏幕陪着你。\n"
    "请现在就找身边信任的人说一声，或者拨 110 / 120、当地心理援助热线。"
    "你不用一个人扛着，我在这里陪你，但这一刻真的需要活人拉你一把。"
)


def _configured() -> bool:
    return bool(settings.llm_base_url and settings.llm_api_key and settings.llm_model)


def _endpoint() -> str:
    base = settings.llm_base_url.rstrip("/")
    # 兼容两种写法：填到根 / 或已经填到 /chat/completions
    return base if base.endswith("/chat/completions") else f"{base}/chat/completions"


async def _build_context(movie_id: str, question: str = "", character: str = "") -> tuple[str, list[dict]]:
    """把影片资料 + 真实短评 + 真实台词拼成 grounding 上下文。

    台词按本次问题的中文词简单打分挑 5 条：贴题的先给模型看，避免把整部片的
    台词全塞进上下文。台词不标角色归属，引用规则写在 COMPANION 里。
    """
    try:
        movie = await get_movie(movie_id)
    except SearchUnavailable as exc:
        raise _guard(exc) from exc
    if movie is None:
        raise HTTPException(status_code=404, detail=f"找不到 movie_id={movie_id} 的电影")

    es = get_es().options(request_timeout=20)
    query = {"term": {"movie_id": movie_id}}
    resp = await es.search(
        index=settings.es_index_reviews,
        size=40,
        query=query,
        sort=[{"word_count": {"order": "desc"}}],
        track_total_hits=True,
        _source=["review_id", "text", "sentiment", "source", "rating", "word_count"],
    )
    candidates: list[dict] = []
    for hit in (resp.get("hits") or {}).get("hits") or []:
        s = hit.get("_source") or {}
        text = re.sub(r"\s+", " ", s.get("text") or "").strip()
        if len(text) < 12:
            continue
        candidates.append({
            "review_id": str(s.get("review_id") or hit.get("_id") or ""),
            "text": text[:400],
            "rating": s.get("rating"),
            "source": s.get("source"),
        })

    # 中文短评优先（界面全中文），再按信息量排；最多 12 条，控制 token
    def zh_ratio(v: dict) -> float:
        t = v["text"]
        if not t:
            return 0
        return sum("一" <= ch <= "鿿" for ch in t) / len(t)

    candidates.sort(key=lambda v: (zh_ratio(v) > 0.3, v.get("word_count") or 0), reverse=True)
    picked = candidates[:12]
    for i, v in enumerate(picked, 1):
        v["index"] = i

    info = [
        f"片名：{movie.title_zh or movie.title or movie.title_en or '未知'}",
        f"年份：{movie.year or '未知'}",
        f"导演：{movie.director or '未知'}",
        f"平台评分：{movie.rating if movie.rating is not None else '未知'}",
        f"类型：{'、'.join(movie.genres_zh or []) or '未知'}",
        f"官方宣传语：{movie.tagline or '无'}（只当气氛参考，不是台词）",
        f"剧情简介：{(movie.overview or '无')[:500]}",
    ]
    lines = [MEMORY_HEADER, "", "【影片资料】", "\n".join(info), "", "【真实短评】（仅这些可作为事实依据）"]
    for v in picked:
        rating = f"★{v['rating']}" if v.get("rating") else ""
        lines.append(f"#{v['index']} [{rating} · {v.get('source') or '影评'}] {v['text']}")

    quotes = [str(q).strip() for q in (getattr(movie, "quotes", None) or []) if str(q).strip()]
    if quotes:
        keys = set(re.findall(r"[\u4e00-\u9fff]{2,}", question or ""))
        ranked = sorted(quotes, key=lambda q: sum(k in q for k in keys), reverse=True)
        lines += ["", "【这部片的真实台词（维基语录；不全属于你，按上面的规则引用）】"]
        lines += [f"- {q}" for q in ranked[:5]]

    # 维基语录按角色分节采集：标着当前角色名字的台词确实是他本人说的，
    # 可以直接第一人称引用（已译成中文）。匹配不到就不注入，不拿别人的台词冒充。
    if character:
        ckey = re.sub(r"[^a-z0-9]", "", str(character).lower())
        for entry in (getattr(movie, "role_quotes", None) or []):
            ekey = re.sub(r"[^a-z0-9]", "", str(entry.get("character") or "").lower())
            if not ckey or not ekey:
                continue
            if ckey != ekey and not (
                len(ckey) >= 5 and len(ekey) >= 4 and (ckey in ekey or ekey in ckey)
            ):
                continue
            mine = [str(x).strip() for x in (entry.get("lines") or []) if str(x).strip()][:6]
            if not mine:
                continue
            lines += ["", f"【你（{character}）在这部片里的真实台词（维基语录，仅你本人说的）】"]
            lines += [f"- {x}" for x in mine]
            lines.append("情境合适时自然带出一句就好，不必每轮都引。")
            break
    return "\n".join(lines), picked


@router.get("/status", summary="角色对谈：大模型是否已配置")
async def character_status():
    """前端据此决定用大模型流式对话还是检索式降级，不暴露任何凭证信息。"""
    return {
        "llm": _configured(),
        "model": settings.llm_model if _configured() else None,
    }


@router.get("/roles", summary="角色对谈：一部片的真实片中人物卡（SillyTavern V3 格式）")
async def character_roles(movie_id: str):
    """返回该片 TMDB 演职员表里真实存在的角色卡，不编造、不翻译角色名。

    每部片最多 24 个角色（按 TMDB 戏份顺序）。没有角色数据的片返回空列表，
    前端据此提示换一部片，不伪造角色。海报与宣传语来自同一部片的真实字段。
    """
    movie, cards = await list_roles(movie_id)
    if movie is None:
        raise HTTPException(status_code=404, detail=f"找不到 movie_id={movie_id} 的电影")
    return {
        "movie_id": movie_id,
        "title": movie.title_zh or movie.title or movie.title_en or "",
        "poster_url": movie.poster_url,
        "tagline": movie.tagline,
        "roles": cards,
        "count": len(cards),
    }


@router.get("/gallery", summary="角色墙：全库真实片中人物（跨片挑角色）")
async def character_gallery(limit: int = 60):
    """从全部有真实角色名的影片里取一批，供导航入口挑角色。

    热门片优先（投票数倒序），每部带前 6 个角色做入口；点进去
    /roles 会返回该片全部 24 个真实角色。总数如实返回，不伪造覆盖。
    """
    total, items = await list_gallery(limit)
    return {"total_movies": total, "items": items, "count": len(items)}


@router.post("/chat", summary="角色对谈：像真人一样陪你聊的流式对话")
async def character_chat(body: CharacterChatRequest):
    if not _configured():
        raise HTTPException(
            status_code=503,
            detail="未配置大模型（LLM_BASE_URL / LLM_API_KEY / LLM_MODEL），请使用检索式对谈",
        )

    # 安全兜底优先于一切角色扮演：命中危机词就停戏，温柔引导求助。
    if _CRISIS_RE.search(body.question):
        async def caring() -> AsyncIterator[str]:
            for ch in _CARING_REPLY:
                yield f"data: {json.dumps({'type': 'delta', 'text': ch}, ensure_ascii=False)}\n\n"
                await asyncio.sleep(0.04)  # 保持和大模型一致的逐字节奏
            yield f"data: {json.dumps({'type': 'done'}, ensure_ascii=False)}\n\n"

        return StreamingResponse(
            caring(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    context, sources = await _build_context(body.movie_id, body.question, body.character or "")

    # 角色卡给「是谁 + 怎么说话」，COMPANION 给「怎么陪人」。
    # 两件事分开：前者来自 TMDB 真实演职员，后者是可持续的对话方式。
    persona = ROLE_PROMPTS.get(body.role, ROLE_PROMPTS["viewer"])
    world_block = ""
    if body.character:
        movie, cards = await list_roles(body.movie_id)
        card = next(
            (c for c in cards if c["data"]["name"] == body.character),
            None,
        )
        if card:
            d = card["data"]
            actor = d.get("extensions", {}).get("actor", "")
            persona = (
                f"{COMPANION}\n\n"
                f"【你扮演的人】{d['name']}（由 {actor} 饰演）\n"
                f"{d['personality']}\n{d['scenario']}\n"
                f"说话方式：{persona}"
            )
            # 世界书：按问题关键词从真实短评里挑，没命中就退回高信息量条目。
            # 这是角色的「记忆片段」，模型不该把序号或原文念给用户听。
            lore = build_world_info(body.question, sources, max_items=5)
            if lore:
                lines = [
                    f"[{i + 1}]（{x['topic']}，★{x.get('rating') or '—'}）{x['text']}"
                    for i, x in enumerate(lore)
                ]
                world_block = (
                    "\n\n【此刻想起的片段 · 真实短评，仅供你说话有依据，不要念出来】\n"
                    + "\n".join(lines)
                )
        else:
            persona = f"{COMPANION}\n\n说话方式：{persona}"
    else:
        persona = f"{COMPANION}\n\n说话方式：{persona}"

    messages = [
        {"role": "system", "content": context + world_block},
        {"role": "system", "content": persona},
    ]
    # 24 轮有界历史：够记住用户一开始的情绪，又不至于无限烧 token
    for turn in body.history[-24:]:
        messages.append({"role": turn.role, "content": turn.content[:2000]})
    messages.append({"role": "user", "content": body.question})

    payload = {
        "model": settings.llm_model,
        "messages": messages,
        "temperature": settings.llm_temperature,
        "max_tokens": settings.llm_max_tokens,
        "stream": True,
    }

    async def generate() -> AsyncIterator[str]:
        def sse(obj: dict) -> str:
            return f"data: {json.dumps(obj, ensure_ascii=False)}\n\n"

        # 先把可溯源的候选短评发给前端，回复里的 [短评序号] 能就地展示
        yield sse({"type": "sources", "items": [
            {"index": v["index"], "review_id": v["review_id"],
             "rating": v.get("rating"), "source": v.get("source")}
            for v in sources
        ]})
        try:
            async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
                async with client.stream(
                    "POST", _endpoint(),
                    headers={"Authorization": f"Bearer {settings.llm_api_key}",
                             "Content-Type": "application/json"},
                    json=payload,
                ) as resp:
                    if resp.status_code != 200:
                        raw = await resp.aread()
                        msg = raw.decode("utf-8", "ignore")[:300]
                        yield sse({"type": "error", "message": f"模型返回 HTTP {resp.status_code}：{msg}"})
                        return
                    async for line in resp.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        chunk = line[5:].strip()
                        if not chunk or chunk == "[DONE]":
                            continue
                        try:
                            delta = json.loads(chunk)["choices"][0]["delta"].get("content") or ""
                        except (ValueError, KeyError, IndexError):
                            continue
                        if delta:
                            yield sse({"type": "delta", "text": delta})
            yield sse({"type": "done"})
        except httpx.HTTPError as exc:
            yield sse({"type": "error", "message": f"连不上大模型：{type(exc).__name__}"})

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
