import { api, html, put, SLOTS, SITE_NAME } from '../lib.js'
import { ticketBody } from '../hall.js'
import { notebookCard } from './film.js'

export default async function me(el) {
  document.title = `我的 · ${SITE_NAME}`
  const m = await api('GET', '/me')
  put(el, html`<section class="band pagehead"><h1>我的票根</h1><p class="sub">记录跟着这个浏览器走，换设备或清除 Cookie 后看不到。</p>
      ${m.films.length ? html`<div class="stubs">${m.films.map(f => html`<a class="ticket" aria-pressed="true" href="/film/${f.id}">${ticketBody(f, Object.keys(SLOTS).indexOf(f.slot))}<em>${f.title}</em></a>`)}</div>` : html`<p class="lead">还没有看过片子。</p><p><a class="btn main" href="/">去今天的放映厅</a></p>`}</section>
    <section class="band"><h2>拉片笔记</h2>${m.notebooks.length ? html`<div class="notes">${m.notebooks.map(n => notebookCard({ ...n, title: n.title || n.video.title || n.video.logline }))}</div>` : html`<p class="sub">看完一部片子后，点"写拉片笔记"开始。</p>`}</section>`)
}
