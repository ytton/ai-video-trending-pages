import { api, html, put, toast, clock, parseClock, debounce } from '../lib.js'
import { createPlayer } from '../player.js'
import { grab, shrink, canShare } from '../capture.js'

const SIZES = ['远', '全', '中', '近', '特'], SIZE_NAME = { 远: '远景', 全: '全景', 中: '中景', 近: '近景', 特: '特写' }
const MOVES = ['固定', '推', '拉', '摇', '移', '跟', '升降', '手持', '环绕'], TAGS = ['故事', '表演', '光色', '声音', '剪辑', '转场']

export function toMarkdown(video, note) {
  return [`# ${note.title || video.title}`, '', `原片：${video.url ? `[${video.title}](${video.url})` : video.title}，作者 ${video.author}`, note.author && `笔记：${note.author}`, '',
    ...note.shots.flatMap((s, i) => [`## ${i + 1}. ${clock(s.t)}`, [SIZE_NAME[s.size], s.move, ...s.tags].filter(Boolean).join(' / '),
      s.image && `![${clock(s.t)}](${new URL(s.image, location.origin)})`, '', s.text, ''])].filter(l => l !== null && l !== undefined && l !== false).join('\n')
}

export default async function notebook(el, { film: filmId, id }) {
  let video, note, edit = !!filmId
  if (edit) {
    const f = await api('GET', `/film/${filmId}`)
    if (!f.revealed) return void put(el, html`<section class="band empty"><h1>先看完成片，再来拉片</h1><p><a class="btn main" href="/film/${filmId}">去看这个故事</a></p></section>`)
    video = f
    note = await api('GET', `/film/${filmId}/notebook`) ?? { title: '', author: localStorage.getItem('author') ?? '', published: false, shots: [] }
  } else { note = await api('GET', `/notebook/${id}`); video = note.video }
  document.title = `${note.title || video.title} · 拉片笔记`

  let player, active = null, dirty = false, saving = null, gone = false, tick, version = 0, playing = null
  const urls = []
  put(el, html`<section class="bench ${edit ? 'edit' : 'read'} ${video.source.aspect === '9/16' ? 'tall' : ''}">
    <div class="left">
      <div class="stage" id="stage"><img src="${video.thumb}" alt=""></div>
      <div class="transport"><button type="button" data-act="back" aria-label="后退 1 秒">−1 秒</button><button type="button" data-act="play">播放 / 暂停</button><button type="button" data-act="fwd" aria-label="前进 1 秒">+1 秒</button>
        <select id="rate" aria-label="播放速度">${[.25, .5, 1, 1.5, 2].map(r => html`<option value="${r}" ${r === 1 ? html`selected` : ''}>${r} 倍</option>`)}</select><output id="now">0:00.0</output></div>
      <div class="rhythm" id="rhythm" aria-label="镜头节奏"></div>
      ${edit && html`<div class="capture"><button class="btn main" type="button" data-act="capture">截图记一镜 <kbd>C</kbd></button><button class="btn" type="button" data-act="add">只记文字 <kbd>N</kbd></button></div>
        <p class="tip">${canShare() ? '第一次截图时浏览器会问一次，选"此标签页"。' : '这个浏览器不能一键截图。'}用系统截图后按 Ctrl+V 也能贴进来。写完按 Ctrl+Enter 继续播放。</p>
        <p class="tip"><label class="filepick">改用本地视频文件<input id="local" type="file" accept="video/*"></label>　截图最清晰，文件不会上传。</p>`}
    </div>
    <div class="right">
      ${edit ? html`<div class="notehead"><label for="n-title">笔记标题</label><input id="n-title" maxlength="80" value="${note.title}" placeholder="${video.title}">
          <label for="n-author">署名</label><input id="n-author" maxlength="24" value="${note.author}" placeholder="匿名">
          <div class="pub"><label class="switch"><input id="n-pub" type="checkbox" ${note.published ? html`checked` : ''}> 公开给所有人看</label><span id="state" role="status"></span></div></div>`
        : html`<div class="notehead"><h1>${note.title || '逐镜拉片'}</h1><p>${note.author || '匿名'} 拉片　<a href="/film/${video.id}">${video.title}</a></p></div>`}
      <div class="tools"><span id="total"></span><button type="button" data-act="md">导出 Markdown</button>${edit ? html`<button type="button" data-act="share">复制分享链接</button>` : note.mine && html`<a href="/film/${video.id}/notes">编辑</a>`}
        ${!edit && html`<button type="button" data-act="grid" aria-pressed="false">只看画面</button>`}</div>
      <ol class="shots" id="shots"></ol>
    </div></section>`)
  const $ = s => el.querySelector(s), list = $('#shots'), stage = $('#stage'), total = () => video.duration
  const shot = sid => note.shots.find(s => s.id === sid), card = sid => list.querySelector(`[data-id="${CSS.escape(sid)}"]`)

  const picks = (kind, options, on, name = x => x) => options.map(o => html`<button type="button" data-${html`${kind}`}="${o}" aria-pressed="${on(o)}">${name(o)}</button>`)
  const cardHtml = (s, i) => html`<li class="shot" data-id="${s.id}">
    <button class="still" type="button" data-act="seek" aria-label="跳到 ${clock(s.t)}">${s.image ? html`<img src="${s.image}" alt="第 ${i + 1} 镜画面" loading="lazy">` : html`<i>${clock(s.t)}</i>`}</button>
    <div class="body"><div class="line">${edit ? html`<input class="tc" value="${clock(s.t)}" aria-label="时间码" inputmode="decimal"><button type="button" data-act="settime">取当前</button><button type="button" data-act="pic">${s.image ? '换图' : '加图'}</button><span class="grow"></span><button type="button" data-act="del">删除</button>`
      : html`<button type="button" class="tc" data-act="seek">${clock(s.t)}</button><span>${[SIZE_NAME[s.size], s.move, ...s.tags].filter(Boolean).join('，')}</span>`}</div>
    ${edit ? html`<textarea rows="2" maxlength="4000" aria-label="第 ${i + 1} 镜笔记" placeholder="这一镜在做什么？">${s.text}</textarea>` : s.text && html`<p>${s.text}</p>`}</div>
    ${edit && html`<div class="options"><div class="picks">${picks('size', SIZES, o => s.size === o, o => SIZE_NAME[o])}</div><div class="picks">${picks('move', MOVES, o => s.move === o)}</div><div class="picks">${picks('tag', TAGS, o => s.tags.includes(o))}</div></div>`}</li>`

  function drawRhythm() {
    put($('#rhythm'), html`${note.shots.map((s, i) => { const end = note.shots[i + 1]?.t ?? total()
      return html`<button type="button" data-act="seek" data-ref="${s.id}" data-size="${s.size}" title="${clock(s.t)} ${SIZE_NAME[s.size] ?? ''}" aria-label="跳到第 ${i + 1} 镜，${clock(s.t)}" style="left:${Math.min(100, s.t / total() * 100)}%;width:${Math.max(.4, (end - s.t) / total() * 100)}%"></button>` })}<i id="head"></i>`)
    $('#total').textContent = `${note.shots.length} 个镜头`
  }
  function draw() {
    note.shots.sort((a, b) => a.t - b.t)
    put(list, note.shots.length ? html`${note.shots.map(cardHtml)}` : html`<li class="none">${edit ? '播放影片，看到想记的画面就按 C。截图、时间码会自动填好，你只管写。' : '这份笔记还没有内容。'}</li>`)
    drawRhythm(); if (active) select(active)
  }
  function select(sid) { active = sid; for (const c of list.children) c.classList.toggle('active', c.dataset.id === sid) }

  // ---- 自动保存: 串行提交, 提交期间的新改动会再存一次 ----
  const state = t => { const s = $('#state'); if (s) s.textContent = t }
  async function save() {
    if (saving) return saving
    saving = (async () => {
      while (dirty) {
        const v = version
        state('保存中')
        try { const r = await api('PUT', `/film/${filmId}/notebook`, note); note.id = r.id; if (v === version) { dirty = false; state('已保存') } }
        catch (e) { state('没存上，改动还在页面里'); toast(e.message, { label: '重试', run: save }); break }
      }
    })().finally(() => { saving = null })
    return saving
  }
  const later = debounce(save, 700)
  const changed = () => { version++; dirty = true; state('有未保存的改动'); later() }

  async function attach(s, blobPromise) {
    try { const { url } = await api('POST', '/upload', await blobPromise); s.image = url
      const still = card(s.id)?.querySelector('.still'); if (still) { put(still, html`<img src="${url}" alt="画面">`); card(s.id).querySelector('[data-act=pic]').textContent = '换图' }
      if (note.shots.includes(s)) changed()
    } catch (e) { toast(e.message) }
  }
  function add(t) {
    const s = { id: crypto.randomUUID(), t: t ?? note.shots.at(-1)?.t ?? 0, image: null, size: '', move: '', tags: [], text: '' }
    note.shots.push(s); active = s.id; draw(); changed()
    const c = card(s.id); c.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    c.querySelector(t === null ? '.tc' : 'textarea').focus({ preventScroll: true })
    return s
  }
  let wantPlay = false
  async function capture() {
    if (!player) return toast('播放器还没准备好')
    // 先取帧再暂停: 站外播放器一暂停就会盖上推荐浮层
    const t = player.time(), shotPromise = grab(stage, player)
    shotPromise.catch(() => {}).finally(() => player?.pause())
    await attach(add(t), shotPromise)
  }

  const acts = {
    play: () => { if (!player) { wantPlay = !wantPlay; return toast(wantPlay ? '播放器加载好就开始播' : '已取消播放') } if (player.playing()) player.pause(); else player.play() },
    back: () => player?.time() !== null && player?.seek(Math.max(0, player.time() - 1)), fwd: () => player?.time() !== null && player?.seek(player.time() + 1),
    capture, add: () => { const t = player ? player.time() : null; player?.pause(); add(t) },
    seek: b => { const s = shot(b.dataset.ref ?? b.closest('.shot').dataset.id); if (!s) return; player?.seek(s.t); select(s.id); if (b.dataset.ref) card(s.id).scrollIntoView({ block: 'nearest' }) },
    settime: b => { const t = player?.time(); if (t === null || t === undefined) return toast('这个播放器读不到时间，请手动填写'); shot(b.closest('.shot').dataset.id).t = t; draw(); changed() },
    pic: b => { const s = shot(b.closest('.shot').dataset.id), i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' })
      i.onchange = () => i.files[0] && attach(s, shrink(i.files[0])); i.click() },
    del: b => { const s = shot(b.closest('.shot').dataset.id); note.shots = note.shots.filter(x => x !== s); draw(); changed(); toast('已删除这一镜', { label: '撤销', run: () => { note.shots.push(s); draw(); changed() } }) },
    md: () => { const u = URL.createObjectURL(new Blob([toMarkdown(video, note)], { type: 'text/markdown' })); Object.assign(document.createElement('a'), { href: u, download: `${(note.title || video.title).replace(/[\\/:*?"<>|]/g, ' ')}.md` }).click(); setTimeout(() => URL.revokeObjectURL(u), 1000) },
    share: async () => {
      if (!note.published) return toast('先打开"公开给所有人看"，别人才能打开链接')
      later.flush(); await save(); if (dirty || !note.id) return
      const link = `${location.origin}/note/${note.id}`
      try { await navigator.clipboard.writeText(link); toast('链接已复制') } catch { toast(link) }
    },
    grid: b => { const on = list.classList.toggle('grid'); b.setAttribute('aria-pressed', on) },
  }
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return
    if (b.dataset.act) return acts[b.dataset.act](b)
    const s = b.closest('.shot') && shot(b.closest('.shot').dataset.id); if (!s) return
    const { size, move, tag } = b.dataset
    if (size) s.size = s.size === size ? '' : size
    if (move) s.move = s.move === move ? '' : move
    if (tag) s.tags = s.tags.includes(tag) ? s.tags.filter(x => x !== tag) : [...s.tags, tag]
    for (const x of b.parentElement.children) x.setAttribute('aria-pressed', size ? s.size === x.dataset.size : move ? s.move === x.dataset.move : s.tags.includes(x.dataset.tag))
    drawRhythm(); changed()
  }
  el.addEventListener('focusin', e => { const c = e.target.closest('.shot'); if (c && edit) select(c.dataset.id) })
  el.oninput = e => {
    const c = e.target.closest('.shot')
    if (c && e.target.tagName === 'TEXTAREA') shot(c.dataset.id).text = e.target.value
    else if (e.target.id === 'n-title') note.title = e.target.value
    else if (e.target.id === 'n-author') { note.author = e.target.value; localStorage.setItem('author', note.author) }
    else return
    changed()
  }
  el.onchange = async e => {
    if (e.target.id === 'rate') player?.rate(Number(e.target.value))
    else if (e.target.id === 'n-pub') {
      if (e.target.checked && !note.shots.length) { e.target.checked = false; return toast('至少记一个镜头才能公开') }
      note.published = e.target.checked; changed()
    } else if (e.target.classList.contains('tc')) {
      const t = parseClock(e.target.value), s = shot(e.target.closest('.shot').dataset.id)
      if (t === null) { e.target.value = clock(s.t); return toast('时间写成 1:12.5 或 72.5') }
      s.t = t; draw(); changed()
    } else if (e.target.id === 'local' && e.target.files[0]) {
      const u = URL.createObjectURL(e.target.files[0]); urls.push(u); await open({ kind: 'file', src: u })
    }
  }

  const typing = t => t.matches?.('input:not([type=checkbox]),textarea,select')
  const onKey = e => {
    if (edit && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && list.contains(e.target)) { e.preventDefault(); e.target.blur(); return player?.play() }
    if (e.key === 'Escape' && typing(e.target)) return e.target.blur()
    if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey || e.repeat && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const act = { c: edit && 'capture', n: edit && 'add', ' ': e.target.tagName !== 'BUTTON' && 'play', ArrowLeft: 'back', ArrowRight: 'fwd' }[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (act) { e.preventDefault(); return acts[act]() }
    const s = edit && active && shot(active), size = SIZES[Number(e.key) - 1]
    if (s && size) card(active).querySelector(`[data-size="${size}"]`).click()
  }
  const image = dt => [...dt?.files ?? []].find(f => f.type.startsWith('image/'))
  const take = file => attach(active && shot(active) && !shot(active).image ? shot(active) : add(player?.time() ?? null), shrink(file))
  const onPaste = e => { const f = image(e.clipboardData); if (f) { e.preventDefault(); take(f) } }
  const onDrag = e => e.preventDefault(), onDrop = e => { e.preventDefault(); const f = image(e.dataTransfer); if (f) take(f) }
  // 点过站外播放器后焦点会留在 iframe 里, 快捷键失灵; 把焦点拿回来
  const onBlur = () => setTimeout(() => { if (document.activeElement?.tagName === 'IFRAME') document.activeElement.blur() }, 250)
  const onLeave = e => { if (dirty) { save(); e.preventDefault() } }
  const bound = [['keydown', onKey], ['blur', onBlur], ...(edit ? [['paste', onPaste], ['dragover', onDrag], ['drop', onDrop], ['beforeunload', onLeave]] : [])]
  for (const [n, fn] of bound) addEventListener(n, fn)

  async function open(source) {
    player?.destroy(); player = null
    try { const p = await createPlayer(stage, source); if (gone) return p.destroy(); player = p; if (wantPlay) { wantPlay = false; p.play() } if (p.duration) video.duration = p.duration; drawRhythm() }
    catch (e) { if (!gone) put(stage, html`<img src="${video.thumb}" alt=""><p class="stagemsg">${e.message}${video.url && html`<a class="btn main" href="${video.url}" data-film-id="${video.id}" data-film-day="${video.date}" target="_blank" rel="noopener">到原站看</a>`}</p>`) }
  }
  draw(); open(video.source)
  tick = setInterval(() => {
    const t = player?.time(); if (t === null || t === undefined) return
    $('#now').textContent = clock(t); $('#head').style.left = `${Math.min(100, t / total() * 100)}%`
    const cur = note.shots.findLast(s => s.t <= t + .05)?.id
    if (cur !== playing) { playing = cur; for (const c of list.children) c.classList.toggle('playing', c.dataset.id === cur) }
  }, 200)
  return () => { gone = true; clearInterval(tick); later.flush(); if (dirty) save(); for (const [n, fn] of bound) removeEventListener(n, fn); player?.destroy(); urls.forEach(u => URL.revokeObjectURL(u)) }
}
