import { api, html, put, toast, clock, debounce, length, count, SLOTS, SITE_NAME, getMode, filmHref } from '../lib.js'
import { createPlayer } from '../player.js'

const SIZE = { 远: '远景', 全: '全景', 中: '中景', 近: '近景', 特: '特写' }
const GROUPS = [['platform', '平台'], ['slot', '时长', SLOTS], ['genre', '题材'], ['size', '景别', SIZE], ['move', '运镜'], ['tag', '笔记类别']]
const TRY = ['鹅绒吊牌', '五条悟', '圣诞树']

export default async function library(el) {
  document.title = `影视库 · ${SITE_NAME}`
  const mode = getMode()
  const state = new URLSearchParams(location.search)
  state.delete('mode')
  let tab = state.get('tab') === 'pool' ? 'pool' : 'films'
  let data, poolData, turn = 0, player, gone = false
  put(el, html`<section class="cover vault"><img src="/img/archive.webp" alt=""><div class="band"><h1>影视库</h1><p class="lead">精析影片按画面搜，达标爆款池不漏好片。</p>
      <div class="pool-tabs" role="tablist" aria-label="浏览范围">
        <button type="button" role="tab" data-tab="films" aria-selected="${tab === 'films'}">精析影片</button>
        <button type="button" role="tab" data-tab="pool" aria-selected="${tab === 'pool'}">达标爆款池</button>
      </div>
      <form class="search" role="search"><label class="skip" for="lib-q">描述画面、情节或片名</label><input id="lib-q" type="search" maxlength="100" placeholder="比如：吊牌里的鹅绒、蓝天草原、圣诞树" value="${state.get('q') ?? ''}"><button class="btn main">搜索</button></form>
      <p class="chips">${TRY.map(t => html`<button type="button" data-try="${t}">${t}</button>`)}</p></div></section>
    <section class="band shelf"><aside class="filters" aria-label="筛选"></aside><div id="results" aria-live="polite"></div></section>
    <dialog class="peek" aria-label="画面预览"><div class="stage"></div><div class="peekbar"></div></dialog>`)
  const $ = s => el.querySelector(s), dialog = $('.peek')

  function syncChrome() {
    for (const b of el.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === tab)
    $('.search').hidden = tab === 'pool'
    $('.chips').hidden = tab === 'pool'
  }
  function filters() {
    if (tab === 'pool') {
      const ds = poolData.dates || []
      const ps = ['B站', 'YouTube', 'TikTok']
      const ss = Object.keys(SLOTS)
      put($('.filters'), html`
        ${ds.length ? html`<fieldset><legend>日期</legend>${ds.map(dt => html`<button type="button" data-k="date" data-v="${dt}" aria-pressed="${state.get('date') === dt}">${dt.slice(5)}</button>`)}</fieldset>` : ''}
        <fieldset><legend>平台</legend>${ps.map(v => html`<button type="button" data-k="platform" data-v="${v}" aria-pressed="${state.get('platform') === v}">${v}</button>`)}</fieldset>
        <fieldset><legend>时长</legend>${ss.map(v => html`<button type="button" data-k="slot" data-v="${v}" aria-pressed="${state.get('slot') === v}">${SLOTS[v]}</button>`)}</fieldset>
        ${(state.get('date') || state.get('platform') || state.get('slot')) && html`<button type="button" class="btn" data-clear>清除筛选</button>`}`)
      return
    }
    put($('.filters'), html`${GROUPS.map(([k, name, label = {}]) => { const items = Object.entries(data.facets[k]).sort((a, b) => b[1] - a[1])
      return items.length ? html`<fieldset><legend>${name}</legend>${items.map(([v, n]) => html`<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${state.get(k) === v}">${label[v] ?? v}<small>${n}</small></button>`)}</fieldset>` : '' })}
      ${[...state].filter(([k]) => k !== 'tab').length > 0 && html`<button type="button" class="btn" data-clear>清除全部条件</button>`}`)
  }
  function results() {
    if (tab === 'pool') {
      const items = poolData.items || []
      put($('#results'), html`
        <h2>达标爆款池（${items.length} 部）</h2>
        ${poolData.bar?.summary && html`<p class="pool-bar"><b>当前最低标准</b>：${poolData.bar.summary}（可随后续采集动态校准）</p>`}
        ${items.length ? html`<ol class="pool-list">${items.map(it => html`<li class="pool-row">
          <div class="pool-meta">
            <span class="pool-plat">${it.platform}</span>
            <span class="pool-slot">${SLOTS[it.slot] ?? it.slot} · ${length(it.duration)}</span>
            <span class="pool-date">${it.date}</span>
            ${(it.tags ?? []).map(t => html`<span class="pool-tag">${t}</span>`)}
          </div>
          <div class="pool-main">
            <strong><a href="${it.url}" target="_blank" rel="noopener">${it.title}</a></strong>
            <small>${it.author || '创作者'} · <b>${count(it.views)}</b> 播放 · 点赞率 <b>${it.like_rate}%</b> · 日均 <b>${count(it.heat)}</b></small>
          </div>
          <a class="btn pool-go" href="${it.url}" target="_blank" rel="noopener">原站看</a>
        </li>`)}</ol>` : html`<p class="sub">当前筛选下还没有达标未精析的视频。</p>`}`)
      return
    }
    const locked = data.films.filter(f => f.hidden), asked = state.get('q') || state.get('size') || state.get('move') || state.get('tag')
    put($('#results'), html`
      ${asked && html`<h2>找到的画面</h2>${data.moments.length ? html`<ol class="moments">${data.moments.map((m, i) => html`<li><button type="button" class="moment" data-m="${i}"><span class="still">${m.image ? html`<img src="${m.image}" alt="" loading="lazy">` : html`<i>没有截图</i>`}</span>
          <span class="mt"><b>${clock(m.t)}</b><span>${m.text || [SIZE[m.size], m.move].filter(Boolean).join('，')}</span><small>${m.video.title}　${[SIZE[m.size], m.move, ...(m.tags ?? [])].filter(Boolean).join('，')}　${m.by}记录</small></span></button></li>`)}</ol>`
        : html`<p class="sub">${locked.length ? '命中的画面都在你还没看的片子里，先去拍一遍再回来，或切回「直接看」模式。' : `没有找到这样的画面。库里现在有 ${data.total.moments} 条画面记录，公开的拉片笔记越多，能搜到的越多。`}</p>`}`}
      <h2>${asked ? '相关影片' : '全部影片'}</h2>${data.films.length ? html`<div class="posters">${data.films.map(f => html`<a class="poster ${f.revealed ? '' : 'blank'}" href="${filmHref(f.id, mode)}">${f.revealed ? html`<img src="${f.thumb}" alt="" loading="lazy"><strong>${f.short_title || f.title}</strong><small>${f.platform}，${length(f.duration)}，${count(f.likes)} 人圈选</small>`
          : html`<span><strong>${f.logline}</strong></span><small>${f.platform}，${length(f.duration)}${f.hidden ? `，有 ${f.hidden} 处画面命中` : '，还没看'}</small>`}</a>`)}</div>` : html`<p class="sub">没有符合条件的影片，去掉一两个条件试试。</p>`}`)
  }
  async function load() {
    const mine = ++turn
    syncChrome()
    const req = new URLSearchParams(state)
    if (tab === 'pool') req.set('tab', 'pool'); else req.delete('tab')
    history.replaceState(null, '', '/library' + ([...req].length ? '?' + req : ''))
    try {
      if (tab === 'pool') {
        const pq = new URLSearchParams()
        for (const k of ['date', 'platform', 'slot']) if (state.get(k)) pq.set(k, state.get(k))
        const d = await api('GET', '/pool' + ([...pq].length ? '?' + pq : ''))
        if (mine !== turn || gone) return
        poolData = d; filters(); results()
      } else {
        const apiReq = new URLSearchParams(state); apiReq.delete('tab'); apiReq.delete('date')
        if (mode === 'watch') apiReq.set('mode', 'watch')
        const d = await api('GET', '/library?' + apiReq)
        if (mine !== turn || gone) return
        data = d; filters(); results()
      }
    } catch (e) { toast(e.message) }
  }
  const set = (k, v) => { if (v) state.set(k, v); else state.delete(k); load() }
  const typed = debounce(() => set('q', $('#lib-q').value.trim()), 350)

  async function peek(m) {
    put($('.peekbar'), html`<p><b>${clock(m.t)}</b>　${m.text}</p><div class="acts"><a class="btn main" href="${filmHref(m.film, mode, { t: m.t })}">看整部</a>${m.note && html`<a class="btn" href="/note/${m.note}">看这份笔记</a>`}<button class="btn" type="button" data-close>关闭</button></div>`)
    const stage = dialog.querySelector('.stage'); stage.classList.toggle('tall', m.video.source.aspect === '9/16')
    put(stage, html`<img src="${m.video.thumb}" alt="">`); dialog.showModal()
    try { const p = await createPlayer(stage, m.video.source); if (gone || !dialog.open) return p.destroy(); player = p; p.seek(m.t); p.play() }
    catch (e) { if (!gone) put(stage, html`<img src="${m.video.thumb}" alt=""><p class="stagemsg">${e.message}${m.video.url && html`<a class="btn main" href="${m.video.url}" data-film-id="${m.video.id}" data-film-day="${m.video.date}" target="_blank" rel="noopener">到原站看</a>`}</p>`) }
  }
  dialog.addEventListener('close', () => { player?.destroy(); player = null; dialog.querySelector('.stage').replaceChildren() })
  el.onsubmit = e => { e.preventDefault(); typed.flush(); $('#results').scrollIntoView({ block: 'start' }) }
  el.oninput = e => { if (e.target.id === 'lib-q') typed() }
  el.onclick = e => {
    if (e.target === dialog) return dialog.close()
    const b = e.target.closest('button'); if (!b) return
    if (b.dataset.tab) { tab = b.dataset.tab; state.set('tab', tab); load() }
    else if (b.dataset.try) { $('#lib-q').value = b.dataset.try; set('q', b.dataset.try) }
    else if (b.dataset.k) set(b.dataset.k, state.get(b.dataset.k) === b.dataset.v ? '' : b.dataset.v)
    else if (b.dataset.m) peek(data.moments[b.dataset.m])
    else if ('clear' in b.dataset) { for (const k of [...state.keys()]) if (k !== 'tab') state.delete(k); $('#lib-q').value = ''; load() }
    else if ('close' in b.dataset) dialog.close()
  }
  await load()
  return () => { gone = true; if (dialog.open) dialog.close(); player?.destroy() }
}
