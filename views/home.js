import { api, html, put, dateText, weekday, count } from '../lib.js'
import { hall, ticketBody } from '../hall.js'

const projected = f => f.revealed
  ? html`<div class="shown"><img src="${f.thumb}" alt=""><p>${f.title}</p></div>`
  : html`<p class="title">${f.logline}</p>`

export default async function home(el, [date]) {
  if (!date) {
    [date] = await api('GET', '/days')
    if (!date) return void put(el, hall(html`<p class="title">今天还没有片子</p>`, html`<p class="say">第一份日报生成后会在这里开映。</p>`))
  }
  const d = await api('GET', `/day/${date}`), places = [...new Set(d.films.map(f => f.platform))]
  // 平台记在地址里, 刷新、后退都回到原来的平台
  let place = new URLSearchParams(location.search).get('p'), films, at
  if (!places.includes(place)) place = (d.films.find(f => !f.revealed) ?? d.films[0]).platform
  document.title = `${dateText(date)} · 先拍后看`
  put(el, html`${hall('', html`
      <div class="marquee"><h1>${dateText(date)}，今日上映</h1><div class="pager">${d.prev && html`<a href="/day/${d.prev}">前一天</a>`}<span>${weekday(date)}</span>${d.next && html`<a href="/day/${d.next}">后一天</a>`}</div></div>
      ${places.length > 1 && html`<div class="places" role="group" aria-label="选平台">${places.map(p => html`<button type="button" data-place="${p}">${p}</button>`)}</div>`}
      <div class="tickets" role="group" aria-label="选一个故事"></div>
      <div class="acts"><a class="btn main" id="enter"></a></div>`, places.length > 1 ? 'home many' : 'home')}
    <section class="band how"><h2>先在脑子里拍一遍，再看别人怎么拍</h2>
      <div class="steps"><p><b>听故事</b>银幕上只有情节。画风、镜头、配乐，一个字都不提。</p><p><b>自己拍</b>闭上眼睛，想第一个画面，想它怎么动、停在哪里。</p><p><b>看成片</b>灯暗下来，原片开映。你和作者的差别，一项一项对着看。</p></div>
      <p class="next"><a class="btn" href="/week/${d.week}">本周圈选排名</a>${d.broadcast && html`<a class="btn" href="${d.broadcast}" target="_blank" rel="noopener">今天的播报视频</a>`}</p></section>`)
  const screen = el.querySelector('.screen'), enter = el.querySelector('#enter')
  // 窄屏上一排放不下, 把选中的那个滚到中间
  function center(row) {
    const box = el.querySelector(row), on = box?.querySelector('[aria-pressed=true]')
    if (on) box.scrollTo({ left: on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' })
  }
  function show(i) {
    at = (i + films.length) % films.length
    const f = films[at]
    put(screen, html`<div class="fade">${projected(f)}</div>`)
    enter.href = `/film/${f.id}`; enter.textContent = f.revealed ? `再看一遍，${count(f.likes)} 人圈选` : '入座，拍这个故事'
    for (const t of el.querySelectorAll('.ticket')) t.setAttribute('aria-pressed', Number(t.dataset.i) === at)
    center('.tickets')
  }
  function pick(p) {
    place = p; films = d.films.filter(f => f.platform === p)
    put(el.querySelector('.tickets'), html`${films.map((f, i) => html`<button class="ticket" type="button" data-i="${i}">${ticketBody(f, i)}</button>`)}`)
    for (const b of el.querySelectorAll('[data-place]')) b.setAttribute('aria-pressed', b.dataset.place === p)
    center('.places')
    show(Math.max(0, films.findIndex(f => !f.revealed)))
  }
  pick(place)
  el.onclick = e => {
    const t = e.target.closest('.ticket'), b = e.target.closest('[data-place]')
    if (t) show(Number(t.dataset.i))
    else if (b) { pick(b.dataset.place); history.replaceState(null, '', `${location.pathname}?p=${encodeURIComponent(place)}`) }
  }
  const key = e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') show(at + 1); if (e.key === 'ArrowLeft') show(at - 1) }
  addEventListener('keydown', key)
  return () => removeEventListener('keydown', key)
}
