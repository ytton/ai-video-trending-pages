import { api, html, put, toast, SITE_NAME } from '../lib.js'
import chapters from '../guide-data.js'

const demo = ({ img, zoom = 1, y = 50, move, posts, tracks }) => tracks
  ? html`<div class="tracks">${tracks.map(t => html`<div><b>${t.label}</b><p>${t.blocks.map(([l, w, c, name]) => html`<i class="${c}" style="left:${l}%;width:${w}%">${name}</i>`)}</p></div>`)}<span class="play"></span></div>`
  : html`<div class="cam ${move ? 'mv-' + move : ''}"><img src="${img}" alt="" style="${move ? '' : `transform:scale(${zoom});transform-origin:50% ${y}%`}">${posts && html`<u></u>`}</div>`

export default async function guide(el) {
  document.title = `视听指南 · ${SITE_NAME}`
  put(el, html`<section class="cover"><img src="/img/g-far.webp" alt=""><div class="band"><h1>视听指南</h1><p class="lead">看懂别人怎么拍，再告诉 AI 你想怎么拍。</p>
      <nav class="toc" aria-label="章节">${chapters.map(c => html`<a href="#${c.id}" data-jump="${c.id}">${c.name}</a>`)}</nav></div></section>
    ${chapters.map(c => html`<section class="chapter band" id="${c.id}"><header><h2>${c.name}</h2><p class="lead">${c.lead}</p></header>
      <div class="lesson"><div class="view"></div><div class="terms" role="group" aria-label="${c.name}">${c.items.map((t, i) => html`<button type="button" data-c="${c.id}" data-i="${i}">${t.name}</button>`)}</div><div class="say2" aria-live="polite"></div></div></section>`)}
    <p class="band sub">示范画面由 AI 生成，运镜为平面动画示意。</p>`)
  let facets = {}
  const shown = {}
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches  // 系统关了动画: 默认静止, 点播放才动
  function show(cid, i) {
    const c = chapters.find(c => c.id === cid), t = c.items[i], box = el.querySelector('#' + cid), [[k, v]] = Object.entries(t.find), n = facets[k]?.[v] ?? 0
    shown[cid] = i; box.querySelector('.view').classList.remove('running')
    put(box.querySelector('.view'), html`${demo(t.demo)}${still && (t.demo.move || t.demo.tracks) && html`<button class="btn run" type="button" data-run>播放示范</button>`}`)
    put(box.querySelector('.say2'), html`<p class="does">${t.does}</p><p><b>什么时候用</b>${t.when}</p><div class="prompt"><b>写给 AI 的提示词</b><p>${t.prompt}</p><button class="btn" type="button" data-copy>复制</button></div>
      ${n ? html`<a href="/library?${k}=${encodeURIComponent(v)}">到影视库看 ${n} 处${k === 'tag' ? v : t.name}实例</a>` : html`<span class="sub">影视库里还没有这类实例，拉片笔记公开后会自动出现。</span>`}`)
    for (const b of box.querySelectorAll('[data-i]')) b.setAttribute('aria-pressed', Number(b.dataset.i) === i)
  }
  for (const c of chapters) show(c.id, c.id === 'move' ? 1 : 0)
  api('GET', '/library').then(d => { facets = d.facets; for (const c of chapters) show(c.id, shown[c.id]) }).catch(() => {})
  el.onclick = async e => {
    const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); return el.querySelector('#' + j.dataset.jump).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
    const b = e.target.closest('button'); if (!b) return
    if ('run' in b.dataset) { const on = b.parentElement.classList.toggle('running'); b.textContent = on ? '停止' : '播放示范'; return }
    if (b.dataset.c) return show(b.dataset.c, Number(b.dataset.i))
    if ('copy' in b.dataset) { const text = b.parentElement.querySelector('p').textContent; try { await navigator.clipboard.writeText(text); toast('提示词已复制') } catch { toast('浏览器不让复制，请手动选中文字') } }
  }
}
