// 接口逻辑: 服务器(server.mjs)和静态版(demo/api.js)共用。数据从哪来、存到哪由 content 和 store 决定。
export const SKETCH_KEYS = ['opening', 'style', 'camera', 'sound', 'diff']
const MAX_SHOTS = 400

export class HttpError extends Error { constructor(status, message) { super(message); this.status = status } }
const text = (v, max) => typeof v === 'string' ? v.slice(0, max) : ''

/** ISO 周: 周四所在的年份决定周的归属年。 */
export function weekOf(date) {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  const week = Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

// ---- 影视库检索: 中文按二字切词, 英文按单词, 用逆文档频率加权。以后换成向量检索只需替换 rank()。 ----
const STOP = new Set(['一个', '一群', '一部', '的人', '这个', '那个', '他们', '她们', '我们', '然后', '在一', '有一', '了一'])
export function terms(q) {
  const out = new Set()
  for (const [run] of q.toLowerCase().matchAll(/[\u4e00-\u9fff]+|[a-z0-9]+/g)) {
    if (/[a-z0-9]/.test(run) || run.length === 1) out.add(run)
    else for (let i = 0; i < run.length - 1; i++) { const g = run.slice(i, i + 2); if (!STOP.has(g) && !/[的了着是在和与]/.test(g)) out.add(g) }
  }
  // "空着鞍的马" 这类词全被虚词隔开, 退回按单字查
  if (!out.size) for (const c of q.match(/[\u4e00-\u9fff]/g) ?? []) if (!/[的了着是在和与一这那有]/.test(c)) out.add(c)
  return [...out]
}
/** docs: [{ text, ... }], 返回带 score 的命中项, 去掉远低于最佳结果的噪声。 */
export function rank(docs, q) {
  const ts = terms(q), lower = docs.map(d => d.text.toLowerCase())
  const idf = ts.map(t => Math.log(1 + docs.length / (1 + lower.filter(x => x.includes(t)).length)))
  const scored = docs.map((d, i) => ({ ...d, score: ts.reduce((s, t, k) => s + (lower[i].includes(t) ? idf[k] : 0), 0) }))
  const best = Math.max(0, ...scored.map(d => d.score))
  return scored.filter(d => d.score > 0 && d.score >= best * .35).sort((a, b) => b.score - a.score)
}

/** 兼容旧链接前缀: yt-<id> 与 yo-<id> 互认。 */
function idAliases(id) {
  const out = [id]
  if (id.startsWith('yt-')) out.push('yo-' + id.slice(3))
  else if (id.startsWith('yo-')) out.push('yt-' + id.slice(3))
  return out
}

/**
 * content: { dates(), day(date), report(week) }, 找不到返回 null
 * store: { likes(film), liked(v,film), like(v,film,on), revealed(v,film), reveal(v,film), seen(v), sketch(v,film), saveSketch(v,film,s),
 *   note(id), noteOf(v,film), saveNote(v,film,{title,author,published,shots}), notesOn(film), published(), notesBy(v) }
 *   笔记统一是 { id, visitor, film, title, author, published, shots: [...], updated }
 * isUpload: 截图地址是否由本站产生
 */
export function createRoutes({ content, store, isUpload }) {
  const { dates } = content
  const poolOf = async date => (typeof content.pool === 'function' ? await content.pool(date) : null)
  const allPools = async () => (typeof content.pools === 'function' ? await content.pools() : {})
  const day = async date => {
    const d = /^\d{4}-\d\d-\d\d$/.test(date) && await content.day(date)
    if (!d) throw new HttpError(404, '这一天没有报告')
    return { ...d, date, films: d.films.map(f => ({ ...f, date })) }
  }
  const everyFilm = async () => (await Promise.all((await dates()).map(day))).flatMap(d => d.films)
  const film = async id => {
    const all = await everyFilm()
    const aliases = idAliases(id)
    const f = all.find(x => aliases.includes(x.id))
    if (!f) throw new HttpError(404, '没有这个视频')
    return f
  }
  const isWatch = query => query?.get?.('mode') === 'watch'

  /**
   * 两种看法统一视图：
   * - 先拍后看（默认接口行为 / mode=shoot）：未揭晓时只给故事，标题、链接、画风、数据都不下发，看网络请求也剧透不了。
   * - 直接看（mode=watch）：直接下发完整信息（含封面、片名、播放量、为什么火、逐镜时间点等）。
   */
  function view(f, v, full = false, watch = false) {
    const seen = store.revealed(v, f.id)
    const open = watch || seen
    const base = { id: f.id, date: f.date, slot: f.slot, platform: f.platform, duration: f.duration, logline: f.logline, revealed: open, seen }
    if (full) base.story = f.story
    if (!open) return base
    return {
      ...base,
      title: f.title,
      short_title: f.short_title ?? '',
      viral_angle: f.viral_angle ?? '',
      author: f.author,
      thumb: f.thumb,
      likes: store.likes(f.id),
      liked: store.liked(v, f.id),
      ...(watch && { stats: f.stats, why: f.why, genre: f.genre, source: f.source, url: f.url }),
      ...(full && {
        source: f.source,
        url: f.url,
        stats: f.stats,
        actual: f.actual,
        why: f.why,
        genre: f.genre,
        draft: !!f.draft,
        demo: !!f.demo,
        glow: f.glow ?? null,
        moments: f.moments ?? [],
      }),
    }
  }
  function cleanShots(list) {
    if (!Array.isArray(list) || list.length > MAX_SHOTS) throw new HttpError(400, `镜头数量要在 ${MAX_SHOTS} 以内`)
    return list.map(s => ({
      id: text(s?.id, 40) || crypto.randomUUID(),
      t: Number.isFinite(s?.t) ? Math.min(Math.max(s.t, 0), 86400) : 0,
      image: isUpload(s?.image) ? s.image : null,
      size: text(s?.size, 10), move: text(s?.move, 10),
      tags: (Array.isArray(s?.tags) ? s.tags : []).slice(0, 8).map(t => text(t, 12)),
      text: text(s?.text, 4000),
    })).sort((a, b) => a.t - b.t)
  }
  const noteView = ({ visitor, ...n }, v) => ({ ...n, mine: visitor === v })
  const noteBrief = ({ visitor, shots, ...n }) => ({ ...n, count: shots.length, frames: shots.filter(x => x.image).slice(0, 4).map(x => x.image) })

  return [
    ['GET', /^\/api\/days$/, async () => (await dates()).reverse()],
    ['GET', /^\/api\/day\/([\d-]+)$/, async (v, [date], _, query) => {
      const watch = isWatch(query)
      const d = await day(date), list = await dates(), i = list.indexOf(date)
      return {
        date,
        broadcast: d.broadcast ?? null,
        missing_slots: d.missing_slots ?? null,
        note: d.note ?? null,
        prev: list[i - 1] ?? null,
        next: list[i + 1] ?? null,
        week: weekOf(date),
        poolCount: (await poolOf(date))?.items?.length ?? 0,
        films: d.films.map(f => view(f, v, false, watch)),
      }
    }],
    ['GET', /^\/api\/film\/([\w-]+)$/, async (v, [id], _, query) => {
      const watch = isWatch(query)
      const f = await film(id)
      // 直接看模式打开影片页即算看过，这样点赞不会被 403 挡住
      if (watch) store.reveal(v, f.id)
      const open = watch || store.revealed(v, f.id)
      return {
        ...view(f, v, true, watch),
        sketch: store.sketch(v, f.id),
        notebooks: open ? store.notesOn(f.id).map(noteBrief) : [],
      }
    }],
    ['PUT', /^\/api\/film\/([\w-]+)\/sketch$/, async (v, [id], body) => {
      const f = await film(id)
      const s = Object.fromEntries(SKETCH_KEYS.map(k => [k, text(body[k], 1000)]).filter(([, t]) => t))
      store.saveSketch(v, f.id, s)
      return s
    }],
    ['POST', /^\/api\/film\/([\w-]+)\/reveal$/, async (v, [id]) => {
      const f = await film(id)
      store.reveal(v, f.id)
      return view(f, v, true)
    }],
    ['PUT', /^\/api\/film\/([\w-]+)\/like$/, async (v, [id], body) => {
      const f = await film(id)
      if (!store.revealed(v, f.id)) throw new HttpError(403, '看过成片才能点赞')
      store.like(v, f.id, !!body.on)
      return { likes: store.likes(f.id), liked: !!body.on, id: f.id, date: f.date }
    }],
    ['GET', /^\/api\/film\/([\w-]+)\/notebook$/, async (v, [id]) => { const f = await film(id); const n = store.noteOf(v, f.id); return n ? noteView(n, v) : null }],
    ['PUT', /^\/api\/film\/([\w-]+)\/notebook$/, async (v, [id], body) => {
      const f = await film(id)
      const shots = cleanShots(body.shots), published = !!body.published
      if (published && !shots.length) throw new HttpError(400, '至少记一个镜头才能公开')
      store.saveNote(v, f.id, { title: text(body.title, 80), author: text(body.author, 24), published, shots })
      return noteView(store.noteOf(v, f.id), v)
    }],
    ['GET', /^\/api\/notebook\/([\w-]+)$/, async (v, [id]) => {
      const n = store.note(id)
      if (!n || (!n.published && n.visitor !== v)) throw new HttpError(404, '这份笔记不存在或没有公开')
      const f = await film(n.film)
      return { ...noteView(n, v), video: { id: f.id, title: f.title, author: f.author, url: f.url, source: f.source, duration: f.duration, thumb: f.thumb, date: f.date } }
    }],
    ['GET', /^\/api\/weeks$/, async () => [...new Set((await dates()).map(weekOf))].reverse()],
    ['GET', /^\/api\/week\/(\d{4}-W\d\d)$/, async (v, [id], _, query) => {
      const watch = isWatch(query)
      const days = (await dates()).filter(d => weekOf(d) === id)
      if (!days.length) throw new HttpError(404, '这一周没有报告')
      const films = (await everyFilm()).filter(f => days.includes(f.date))
      const ranked = films.map(f => ({ ...view(f, v, false, watch), likes: store.likes(f.id), heat: f.stats?.heat ?? 0 })).sort((a, b) => b.likes - a.likes || b.heat - a.heat)
      return { id, days, report: await content.report(id), films: ranked, hottest: [...ranked].sort((a, b) => b.heat - a.heat)[0].id }
    }],
    ['GET', /^\/api\/library$/, async (v, _, __, query) => {
      const watch = isWatch(query)
      const p = k => (query.get(k) ?? '').trim().slice(0, 100), q = p('q')
      const films = await everyFilm(), byId = new Map(films.map(f => [f.id, f]))
      const genres = f => (f.genre ?? '').split(/[，,]/).map(s => s.trim()).filter(Boolean)
      const moments = films.flatMap(f => (f.moments ?? []).map(m => ({ ...m, film: f.id, by: '站方' })))
      for (const n of store.published()) if (byId.has(n.film))
        for (const s of n.shots) if (s.text || s.size || s.move) moments.push({ t: s.t, image: s.image, size: s.size, move: s.move, tags: s.tags, text: s.text, film: n.film, note: n.id, by: n.author || '匿名' })
      const facet = (list, pick) => { const c = {}; for (const x of list) for (const k of [pick(x)].flat()) if (k) c[k] = (c[k] ?? 0) + 1; return c }
      const facets = { platform: facet(films, f => f.platform), slot: facet(films, f => f.slot), genre: facet(films, genres),
        size: facet(moments, m => m.size), move: facet(moments, m => m.move), tag: facet(moments, m => m.tags ?? []) }
      const okFilm = f => (!p('platform') || f.platform === p('platform')) && (!p('slot') || f.slot === p('slot')) && (!p('genre') || genres(f).includes(p('genre')))
      const byShot = p('size') || p('move') || p('tag')
      let ms = moments.filter(m => okFilm(byId.get(m.film)) && (!p('size') || m.size === p('size')) && (!p('move') || m.move === p('move')) && (!p('tag') || (m.tags ?? []).includes(p('tag'))))
      if (q) ms = rank(ms.map(m => ({ m, text: `${m.text ?? ''} ${m.keys ?? ''}` })), q).map(d => d.m)
      // 直接看模式不隐藏没看过的片；先拍后看模式下，没看过的片子片名、画面描述都不下发
      const open = new Set(films.filter(f => watch || store.revealed(v, f.id)).map(f => f.id))
      const hidden = facet(ms.filter(m => !open.has(m.film)), m => m.film)
      const hit = new Set(ms.map(m => m.film))
      let fs = films.filter(okFilm)
      if (q) { const found = new Set(rank(fs.map(f => ({ id: f.id, text: [f.logline, ...f.story, f.genre, ...(open.has(f.id) ? [f.title, f.short_title ?? '', f.author, ...Object.values(f.actual ?? {})] : [])].join(' ') })), q).map(d => d.id)); fs = fs.filter(f => found.has(f.id) || hit.has(f.id)) }
      if (byShot) fs = fs.filter(f => hit.has(f.id))
      return {
        facets,
        total: { films: films.length, moments: moments.length },
        films: fs.reverse().slice(0, 60).map(f => ({ ...view(f, v, false, watch), hidden: q || byShot ? hidden[f.id] ?? 0 : 0 })),
        moments: q || byShot ? ms.filter(m => open.has(m.film)).slice(0, 60).map(({ keys, ...m }) => { const f = byId.get(m.film); return { ...m, video: { id: f.id, title: f.title, author: f.author, source: f.source, url: f.url, thumb: f.thumb, date: f.date } } }) : [],
      }
    }],
    ['GET', /^\/api\/pool$/, async (_, __, ___, query) => {
      const map = await allPools()
      const allDates = Object.keys(map).sort().reverse()
      const date = (query.get('date') ?? '').trim()
      const plat = (query.get('platform') ?? '').trim()
      const slot = (query.get('slot') ?? '').trim()
      const selected = date && map[date] ? [date] : allDates
      const raw = selected.flatMap(dt => (map[dt]?.items ?? []).map(it => ({ ...it, date: dt })))
      const bar = map[date || allDates[0]]?.bar ?? null
      const items = raw.filter(it => (!plat || it.platform === plat) && (!slot || it.slot === slot))
      return { dates: allDates, date: date || '', bar, total: raw.length, items }
    }],
    ['GET', /^\/api\/me$/, async v => {
      const films = new Map((await everyFilm()).map(f => [f.id, f]))
      return { notebooks: store.notesBy(v).filter(n => films.has(n.film)).map(n => ({ ...noteBrief(n), video: view(films.get(n.film), v) })),
        films: store.seen(v).filter(id => films.has(id)).map(id => ({ ...view(films.get(id), v), sketch: store.sketch(v, id) })) }
    }],
  ]
}
