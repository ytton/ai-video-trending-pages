// 静态正式版的接口: 和服务器同一套逻辑(core.js), 数据来自 data.json,
// 个人记录存在访客浏览器 (td-site-v1, 无演示预置), 点赞/票数实时同步 Cloudflare Pages D1 (/api/stats & /api/event)。
import { createRoutes, HttpError } from './core.js'

const KEY = 'td-site-v1', ME = 'me'
const data = fetch('/data.json').then(r => { if (!r.ok) throw new Error('站点数据加载失败'); return r.json() })
const mine = Object.assign({ seen: [], liked: [], sketch: {}, notes: {} }, JSON.parse(localStorage.getItem(KEY) ?? '{}'))
function keep() {
  try { localStorage.setItem(KEY, JSON.stringify(mine)) } catch { throw new HttpError(507, '浏览器的存储空间满了，删掉几张截图再试') }
}
const now = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')

let votes = {}, notes = []
let remoteVotes = null
let remoteFetchPromise = null

async function syncRemoteStats() {
  if (typeof window === 'undefined' || !window.tdFetchStats) return
  if (remoteFetchPromise) return remoteFetchPromise
  remoteFetchPromise = window.tdFetchStats({ all: true }).then(res => {
    if (res && res.ok && Array.isArray(res.items)) {
      remoteVotes = {}
      for (const it of res.items) remoteVotes[it.film_id] = Number(it.votes || 0)
    }
  }).catch(() => {})
  return remoteFetchPromise
}

const newest = list => list.sort((a, b) => b.updated.localeCompare(a.updated)), own = () => Object.values(mine.notes)
const routes = createRoutes({
  isUpload: url => /^data:image\/(webp|jpeg|png);base64,/.test(url) || /^\/(media|stills)\/[\w/.-]+\.webp$/.test(url),
  content: {
    dates: async () => Object.keys((await data).days).sort(),
    day: async date => (await data).days[date] ?? null,
    report: async week => (await data).weeks[week] ?? null,
    pool: async date => ((await data).pools ?? {})[date] ?? null,
    pools: async () => (await data).pools ?? {},
  },
  store: {
    likes: id => {
      if (remoteVotes !== null) return remoteVotes[id] ?? 0
      return (votes[id] ?? 0) + (mine.liked.includes(id) ? 1 : 0)
    },
    liked: (_, id) => mine.liked.includes(id),
    like(_, id, on) {
      const was = mine.liked.includes(id)
      mine.liked = mine.liked.filter(x => x !== id)
      if (on) mine.liked.push(id)
      if (remoteVotes !== null && was !== on) {
        remoteVotes[id] = Math.max(0, (remoteVotes[id] ?? 0) + (on ? 1 : -1))
      }
      keep()
    },
    revealed: (_, id) => mine.seen.includes(id),
    reveal(_, id) { if (!mine.seen.includes(id)) { mine.seen.unshift(id); keep() } },
    seen: () => mine.seen,
    sketch: (_, id) => mine.sketch[id] ?? {},
    saveSketch(_, id, s) { mine.sketch[id] = s; keep() },
    note: id => [...notes, ...own()].find(n => n.id === id),
    noteOf: (_, id) => mine.notes[id],
    saveNote(_, film, n) { mine.notes[film] = { id: mine.notes[film]?.id ?? crypto.randomUUID(), visitor: ME, film, ...n, updated: now() }; keep() },
    notesOn: id => newest([...notes, ...own()].filter(n => n.film === id && n.published)),
    published: () => [...notes, ...own()].filter(n => n.published),
    notesBy: () => newest(own()),
  },
})

/** 截图缩小后直接放进笔记里, 省得占满浏览器的 5MB。 */
async function inline(blob) {
  const img = await createImageBitmap(blob), k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/webp', .7)
}

export async function call(url, init = {}) {
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  try {
    ({ votes, notes } = await data)
    await syncRemoteStats()
    if (url === '/upload') return reply(201, { url: await inline(init.body) })
    const { pathname, searchParams } = new URL('/api' + url, location.origin)
    for (const [method, re, fn] of routes) {
      const m = method === (init.method ?? 'GET') && re.exec(pathname)
      if (!m) continue
      const reqBody = init.body ? JSON.parse(init.body) : {}
      const out = await fn(ME, m.slice(1), reqBody, searchParams)
      // 点赞 / 取消点赞同步写入 D1，并用后端权威票数回写
      if (method === 'PUT' && /^\/api\/film\/[\w-]+\/like$/.test(pathname) && window.tdTrack && out?.id) {
        const res = await window.tdTrack(out.liked ? 'vote' : 'unvote', out.id, out.date)
        if (res && typeof res.votes === 'number') {
          if (remoteVotes === null) remoteVotes = {}
          remoteVotes[out.id] = res.votes
          out.likes = res.votes
        }
      }
      return reply(200, out)
    }
    throw new HttpError(404, '没有这个接口')
  } catch (e) { if (!e.status) console.error(e); return reply(e.status ?? 500, { error: e.status ? e.message : '出错了，刷新试试' }) }
}
