import { api, html, put, dateText, weekday, count, length, SITE_NAME, getMode, setMode, filmHref, SLOTS } from '../lib.js'
import { hall, ticketBody, hallName } from '../hall.js'

const whyLine = f => (f.viral_angle ? `【${f.viral_angle}】` : '') + (f.why?.summary || f.logline || '')

const projected = (f, watch) => (watch || f.revealed)
  ? html`<a class="shown" href="${filmHref(f.id, watch ? 'watch' : 'shoot')}"><img src="${f.thumb}" alt=""><p>${f.short_title || f.title}</p></a>`
  : html`<p class="title">${f.logline}</p>`

const watchTicket = (f, i) => html`<span class="stub">${hallName(i)}</span>
  <span class="wtk">
    <span class="wtk-thumb">${f.thumb ? html`<img src="${f.thumb}" alt="" loading="lazy">` : ''}</span>
    <span class="wtk-info">
      <b>${f.short_title || f.title}</b>
      <small>${f.platform} · ${length(f.duration)} · ${count(f.stats?.views ?? 0)} 播放</small>
      <small class="wtk-why">${whyLine(f)}</small>
    </span>
  </span>`

export default async function home(el, [date]) {
  if (!date) {
    [date] = await api('GET', '/days')
    if (!date) return void put(el, hall(html`<p class="title">今天还没有片子</p>`, html`<p class="say">第一份日报生成后会在这里开映。</p>`))
  }
  let mode = getMode()
  const isWatch = () => mode === 'watch'
  let d = await api('GET', `/day/${date}${isWatch() ? '?mode=watch' : ''}`)
  let places = [...new Set(d.films.map(f => f.platform))]
  let place = new URLSearchParams(location.search).get('p'), films = [], at = 0
  if (!places.includes(place)) place = (d.films.find(f => !f.seen) ?? d.films[0])?.platform

  const syncUrl = () => {
    const q = new URLSearchParams()
    q.set('mode', mode)
    if (place && places.length > 1) q.set('p', place)
    history.replaceState(null, '', `${location.pathname}?${q}`)
  }

  function render() {
    const watch = isWatch()
    document.title = `${dateText(date)} · ${SITE_NAME}`
    const dayHref = target => `/day/${target}?mode=${mode}`

    put(el, html`${hall('', html`
      <div class="marquee">
        <h1>${dateText(date)}，今日上映</h1>
        <div class="mode-switch" role="group" aria-label="观看模式">
          <button type="button" data-mode="watch" aria-pressed="${watch}">直接看</button>
          <button type="button" data-mode="shoot" aria-pressed="${!watch}">先拍后看</button>
        </div>
        <div class="pager">${d.prev && html`<a href="${dayHref(d.prev)}">前一天</a>`}<span>${weekday(date)}</span>${d.next && html`<a href="${dayHref(d.next)}">后一天</a>`}</div>
      </div>
      ${places.length > 1 && html`<div class="places" role="group" aria-label="选平台">${places.map(p => html`<button type="button" data-place="${p}">${p}</button>`)}</div>`}
      <div class="tickets ${watch ? 'tickets-watch' : ''}" role="group" aria-label="${watch ? '选一部直接看' : '选一个故事'}"></div>
      <div class="acts"><a class="btn main" id="enter"></a></div>`, `${places.length > 1 ? 'home many' : 'home'}${watch ? ' direct' : ''}`)}

      ${watch && d.broadcast && html`<section class="band broadcast-box">
        <div class="broadcast-head">
          <h2>今日播报视频</h2>
          <p class="sub">两分钟速览今天全部爆款 AI 短片</p>
        </div>
        <div class="broadcast-media">
          ${/\.(mp4|webm)(\?|$)/i.test(d.broadcast)
            ? html`<video src="${d.broadcast}" controls playsinline preload="metadata"></video>`
            : html`<a class="btn main" href="${d.broadcast}" target="_blank" rel="noopener">观看今天的播报视频</a>`}
        </div>
      </section>`}

      ${watch ? html`<section class="band showcase">
        <div class="showcase-head">
          <h2>今日全部上榜（${d.films.length} 部）</h2>
          <p class="sub">点封面直接站内播放；想练导演思维，可在上方切换「先拍后看」。${d.note ? ` ${d.note}` : ''}</p>
        </div>
        <div class="showcase-list">
          ${d.films.map((f, idx) => html`<article class="showcard">
            <a class="showcard-cover ${f.source?.aspect === '9/16' ? 'is-tall' : ''}" href="${filmHref(f.id, 'watch')}">
              <img src="${f.thumb}" alt="${f.title}" loading="lazy">
              <span class="play-pill">▶ 立即播放</span>
              <span class="meta-pill">${f.platform} · ${length(f.duration)}</span>
            </a>
            <div class="showcard-body">
              <div class="showcard-top">
                <span class="showcard-hall">${hallName(idx)}</span>
                <span class="showcard-slot">${SLOTS[f.slot] ?? f.slot}</span>
                ${f.viral_angle && html`<span class="viral-tag">${f.viral_angle}</span>`}
              </div>
              <h3><a href="${filmHref(f.id, 'watch')}">${f.short_title || f.title}</a></h3>
              <p class="showcard-why">${f.why?.summary || f.logline}</p>
              <div class="showcard-meta">
                <span><b>${count(f.stats?.views ?? 0)}</b> 播放</span>
                <span><b>${count(Math.round(f.stats?.heat ?? 0))}</b> 日均</span>
                <span><b>${f.likes ?? 0}</b> 人圈选</span>
                <span>作者：${f.author || '创作者'}</span>
              </div>
              <div class="showcard-acts">
                <a class="btn main" href="${filmHref(f.id, 'watch')}">直接播放</a>
                <a class="btn" href="/film/${f.id}/notes">写拉片笔记</a>
                ${f.url && html`<a class="btn" href="${f.url}" data-film-id="${f.id}" data-film-day="${f.date}" target="_blank" rel="noopener">到原站看</a>`}
              </div>
            </div>
          </article>`)}
        </div>
        <p class="next"><a class="btn" href="/week/${d.week}">本周圈选排名</a><a class="btn" href="/library">去影视库搜画面</a>${d.poolCount > 0 && html`<a class="btn" href="/library?tab=pool&date=${date}">其他达标爆款（${d.poolCount} 部）</a>`}</p>
      </section>` : html`<section class="band how"><h2>先在脑子里拍一遍，再看别人怎么拍</h2>
        <div class="steps"><p><b>听故事</b>银幕上只有情节。画风、镜头、配乐，一个字都不提。</p><p><b>自己拍</b>闭上眼睛，想第一个画面，想它怎么动、停在哪里。</p><p><b>看成片</b>灯暗下来，原片开映。你和作者的差别，一项一项对着看。</p></div>
        <p class="next"><a class="btn" href="/week/${d.week}">本周圈选排名</a>${d.poolCount > 0 && html`<a class="btn" href="/library?tab=pool&date=${date}">其他达标爆款（${d.poolCount} 部）</a>`}${d.broadcast && html`<a class="btn" href="${d.broadcast}" target="_blank" rel="noopener">今天的播报视频</a>`}</p></section>`}`)

    const screen = el.querySelector('.screen'), enter = el.querySelector('#enter')
    function center(row) {
      const box = el.querySelector(row), on = box?.querySelector('[aria-pressed=true]')
      if (on) box.scrollTo({ left: on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' })
    }
    function show(i) {
      at = (i + films.length) % films.length
      const f = films[at]
      put(screen, html`<div class="fade">${projected(f, watch)}</div>`)
      enter.href = filmHref(f.id, mode)
      if (watch) {
        enter.textContent = `立即播放 · ${count(f.stats?.views ?? 0)} 播放`
      } else {
        enter.textContent = f.seen ? `再看一遍（看过了），${count(f.likes ?? 0)} 人圈选` : '入座，拍这个故事'
      }
      for (const t of el.querySelectorAll('.ticket')) t.setAttribute('aria-pressed', Number(t.dataset.i) === at)
      center('.tickets')
    }
    function pick(p) {
      place = p
      films = d.films.filter(f => f.platform === p)
      put(el.querySelector('.tickets'), html`${films.map((f, i) => html`<button class="ticket ${watch ? 'ticket-watch' : ''}" type="button" data-i="${i}">${watch ? watchTicket(f, i) : ticketBody(f, i)}</button>`)}`)
      for (const b of el.querySelectorAll('[data-place]')) b.setAttribute('aria-pressed', b.dataset.place === p)
      center('.places')
      show(watch ? 0 : Math.max(0, films.findIndex(f => !f.seen)))
    }
    pick(place)

    el.onclick = async e => {
      const mBtn = e.target.closest('[data-mode]')
      if (mBtn) {
        const nextMode = mBtn.dataset.mode
        if (nextMode === mode) return
        mode = setMode(nextMode)
        d = await api('GET', `/day/${date}${isWatch() ? '?mode=watch' : ''}`)
        places = [...new Set(d.films.map(f => f.platform))]
        if (!places.includes(place)) place = d.films[0]?.platform
        syncUrl()
        render()
        return
      }
      const t = e.target.closest('.ticket'), b = e.target.closest('[data-place]')
      if (t) show(Number(t.dataset.i))
      else if (b) { pick(b.dataset.place); syncUrl() }
    }
  }

  render()
  const key = e => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
    const tickets = el.querySelectorAll('.ticket')
    if (!tickets.length) return
    if (e.key === 'ArrowRight') tickets[(at + 1) % tickets.length]?.click()
    if (e.key === 'ArrowLeft') tickets[(at - 1 + tickets.length) % tickets.length]?.click()
  }
  addEventListener('keydown', key)
  return () => removeEventListener('keydown', key)
}
