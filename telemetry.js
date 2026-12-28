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
  const today = () => new Date().toISOString().slice(0, 10)

  window.tdTrack = (action, filmId, day) => {
    if (isLocal || !filmId) return
    const payload = JSON.stringify({ action, film_id: String(filmId), day: day || today(), visitor: getVisitor() })
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/event', new Blob([payload], { type: 'application/json' }))
      } else {
        fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload, keepalive: true }).catch(() => {})
      }
    } catch {}
  }

  window.tdFetchStats = async (from, to) => {
    if (isLocal) return null
    try {
      const q = new URLSearchParams()
      if (from) q.set('from', from)
      if (to) q.set('to', to)
      const r = await fetch(`/api/stats?${q}`)
      return r.ok ? await r.json() : null
    } catch { return null }
  }

  // 自动拦截带原站视频链接的外链点击（B站 / YouTube / TikTok / 抖音 / 小红书）
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a) return
    const href = a.getAttribute('href') || ''
    if (/bilibili\.com\/video\/|youtube\.com\/watch|youtu\.be\/|tiktok\.com\/.*\/video\/|douyin\.com\/video\/|xiaohongshu\.com\/explore\//.test(href)) {
      const id = a.dataset.filmId || href
      window.tdTrack('click', id)
    }
  }, { capture: true })
})()
