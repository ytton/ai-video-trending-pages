// POST /api/event — 轻量匿名记录用户打开影片 (open) / 跳转原站 (click) / 点赞 (vote) / 取消点赞 (unvote)
// 需要 Cloudflare Pages 绑定 D1 数据库，变量名：DB
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('')
}

function beijingToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

const VALID = new Set(['open', 'click', 'vote', 'unvote'])

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return Response.json({ ok: false, error: 'D1 binding DB not configured' }, { status: 503 })
  }
  let body
  try { body = await request.json() } catch { return Response.json({ ok: false, error: 'bad json' }, { status: 400 }) }

  const filmId = String(body.film_id || '').trim().slice(0, 80)
  const day = String(body.day || beijingToday()).trim().slice(0, 10)
  const action = String(body.action || '').trim()
  const visitor = String(body.visitor || 'anon').trim().slice(0, 64)
  if (!filmId || !VALID.has(action) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return Response.json({ ok: false, error: 'invalid payload' }, { status: 400 })
  }

  // 不存真实 IP，仅用 SHA-256 截断哈希按影片所属日期去重（同一人同一部片只算一票）
  const ip = request.headers.get('CF-Connecting-IP') || ''
  const salt = env.EVENT_SALT || 'trenddesk-default-salt'
  const visitorHash = await sha256Hex(`${salt}|${ip}|${visitor}|${day}`)

  if (action === 'unvote') {
    await env.DB.prepare(
      "DELETE FROM events WHERE film_id = ? AND day = ? AND action = 'vote' AND visitor_hash = ?"
    ).bind(filmId, day, visitorHash).run()
  } else {
    await env.DB.prepare(
      'INSERT OR IGNORE INTO events (film_id, day, action, visitor_hash, created_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(filmId, day, action, visitorHash, Math.floor(Date.now() / 1000)).run()
  }

  let votes = null
  if (action === 'vote' || action === 'unvote') {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM events WHERE film_id = ? AND action = 'vote'"
    ).bind(filmId).first()
    votes = Number(row?.n || 0)
  }

  return Response.json(
    { ok: true, film_id: filmId, day, action, ...(votes !== null && { votes }) },
    { headers: { 'cache-control': 'no-store' } }
  )
}
