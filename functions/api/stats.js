// GET /api/stats?from=2026-12-22&to=2026-12-28
// 返回区间内每部影片的真实点击 (open)、跳转原站 (click)、喜欢/点赞 (vote) 与综合互动分
// 供前端回显票数 + 每周一 Agent 生成周报 Top 榜
export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return Response.json({ ok: false, error: 'D1 binding DB not configured', items: [] }, { status: 503 })
  }
  const url = new URL(request.url)
  const today = new Date().toISOString().slice(0, 10)
  const defFrom = new Date(Date.now() - 6 * 86400 * 1000).toISOString().slice(0, 10)
  const from = (url.searchParams.get('from') || defFrom).slice(0, 10)
  const to = (url.searchParams.get('to') || today).slice(0, 10)

  const { results } = await env.DB.prepare(`
    SELECT
      film_id,
      SUM(CASE WHEN action = 'vote' THEN 1 ELSE 0 END) AS votes,
      SUM(CASE WHEN action = 'click' THEN 1 ELSE 0 END) AS clicks,
      SUM(CASE WHEN action = 'open' THEN 1 ELSE 0 END) AS opens
    FROM events
    WHERE day >= ? AND day <= ?
    GROUP BY film_id
  `).bind(from, to).all()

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
    { ok: true, from, to, items },
    { headers: { 'cache-control': 'public, max-age=60' } }
  )
}
