import { api, html, put, count, SLOTS, SITE_NAME, getMode, filmHref } from '../lib.js'
import { tally } from '../hall.js'
import { notebookCard } from './film.js'

export default async function week(el, [id]) {
  const weeks = await api('GET', '/weeks')
  id ??= weeks[0]
  if (!id) return void put(el, html`<section class="band empty"><h1>还没有周报</h1><p>有了第一份日报，本周排名就会出现。</p></section>`)
  const mode = getMode()
  const w = await api('GET', `/week/${id}${mode === 'watch' ? '?mode=watch' : ''}`)
  const hot = w.films.find(f => f.id === w.hottest), top = w.films[0]
  const [y, n] = id.split('-W'), name = f => f.revealed ? (f.short_title || f.title) : f.logline
  document.title = `${y} 年第 ${Number(n)} 周 · ${SITE_NAME}`
  const report = w.report, study = report?.notebook ? await api('GET', `/notebook/${report.notebook}`).catch(() => null) : null
  put(el, html`<section class="cover"><img src="/img/table.webp" alt=""><div class="band"><h1>第 ${Number(n)} 周</h1><p class="lead">${top.likes ? '圈选最多的一部，会在这里逐镜拆开。' : '还没有人圈选。看完一部，圈出你最喜欢的。'}</p><p>${y} 年，收录 ${w.days.length} 天、${w.films.length} 部</p>
      ${weeks.length > 1 && html`<label class="pick">换一周 <select id="weeks">${weeks.map(x => html`<option ${x === id ? html`selected` : ''}>${x}</option>`)}</select></label>`}</div></section>
    <section class="band"><h2>本周圈选</h2><ol class="rank">${w.films.map((f, i) => html`<li class="${i ? '' : 'first'}"><a href="${filmHref(f.id, mode)}"><span class="no">${i + 1}</span>
      <span class="pic">${f.revealed ? html`<img src="${f.thumb}" alt="" loading="lazy">` : html`<i>先拍<br>后看</i>`}</span>
      <span class="t"><strong>${name(f)}</strong><small>${f.platform}，${SLOTS[f.slot]}，日均 ${count(Math.round(f.heat))} 播放${f.id === hot.id ? '，原站数据最好' : ''}</small></span>
      <span class="votes">${tally(f.likes)}<b>${f.likes} 人圈选</b></span></a></li>`)}</ol></section>
    <section class="why"><img src="/img/beam.webp" alt="" loading="lazy"><div class="band"><h2>拉片解析</h2>${report ? html`<p class="lead">${report.summary}</p>${report.video && html`<p><a class="btn main" href="${report.video}" target="_blank" rel="noopener">看解析视频</a></p>`}` : html`<p class="lead">这一周结束后开讲：故事怎么立住，镜头怎么走，声音什么时候进来。</p>`}</div></section>
    ${study && html`<section class="band"><h2>逐镜笔记</h2><div class="notes">${notebookCard({ ...study, count: study.shots.length, frames: study.shots.filter(s => s.image).slice(0, 4).map(s => s.image) })}</div></section>`}`)
  el.onchange = e => { if (e.target.id === 'weeks') import('../app.js').then(m => m.go(`/week/${e.target.value}`)) }
}
