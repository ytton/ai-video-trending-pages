// 影厅光效: 竖屏两侧的剪影, 和银幕洒到座椅上的光。
// 嵌入的 YouTube 播放器读不到像素, 所以用 collector/shots.py 预先做好的"光影胶片"(每秒几格的小图拼成一张), 按播放时间取格。
const H = 100                     // 剪影画布的高, 宽随银幕比例
const LW = 96, LH = 54            // 光照画布, 与影厅图同比例
const SCREEN = { x: .252, y: .133, w: .497, h: .39 }   // 银幕在影厅图中的位置, 与 style.css 的 .screen 一致

const canvas = (cls, w, h) => { const c = document.createElement('canvas'); c.className = cls; c.width = w; c.height = h; c.setAttribute('aria-hidden', 'true'); return c }

/** room: .room 元素。返回 { attach(player), stop() } */
export function glow(room, { glow: g, thumb, source }) {
  const screen = room.querySelector('.screen'), side = canvas('shade', 226, H), light = canvas('', LW, LH), haze = canvas('haze', LW, LH)
  const lit = document.createElement('div'); lit.className = 'lit'
  const hall = room.querySelector('img').cloneNode(); lit.append(hall, light)
  screen.before(lit, haze); screen.prepend(side)
  const s = side.getContext('2d'), l = light.getContext('2d'), z = haze.getContext('2d')
  l.fillRect(0, 0, LW, LH)   // 图没到之前保持全黑, 否则透明的光照层会让影厅全亮
  const vw = H * (source.aspect === '9/16' ? 9 / 16 : 16 / 9)
  let W, pw, player, raf, last = -1, moved = 0, drawn = 0
  // 改画布尺寸会清空内容, 所以只在比例真的变了时改, 并让下一格整幅重画
  const fit = () => {
    const w = Math.round(H * screen.clientWidth / screen.clientHeight) || 226
    if (w !== W) { W = side.width = w; pw = Math.max(0, (W - vw) / 2); drawn = 0 }
  }
  const film = new Image(); film.src = g?.src ?? thumb

  /** 播放器大约每 1/4 秒才报一次时间, 中间按时钟补上。 */
  function now(at) {
    const t = player?.time() ?? 0
    if (t !== last) { last = t; moved = at }
    return player?.playing() ? t + Math.min(1, (at - moved) / 1000) : t
  }
  function frame(at) {
    raf = requestAnimationFrame(frame)
    if (!film.complete || !film.naturalWidth || document.hidden || at - drawn < 30) return   // 每秒画 30 次足够
    const k = g ? Math.max(0, Math.min(g.n - 1, Math.floor(now(at) * g.fps))) : 0
    // 没有光影胶片时用封面图, 只取中间与影片同比例的一块 (竖屏封面两边是黑的)
    const th = g?.h ?? film.naturalHeight, tw = g?.w ?? Math.min(film.naturalWidth, th * vw / H), sx = g ? k % g.cols * tw : (film.naturalWidth - tw) / 2, sy = g ? Math.floor(k / g.cols) * th : 0
    // 每次只盖上一部分新画面, 切镜头时约 0.3 秒化过去, 不会闪; 按时间算, 卡顿时也跟得上
    const a = drawn ? 1 - Math.exp((drawn - at) / 120) : 1; drawn = at
    const part = Math.min(1, pw / vw) * tw, zoom = pw > vw ? 1.2 : 1, ph = th / zoom, py = sy + (th - ph) * .3   // 竖屏放大一点, 人不至于拉得太宽
    s.globalAlpha = a
    if (pw) {
      s.save(); s.translate(pw, 0); s.scale(-1, 1); s.drawImage(film, sx, py, part, ph, 0, 0, pw + .5, H); s.restore()
      s.save(); s.translate(W, 0); s.scale(-1, 1); s.drawImage(film, sx + tw - part, py, part, ph, 0, 0, pw + .5, H); s.restore()
    }
    // 光: 以银幕为光源向外一层层放大变暗, 下方是翻转的倒影, 越远越宽
    const X = SCREEN.x * LW, Y = SCREEN.y * LH, SW = SCREEN.w * LW, SH = SCREEN.h * LH, B = Y + SH, cx = X + SW / 2
    const src = vw / H * SH
    for (const c of [l, z]) {
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = a; c.fillStyle = '#000'; c.fillRect(0, 0, LW, LH)
      c.globalCompositeOperation = 'lighter'
      for (const [w, h, o] of [[1.15, .5, .5], [1.9, .95, .42], [3.1, 1.5, .3]]) {
        const ww = Math.max(src, SW * .55) * w
        c.globalAlpha = a * o
        c.save(); c.translate(0, B); c.scale(1, -1); c.drawImage(film, sx, sy, tw, th, cx - ww / 2, -SH * h, ww, SH * h); c.restore()
      }
      c.globalAlpha = a * .3; c.drawImage(film, sx, sy, tw, th, cx - SW * .95, Y - SH * .3, SW * 1.9, SH * 1.3)
    }
  }
  const watch = new ResizeObserver(fit); watch.observe(screen)
  fit(); raf = requestAnimationFrame(frame)
  return { attach: p => { player = p }, stop: () => { cancelAnimationFrame(raf); watch.disconnect() } }
}
