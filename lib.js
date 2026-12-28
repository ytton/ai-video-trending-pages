import { call } from './api.js'
class Safe { constructor(s) { this.s = s } toString() { return this.s } }
const esc = v => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(esc).join('') : v === null || v === undefined || v === false ? ''
  : String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
/** 模板标签: 插入的值一律转义, 只有嵌套的 html`` 原样保留。 */
export const html = (s, ...v) => new Safe(s.reduce((out, part, i) => out + esc(v[i - 1]) + part))
export const put = (el, content) => { el.innerHTML = String(content); return el }

export const SITE_NAME = 'AI爆款早知道'
const MODE_KEY = 'td.mode'

/** 观看模式: 'watch'(直接看，默认) 或 'shoot'(先拍后看)。URL 参数 ?mode= 优先并同步记住到 localStorage。 */
export function getMode() {
  try {
    const q = new URLSearchParams(location.search).get('mode')
    if (q === 'watch' || q === 'shoot') {
      try { localStorage.setItem(MODE_KEY, q) } catch {}
      return q
    }
    const saved = localStorage.getItem(MODE_KEY)
    if (saved === 'watch' || saved === 'shoot') return saved
  } catch {}
  return 'watch'
}

export function setMode(mode) {
  const m = mode === 'shoot' ? 'shoot' : 'watch'
  try { localStorage.setItem(MODE_KEY, m) } catch {}
  try {
    const u = new URL(location.href)
    u.searchParams.set('mode', m)
    history.replaceState(null, '', u.pathname + u.search + u.hash)
  } catch {}
  return m
}

export function filmHref(id, mode = getMode(), extra = {}) {
  const q = new URLSearchParams()
  q.set('mode', mode)
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  return `/film/${id}?${q}`
}

export async function api(method, url, body) {
  const image = body instanceof Blob
  let r
  try {
    r = await call(url, { method, ...(body !== undefined && { headers: { 'content-type': image ? body.type : 'application/json' }, body: image ? body : JSON.stringify(body) }) })
  } catch { throw new Error('连不上服务器，请检查网络后重试') }
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(data.error ?? '服务器出错了'), { status: r.status })
  return data
}

export function toast(message, action) {
  const el = document.getElementById('toast')
  clearTimeout(toast.timer)
  put(el, html`<span>${message}</span>${action && html`<button type="button">${action.label}</button>`}`)
  if (action) el.querySelector('button').onclick = () => { el.classList.remove('on'); action.run() }
  el.classList.add('on')
  toast.timer = setTimeout(() => el.classList.remove('on'), action ? 7000 : 4500)
}

export const clock = s => {
  const n = Math.max(0, s ?? 0), m = Math.floor(n / 60), rest = n - m * 60
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`
}
export const length = s => s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分${s % 60 ? ` ${s % 60} 秒` : '钟'}`
/** 接受 72.5、1:12.5、1:02:03 */
export const parseClock = v => {
  const p = v.trim().replace(/：/g, ':').split(':')
  if (!p.length || p.length > 3 || p.some(x => !/^\d+(\.\d+)?$/.test(x))) return null
  return p.reduce((a, x) => a * 60 + Number(x), 0)
}
export const count = n => n >= 1e4 ? `${+(n / 1e4).toFixed(n >= 1e6 ? 0 : 1)} 万` : String(n)
export const dateText = d => { const [, m, day] = d.split('-').map(Number); return `${m} 月 ${day} 日` }
export const weekday = d => '周' + '日一二三四五六'[new Date(d + 'T00:00:00').getDay()]
export const debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => { t = 0; fn(...a) }, ms) }; f.flush = () => { if (t) { clearTimeout(t); t = 0; fn() } }; return f }
export const SLOTS = { '30s': '30 秒左右', '1-3min': '1 到 3 分钟', '4min+': '4 分钟以上' }
/** 蜡笔圈: 冲印店在样片上圈选中的画面, 这里代表点赞。 */
export const ring = html`<svg class="ring" viewBox="0 0 120 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M22 13C48 1 101 4 113 25c10 21-28 32-60 31C22 55 1 43 6 26 11 11 44 5 82 9"/></svg>`
