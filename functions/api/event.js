// POST /api/event — 轻量匿名记录用户打开故事 / 跳转原站 / 点赞喜欢
// 需要 Cloudflare Pages 绑定 D1 数据库，变量名：DB
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('')
}

const VALID = new Set(['open', 'click', 'vote'])

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return Response.json({ ok: false, error: 'D1 binding DB not configured' }, { status: 503 })
  }
  let body
  try { body = await request.json() } catch { return Response.json({ ok: false, error: 'bad json' }, { status: 400 }) }

  const filmId = String(body.film_id || '').trim().slice(0, 80)
  const day = String(body.day || new Date().toISOString().slice(0, 10)).trim().slice(0, 10)
  const action = String(body.action || '').trim()
  const visitor = String(body.visitor || 'anon').trim().slice(0, 64)
  if (!filmId || !VALID.has(action) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return Response.json({ ok: false, error: 'invalid payload' }, { status: 400 })
  }

  // 不存真实 IP，仅用 SHA-256 截断哈希做单日同人去重防连点
  const ip = request.headers.get('CF-Connecting-IP') || ''
  const salt = env.EVENT_SALT || 'trenddesk-default-salt'
  const visitorHash = await sha256Hex(`${salt}|${ip}|${visitor}|${day}`)

  await env.DB.prepare(
    'INSERT OR IGNORE INTO events (film_id, day, action, visitor_hash, created_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(filmId, day, action, visitorHash, Math.floor(Date.now() / 1000)).run()

  return Response.json({ ok: true })
}
