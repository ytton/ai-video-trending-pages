import { api, html, put, toast, debounce, count, length, dateText, clock, ring, SITE_NAME, getMode, setMode, filmHref } from '../lib.js'
import { createPlayer } from '../player.js'
import { hall, leader } from '../hall.js'
import { glow } from '../glow.js'

const ASK = [
  ['opening', '第一个镜头', '观众最先看到什么？', ['人物特写', '空镜环境', '直接进动作', '一件物品']],
  ['style', '画风和质感', '像哪种片子？', ['真人电影感', '动画', '胶片复古', '黑白', '纪录片']],
  ['camera', '镜头怎么动', '稳还是晃，近还是远？', ['固定机位', '一镜到底', '手持跟拍', '快速剪辑', '大远景']],
  ['sound', '声音和结尾', '最后一秒停在哪里？', ['没有对白', '旁白讲述', '音乐推到高潮', '突然安静', '反转收尾']],
]
const SIZE_NAME = { 远: '远景', 全: '全景', 中: '中景', 近: '近景', 特: '特写' }

export const notebookCard = n => html`<a class="notecard" href="/note/${n.id}"><span class="reel">${n.frames.length ? n.frames.map(s => html`<img src="${s}" alt="" loading="lazy">`) : html`<i>${n.count} 镜</i>`}</span>
  <strong>${n.title || '逐镜拉片'}</strong><span>${n.author || '匿名'}，${n.count} 个镜头${n.published ? '' : '，未公开'}</span></a>`

export default async function film(el, [id]) {
  let mode = getMode()
  let f = await api('GET', `/film/${id}${mode === 'watch' ? '?mode=watch' : ''}`)
  let player, timer, light, gone = false, onKey

  // 上报点开影片（统一用真实 film_id + 影片所属日期，便于进入周榜热度计算）
  window.tdTrack?.('open', f.id, f.date)

  const save = debounce(() => api('PUT', `/film/${f.id}/sketch`, f.sketch).catch(e => toast(e.message)), 600)
  const onHide = () => save.flush()
  addEventListener('pagehide', onHide)
  el.oninput = e => { const k = e.target.dataset.k; if (k) { f.sketch[k] = e.target.value; save() } }

  function before() {
    document.title = `先拍一遍 · ${SITE_NAME}`
    const lines = [f.logline, ...f.story, '现在换你来拍']
    let at = 0
    put(el, html`${hall(html`<div aria-live="polite" id="line"></div>`, html`
      ${f.seen && html`<p class="seen-badge">这部片你之前看过了，仍可以重新构思练习</p>`}
      <div class="reelbar" aria-hidden="true">${lines.map(() => html`<i></i>`)}</div>
      <div class="acts">
        <button class="btn" id="back" type="button">上一句</button>
        <button class="btn main" id="next" type="button">下一句</button>
        <button class="btn main" id="close-eyes" type="button">闭眼想 30 秒</button>
        <a class="btn" id="write" href="#ask">写下我的拍法</a>
        <button class="btn" data-reveal type="button">跳过，直接看成片</button>
      </div>
      <p class="say">${f.platform}，${length(f.duration)}，${dateText(f.date)}</p>`, 'story')}
      <section class="band" id="ask"><h2>如果由你来拍</h2><p class="sub">只在脑子里想也行。写下几个字，看完就能逐项对照，只有你自己看得到。</p>
        <div class="ask">${ASK.map(([k, name, hint, chips]) => html`<div class="q"><label for="q-${k}">${name}</label><textarea id="q-${k}" data-k="${k}" rows="3" maxlength="1000" placeholder="${hint}">${f.sketch[k]}</textarea>
          <div class="chips">${chips.map(c => html`<button type="button" data-add="${c}">${c}</button>`)}</div></div>`)}</div>
        <p class="acts" style="justify-content:flex-start"><button class="btn main" data-reveal type="button">想好了，看成片</button><button class="btn" data-reveal type="button">跳过，直接看成片</button></p></section>`)
    const room = el.querySelector('.hall'), $ = s => el.querySelector(s)
    function line(i) {
      at = Math.max(0, Math.min(lines.length - 1, i))
      const last = at === lines.length - 1
      put($('#line'), html`<p class="title fade ${at ? 'inter' : ''}">${lines[at]}</p>`)
      el.querySelectorAll('.reelbar i').forEach((x, n) => x.classList.toggle('on', n <= at))
      $('#back').hidden = !at; $('#next').hidden = last; $('#close-eyes').hidden = $('#write').hidden = !last
    }
    line(0)
    function open() { clearInterval(timer); timer = null; room.classList.remove('dark'); line(lines.length - 1); $('#close-eyes').focus() }
    function close() {
      let n = 30
      room.classList.add('dark')
      put($('#line'), html`<button class="eyes" type="button"><b>${n}</b><span>想第一个画面，然后让它动起来</span><small>点一下睁眼</small></button>`)
      $('.eyes').focus()
      timer = setInterval(() => { if (--n <= 0) open(); else $('.eyes b').textContent = n }, 1000)
    }
    onKey = e => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || room.classList.contains('rolling')) return
      if (timer) { if (e.key === 'Escape') open(); return }
      if (e.key === 'ArrowRight') line(at + 1); if (e.key === 'ArrowLeft') line(at - 1)
    }
    addEventListener('keydown', onKey)
    el.onclick = async e => {
      const b = e.target.closest('button,#write'); if (!b) return
      if (b.id === 'write') { e.preventDefault(); $('#ask').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('#q-opening').focus({ preventScroll: true }) }
      else if (b.id === 'next') { line(at + 1); if (b.hidden) $('#close-eyes').focus() } else if (b.id === 'back') { line(at - 1); if (b.hidden) $('#next').focus() }
      else if (b.id === 'close-eyes') close()
      else if (b.classList.contains('eyes')) open()
      else if (b.dataset.add) {
        const t = b.closest('.q').querySelector('textarea')
        t.value = t.value.trim() ? `${t.value.trim()}，${b.dataset.add}` : b.dataset.add
        t.dispatchEvent(new Event('input', { bubbles: true }))
      } else if ('reveal' in b.dataset) {
        if (room.classList.contains('rolling')) return
        room.classList.add('rolling'); clearInterval(timer); timer = null; save.flush(); scrollTo(0, 0)
        try {
          const mine = f.sketch
          const [next] = await Promise.all([api('POST', `/film/${f.id}/reveal`, {}).then(() => api('GET', `/film/${f.id}`)), leader($('.screen'))])
          if (gone) return
          f = { ...next, sketch: mine }; removeEventListener('keydown', onKey); after()
        } catch (err) { room.classList.remove('rolling'); put($('.screen'), html`<div aria-live="polite" id="line"></div>`); line(lines.length - 1); toast(err.message) }
      }
    }
  }

  async function after() {
    const direct = mode === 'watch'
    document.title = `${f.short_title || f.title} · ${SITE_NAME}`
    const wrote = ASK.some(([k]) => f.sketch?.[k])
    const moments = f.moments ?? []
    put(el, html`${hall(html`<div class="stage ${f.source?.aspect === '9/16' ? 'tall' : ''}" id="stage"><img src="${f.thumb}" alt=""></div>`, html`
      <div class="credits">
        <div>
          <h1>${f.short_title || f.title}</h1>
          <p>${f.author} · ${f.platform} · ${length(f.duration)}${f.viral_angle ? ` · ${f.viral_angle}` : ''}</p>
        </div>
        <div class="acts">
          <button class="like" id="like" type="button" aria-pressed="${f.liked}">${ring}<span></span></button>
          <a class="btn main" href="/film/${f.id}/notes">写拉片笔记</a>
          ${f.url && html`<a class="btn" href="${f.url}" data-film-id="${f.id}" data-film-day="${f.date}" target="_blank" rel="noopener">到原站看</a>`}
        </div>
      </div>`, f.source?.aspect === '9/16' ? 'playing portrait' : 'playing')}
    ${f.demo && html`<p class="draft">演示影片：故事、作者和数据都是编的，画面由 AI 生成，只剪了十几秒。</p>`}
    ${f.draft && html`<p class="draft">故事和分析尚未完成最终核片定稿。</p>`}

    <section class="why"><img src="/img/beam.webp" alt="" loading="lazy"><div class="band">
      <h2>为什么是它火了</h2>
      <p class="lead">${f.why?.summary || f.logline}</p>
      <dl>
        <div><dd>${count(f.stats?.views ?? 0)}</dd><dt>播放</dt></div>
        <div><dd>${count(Math.round(f.stats?.heat ?? 0))}</dd><dt>日均播放</dt></div>
        ${f.stats?.likes && html`<div><dd>${count(f.stats.likes)}</dd><dt>原站点赞</dt></div>`}
      </dl>
      ${(f.why?.points?.length > 0) && html`<ul>${f.why.points.map(p => html`<li>${p}</li>`)}</ul>`}
      ${f.genre && html`<p class="sub">题材：${f.genre}</p>`}
    </div></section>

    ${direct ? html`<section class="band">
      <h2>四项成片拆解</h2>
      <div class="actual-grid">
        ${ASK.map(([k, name]) => html`<div class="actual-card"><h3>${name}</h3><p>${f.actual?.[k] || html`<i>待补充</i>`}</p></div>`)}
      </div>
    </section>` : html`<section class="band"><h2>你拍的，和他拍的</h2>
      <div class="versus"><div class="vh"><b>你想的</b><b>成片</b></div>${ASK.map(([k, name]) => html`<div class="vs"><h3>${name}</h3><p class="yours">${f.sketch[k] || html`<i>${wrote ? '没写这一项' : '只在脑子里'}</i>`}</p><p class="theirs">${f.actual?.[k] || html`<i>待看片后补充</i>`}</p></div>`)}</div>
      <div class="q"><label for="q-diff">差别最大的是哪里</label><textarea id="q-diff" data-k="diff" rows="3" maxlength="1000" placeholder="他做了什么是你没想到的？你的版本好在哪？">${f.sketch.diff}</textarea></div></section>`}

    ${moments.length > 0 && html`<section class="band">
      <h2>逐镜时间点（共 ${moments.length} 镜）</h2>
      <p class="sub">点任意镜头，播放器会跳到对应时间点。</p>
      <ol class="moments film-moments">
        ${moments.map(m => html`<li><button type="button" class="moment" data-seek="${m.t}">
          <span class="still">${m.image ? html`<img src="${m.image}" alt="" loading="lazy">` : html`<i>${clock(m.t)}</i>`}</span>
          <span class="mt"><b>${clock(m.t)}</b><span>${m.text}</span><small>${[SIZE_NAME[m.size], m.move, ...(m.tags ?? [])].filter(Boolean).join(' · ')}</small></span>
        </button></li>`)}
      </ol>
    </section>`}

    <section class="band"><h2>别人的拉片笔记</h2>${f.notebooks?.length ? html`<div class="notes">${f.notebooks.map(notebookCard)}</div>` : html`<p class="sub">还没有人公开笔记。<a href="/film/${f.id}/notes">写第一份</a></p>`}</section>

    ${direct ? html`<section class="band mode-prompt">
      <p class="sub">下次想先自己拍？换成「先拍后看」，看成片前会帮你藏起片名、画风和数据。</p>
      <p><button class="btn" id="switch-shoot" type="button">换成先拍后看</button></p>
    </section>` : html`<section class="band mode-prompt">
      <p class="sub">只想快速浏览今日爆款？随时可以切回「直接看」模式。</p>
      <p><button class="btn" id="switch-watch" type="button">换成直接看</button></p>
    </section>`}`)

    const like = el.querySelector('#like')
    const paint = () => {
      like.setAttribute('aria-pressed', f.liked)
      like.querySelector('span').textContent = f.liked ? `已圈选，共 ${f.likes} 人` : `圈选这部，${f.likes} 人`
    }
    paint()

    el.onclick = async e => {
      const seekBtn = e.target.closest('[data-seek]')
      if (seekBtn) {
        const t = Number(seekBtn.dataset.seek)
        if (player && Number.isFinite(t)) {
          scrollTo({ top: 0, behavior: 'smooth' })
          player.seek(t)
          player.play?.()
        }
        return
      }
      if (e.target.closest('#switch-shoot')) {
        setMode('shoot')
        toast('已切换为「先拍后看」，正在进入练习视图')
        player?.destroy(); player = null; light?.stop(); light = null
        mode = 'shoot'
        before()
        return
      }
      if (e.target.closest('#switch-watch')) {
        setMode('watch')
        mode = 'watch'
        player?.destroy(); player = null; light?.stop(); light = null
        after()
        return
      }
      if (!e.target.closest('#like') || like.disabled) return
      like.disabled = true
      try { Object.assign(f, await api('PUT', `/film/${f.id}/like`, { on: !f.liked })); paint() } catch (err) { toast(err.message) }
      like.disabled = false
    }

    const stage = el.querySelector('#stage')
    light = glow(el.querySelector('.room'), f)
    try {
      const p = await createPlayer(stage, f.source)
      if (gone) return p.destroy()
      player = p
      light.attach(p)
      const t = Number(new URLSearchParams(location.search).get('t'))
      if (t > 0) p.seek(t)
    } catch (err) {
      if (!gone) put(stage, html`<img src="${f.thumb}" alt=""><p class="stagemsg">${err.message}${f.url && html`<a class="btn main" href="${f.url}" data-film-id="${f.id}" data-film-day="${f.date}" target="_blank" rel="noopener">到原站看</a>`}</p>`)
    }
  }

  // 直接看模式直接播；先拍后看模式始终先走 before()（已看过的片会标出「看过了」，仍允许练习或一键跳过）
  if (mode === 'watch') after()
  else before()

  return () => { gone = true; save.flush(); clearInterval(timer); removeEventListener('pagehide', onHide); removeEventListener('keydown', onKey); light?.stop(); player?.destroy() }
}
