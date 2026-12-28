// GET /api/stats?from=2026-12-22&to=2026-12-28 或 /api/stats?all=1
// 返回区间内（或全部）每部影片的真实点开 (open)、跳转原站 (click)、喜欢/点赞 (vote) 与综合互动分
// 日期统一采用北京时间 (UTC+8)，不缓存以便点赞/撤票后刷新立即可见。
function beijingDay(offsetDays = 0) {
  return new Date(Date.now() + (8 * 3600 + offsetDays * 86400) * 1000).toISOString().slice(0, 10)
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return Response.json({ ok: false, error: 'D1 binding DB not configured', items: [] }, { status: 503 })
  }
  const url = new URL(request.url)
  const all = url.searchParams.get('all') === '1'
  const from = (url.searchParams.get('from') || beijingDay(-6)).slice(0, 10)
  const to = (url.searchParams.get('to') || beijingDay(0)).slice(0, 10)

  const stmt = all
    ? env.DB.prepare(`
        SELECT
          film_id,
          SUM(CASE WHEN action = 'vote' THEN 1 ELSE 0 END) AS votes,
          SUM(CASE WHEN action = 'click' THEN 1 ELSE 0 END) AS clicks,
          SUM(CASE WHEN action = 'open' THEN 1 ELSE 0 END) AS opens
        FROM events
        GROUP BY film_id
      `)
    : env.DB.prepare(`
        SELECT
          film_id,
          SUM(CASE WHEN action = 'vote' THEN 1 ELSE 0 END) AS votes,
          SUM(CASE WHEN action = 'click' THEN 1 ELSE 0 END) AS clicks,
          SUM(CASE WHEN action = 'open' THEN 1 ELSE 0 END) AS opens
        FROM events
        WHERE day >= ? AND day <= ?
        GROUP BY film_id
      `).bind(from, to)

  const { results } = await stmt.all()

  const items = (results || []).map(r => {
    const votes = Number(r.votes || 0)
    const clicks = Number(r.clicks || 0)
    const opens = Number(r.opens || 0)
    return {
      film_id: r.film_id,
      votes,
      clicks,
      opens,
      user_score: votes * 3 + clicks * 2 + opens * 1,
    }
  }).sort((a, b) => b.user_score - a.user_score)

  return Response.json(
    { ok: true, from: all ? null : from, to: all ? null : to, items },
    { headers: { 'cache-control': 'no-store' } }
  )
}
