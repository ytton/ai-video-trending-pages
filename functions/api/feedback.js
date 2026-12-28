// POST /api/feedback — 站内原生反馈 / 顺手推片（存入 Cloudflare D1）
// GET  /api/feedback — 仅当配置并携带 ADMIN_TOKEN 时可读，防止公开泄露他人联系方式
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('')
}

const VALID_KINDS = new Set(['suggest', 'bug', 'submit'])

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return Response.json({ ok: false, error: 'D1 binding DB not configured' }, { status: 503 })
  }
  let body
  try { body = await request.json() } catch { return Response.json({ ok: false, error: 'bad json' }, { status: 400 }) }

  const kind = VALID_KINDS.has(body.kind) ? body.kind : 'suggest'
  const content = String(body.content || '').trim().slice(0, 1000)
  const contact = String(body.contact || '').trim().slice(0, 120)
  const pageUrl = String(body.page_url || '').trim().slice(0, 240)
  if (content.length < 2) {
    return Response.json({ ok: false, error: '请输入至少 2 个字' }, { status: 400 })
  }

  const ip = request.headers.get('CF-Connecting-IP') || ''
  const salt = env.EVENT_SALT || 'trenddesk-default-salt'
  const visitorHash = await sha256Hex(`${salt}|${ip}|${body.visitor || 'anon'}`)
  const now = Math.floor(Date.now() / 1000)

  // 轻量防刷：同一访客 1 小时内最多 5 条
  const recent = await env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM feedback WHERE visitor_hash = ? AND created_at > ?'
  ).bind(visitorHash, now - 3600).first()
  if ((recent?.cnt || 0) >= 5) {
    return Response.json({ ok: false, error: '提交太频繁，请稍后再试' }, { status: 429 })
  }

  await env.DB.prepare(
    'INSERT INTO feedback (kind, content, contact, page_url, visitor_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(kind, content, contact, pageUrl, visitorHash, now).run()

  return Response.json({ ok: true })
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return Response.json({ ok: false, items: [] }, { status: 503 })
  const adminToken = env.ADMIN_TOKEN || ''
  const auth = request.headers.get('Authorization') || ''
  if (!adminToken || auth !== `Bearer ${adminToken}`) {
    return Response.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  }
  const { results } = await env.DB.prepare(
    'SELECT id, kind, content, contact, page_url, status, created_at FROM feedback ORDER BY created_at DESC LIMIT 100'
  ).all()
  return Response.json({ ok: true, items: results || [] })
}
