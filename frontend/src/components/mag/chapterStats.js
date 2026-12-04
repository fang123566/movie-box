/* ============================================================
   篇章 KPI 数字（全部从接口数据现算，不硬编码）
   ------------------------------------------------------------
   每个篇章左页顶部一排 3 个大数字，作为该章的"编辑摘要"。
   ============================================================ */
const yi = (usd) => (usd ? `$${(usd / 1e8).toFixed(1)}亿` : '—')

export function chapterStats(chapterOrKey, data) {
  const key = typeof chapterOrKey === 'string' ? chapterOrKey : chapterOrKey?.key
  if (String(key || '').startsWith('era')) {
    const era = data.eras?.[key]
    const top = era?.genres?.[0]
    const rated = (era?.movies || []).filter((m) => Number(m.rating) > 0)
    const avg = rated.length ? rated.reduce((s, m) => s + Number(m.rating), 0) / rated.length : null
    return [
      { v: String(era?.total ?? '—'), k: '收录影片' },
      { v: avg ? avg.toFixed(2) : '—', k: '真实均分' },
      { v: top ? top.genre : '—', k: `最多类型 ${top ? top.count : ''}` },
    ]
  }
  switch (key) {
    case 'box': {
      const years = data.boxOffice?.years || []
      const top = years.reduce((a, b) => (b.revenue > (a?.revenue ?? -1) ? b : a), null)
      return [
        { v: yi(data.boxOffice?.total_revenue), k: '票房合计' },
        { v: String(data.boxOffice?.total_movies ?? '—'), k: '有票房影片' },
        { v: top ? String(top.year) : '—', k: '峰值年份' },
      ]
    }
    case 'rank': {
      const list = (data.sentiment?.by_genre || []).filter((g) => g.avg_rating != null)
      const top = [...list].sort((a, b) => b.avg_rating - a.avg_rating)[0]
      const total = list.reduce((s, g) => s + g.movies, 0)
      return [
        { v: top ? top.genre : '—', k: `口碑最高 ${top ? top.avg_rating.toFixed(2) : ''}` },
        { v: String(list.length), k: '覆盖类型' },
        { v: total.toLocaleString(), k: '类型影片次' },
      ]
    }
    case 'flow': {
      const bs = data.trends?.buckets || []
      const top = bs.reduce((a, b) => (b.movies > (a?.movies ?? -1) ? b : a), null)
      const rated = bs.filter((b) => b.avg_rating != null)
      const avg = rated.length ? rated.reduce((s, b) => s + b.avg_rating, 0) / rated.length : null
      return [
        { v: top ? `${top.decade}s` : '—', k: `产量峰值 ${top?.movies ?? ''} 部` },
        { v: String(data.trends?.with_year ?? '—'), k: '有年份影片' },
        { v: avg ? avg.toFixed(2) : '—', k: '年代均分均值' },
      ]
    }
    case 'diverge': {
      const d = data.douban?.rating_divergence || []
      const pos = d.reduce((a, b) => (b.gap > (a?.gap ?? -1e9) ? b : a), null)
      const neg = d.reduce((a, b) => (b.gap < (a?.gap ?? 1e9) ? b : a), null)
      return [
        { v: String(d.length), k: '双平台影片' },
        { v: pos ? pos.title : '—', k: `国内更爱 +${pos?.gap.toFixed(1) ?? ''}` },
        { v: neg ? neg.title : '—', k: `国外更爱 ${neg?.gap.toFixed(1) ?? ''}` },
      ]
    }
    case 'director': {
      const groups = groupDirectors(data.movies)
      const best = groups.filter((g) => g.count >= 2).sort((a, b) => b.avg - a.avg)[0]
      return [
        { v: String(groups.length), k: '有评分导演' },
        { v: best ? best.name : '—', k: `高分多产 ${best ? best.avg.toFixed(1) : ''}` },
        { v: String(groups.reduce((s, g) => s + g.count, 0)), k: '影片归属次数' },
      ]
    }
    case 'regions': {
      const items = data.regions?.items || []
      const king = items.reduce((a, b) => (b.movies > (a?.movies ?? -1) ? b : a), null)
      const sig = items.filter((r) => r.movies >= 8)
      const star = (sig.length ? sig : items).reduce((a, b) => ((b.avg_rating ?? -1) > (a?.avg_rating ?? -1) ? b : a), null)
      return [
        { v: String(items.length), k: '主出品国/地区' },
        { v: king?.country || '—', k: `产量王 ${king?.movies ?? ''} 部` },
        { v: star?.country || '—', k: `口碑王 ${star?.avg_rating?.toFixed(2) ?? ''}` },
      ]
    }
    case 'roi': {
      const boxes = data.correlations?.roi_by_genre || []
      const med = [...boxes].sort((a, b) => b.median - a.median)[0]
      return [
        { v: String(data.correlations?.regression?.n ?? '—'), k: '预算票房配对' },
        { v: data.correlations?.regression ? data.correlations.regression.r2.toFixed(2) : '—', k: '拟合优度 R²' },
        { v: med ? med.genre : '—', k: `ROI 中位 ${med ? med.median.toFixed(2) : ''}×` },
      ]
    }
    case 'voices': {
      const buckets = data.sentiment?.buckets || []
      const neg = buckets.find((b) => b.key === 'negative')?.count || 0
      return [
        { v: (data.sentiment?.total || 0).toLocaleString(), k: '影评语料' },
        { v: data.sentiment?.positive_ratio ? `${Math.round(data.sentiment.positive_ratio * 100)}%` : '—', k: '好评占比' },
        { v: neg.toLocaleString(), k: '差评条数' },
      ]
    }
    default:
      return []
  }
}

/* 导演聚合：data.movies 前 100 部热门片的导演字段现算（与旧 DirectorBoard 同口径） */
export function groupDirectors(movies) {
  const m = new Map()
  for (const mv of movies || []) {
    const name = (mv.director || '').trim()
    const rating = Number(mv.rating)
    if (!name || !rating) continue
    if (!m.has(name)) m.set(name, { name, sum: 0, count: 0, posters: [] })
    const g = m.get(name)
    g.sum += rating
    g.count += 1
    if (mv.poster_url && g.posters.length < 1) g.posters.push(mv.poster_url)
  }
  return [...m.values()]
    .map((g) => ({ ...g, avg: g.sum / g.count }))
    .sort((a, b) => b.avg - a.avg || b.count - a.count)
}

/* ============================================================
   篇章海报条：每个篇章左页底部的真实海报胶片（4~5 张）
   全部来自接口数据（gallery / movies / polarizing），不硬编码。
   ============================================================ */
export function chapterPosters(chapterOrKey, data) {
  const key = typeof chapterOrKey === 'string' ? chapterOrKey : chapterOrKey?.key
  const movies = data.movies || []
  const byId = new Map(movies.map((m) => [String(m.movie_id), m]))
  const fromMovies = (list) =>
    list
      .filter((m) => m.poster_url)
      .slice(0, 5)
      .map((m) => ({ key: m.movie_id, poster: m.poster_url, caption: m.title || m.title_en || '' }))

  if (String(key || '').startsWith('era')) {
    const era = data.eras?.[key]
    return fromMovies(
      [...(era?.movies || [])]
        .filter((m) => Number(m.rating) > 0)
        .sort((a, b) => b.rating - a.rating || (b.votes || 0) - (a.votes || 0)),
    )
  }

  switch (key) {
    case 'box':
      return (data.boxOffice?.gallery || [])
        .filter((g) => g.poster_url)
        .slice(0, 5)
        .map((g) => ({ key: g.movie_id, poster: g.poster_url, caption: g.title || g.title_en || '' }))
    case 'rank':
      return fromMovies([...movies].filter((m) => Number(m.rating) > 0).sort((a, b) => b.rating - a.rating))
    case 'flow':
      return fromMovies(
        [...movies].filter((m) => m.year && m.year <= 1980 && Number(m.rating) > 0).sort((a, b) => b.rating - a.rating),
      )
    case 'diverge':
      return (data.douban?.rating_divergence || [])
        .slice()
        .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
        .map((d) => byId.get(String(d.movie_id)))
        .filter((m) => m && m.poster_url)
        .slice(0, 5)
        .map((m) => ({ key: m.movie_id, poster: m.poster_url, caption: m.title || '' }))
    case 'director':
      return fromMovies([...movies].sort((a, b) => (b.popularity || 0) - (a.popularity || 0)))
    case 'regions': {
      const top = data.regions?.items?.[0]?.country
      if (!top) return []
      return fromMovies(
        movies.filter((m) => (m.countries || []).includes(top) && Number(m.rating) > 0)
          .sort((a, b) => b.rating - a.rating),
      )
    }
    case 'roi':
      return (data.boxOffice?.gallery || [])
        .filter((g) => g.poster_url && g.roi != null)
        .sort((a, b) => b.roi - a.roi)
        .slice(0, 5)
        .map((g) => ({ key: g.movie_id, poster: g.poster_url, caption: `${g.title} · ROI ${g.roi.toFixed(1)}×` }))
    case 'voices':
      return (data.polarizing?.items || [])
        .filter((p) => p.poster_url)
        .slice(0, 5)
        .map((p) => ({ key: p.movie_id, poster: p.poster_url, caption: p.title }))
    default:
      return []
  }
}
