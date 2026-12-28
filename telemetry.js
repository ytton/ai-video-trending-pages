// 轻量无感点击/喜欢上报（仅在部署到 Cloudflare Pages Functions + D1 后生效；本地静态预览自动静默跳过）
(() => {
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname)
  const getVisitor = () => {
    try {
      let id = localStorage.getItem('td.vid')
      if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('td.vid', id) }
      return id
    } catch { return 'anon' }
  }
  // 统一使用北京时间 (UTC+8)，避免早上 8 点前记到前一天
  const beijingToday = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)

  window.tdTrack = async (action, filmId, day) => {
    if (isLocal || !filmId) return null
    const id = String(filmId).trim()
    if (!id || /^https?:\/\//i.test(id)) return null
    const payload = JSON.stringify({
      action,
      film_id: id,
      day: (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) ? day : beijingToday(),
      visitor: getVisitor(),
    })
    try {
      if (action === 'vote' || action === 'unvote') {
        const r = await fetch('/api/event', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: payload,
          keepalive: true,
        })
        return r.ok ? await r.json() : null
      }
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/event', new Blob([payload], { type: 'application/json' }))
        return { ok: true }
      }
      await fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload, keepalive: true }).catch(() => {})
      return { ok: true }
    } catch { return null }
  }

  window.tdFetchStats = async (fromOrOpts, to) => {
    if (isLocal) return null
    try {
      const q = new URLSearchParams()
      if (fromOrOpts && typeof fromOrOpts === 'object') {
        if (fromOrOpts.all) q.set('all', '1')
        if (fromOrOpts.from) q.set('from', fromOrOpts.from)
        if (fromOrOpts.to) q.set('to', fromOrOpts.to)
      } else {
        if (fromOrOpts) q.set('from', fromOrOpts)
        if (to) q.set('to', to)
      }
      const r = await fetch(`/api/stats?${q}`, { cache: 'no-store' })
      return r.ok ? await r.json() : null
    } catch { return null }
  }

  // 自动拦截带 data-film-id 的外链原站点击，统一上报真实 film_id 与影片日期，避免把同一部片拆成网址和 id 两条
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a) return
    const href = a.getAttribute('href') || ''
    if (/bilibili\.com\/video\/|youtube\.com\/watch|youtu\.be\/|tiktok\.com\/.*\/video\/|douyin\.com\/video\/|xiaohongshu\.com\/explore\//.test(href)) {
      const id = a.dataset.filmId || (/^\/film\/([\w-]+)/.exec(location.pathname)?.[1] ?? '')
      if (!id) return
      window.tdTrack('click', id, a.dataset.filmDay)
    }
  }, { capture: true })
})()
