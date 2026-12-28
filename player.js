// 统一的播放器接口: { time() 秒或 null, seek(t), play(), pause(), playing(), rate(r), video 原生 <video> 或 null, destroy() }
let ytReady
const loadYouTube = () => ytReady ??= new Promise((ok, fail) => {
  window.onYouTubeIframeAPIReady = () => ok(window.YT)
  const s = document.createElement('script')
  s.src = 'https://www.youtube.com/iframe_api'
  s.onerror = () => { ytReady = null; s.remove(); fail(new Error('YouTube 播放器加载不了，可能是网络限制')) }
  document.head.append(s)
})

export async function createPlayer(stage, source) {
  if (source.kind === 'youtube') return youtube(stage, source)
  if (source.kind === 'bilibili') return bilibili(stage, source)
  // 站内短片整段取回再播: 不是所有静态托管都支持分段读取, 不支持时拖动会跳回开头
  if (!source.src.startsWith('/')) return native(stage, source.src)
  const r = await fetch(source.src).catch(() => null)
  if (!r?.ok) throw new Error('短片加载失败，请刷新重试')
  const url = URL.createObjectURL(await r.blob()), p = await native(stage, url), destroy = p.destroy
  return { ...p, destroy() { destroy(); URL.revokeObjectURL(url) } }
}

async function youtube(stage, { id }) {
  const YT = await loadYouTube()
  const slot = document.createElement('div')
  stage.replaceChildren(slot)
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error('播放器没有响应，请到原站观看')), 15000)
    const p = new YT.Player(slot, {
      videoId: id, host: 'https://www.youtube-nocookie.com',
      playerVars: { playsinline: 1, rel: 0, origin: location.origin },
      events: {
        onReady: () => { clearTimeout(timer); ok({ video: null, time: () => p.getCurrentTime(), seek: t => p.seekTo(t, true), play: () => p.playVideo(), pause: () => p.pauseVideo(),
          playing: () => p.getPlayerState() === 1, rate: r => p.setPlaybackRate(r), mute: () => p.mute(), destroy: () => p.destroy() }) },
        onError: e => { clearTimeout(timer); fail(new Error([101, 150].includes(e.data) ? '作者不允许站外播放，请到原站观看' : '这个视频放不了，请到原站观看')) },
      },
    })
  })
}

// B站外链播放器没有公开的进度接口: 能跳转(重新加载), 读不到当前时间, 时间码由用户手填。
function bilibili(stage, { id }) {
  const f = document.createElement('iframe')
  f.allow = 'autoplay; fullscreen'; f.title = 'B站播放器'
  const load = (t, auto) => { f.src = `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(id)}&t=${Math.floor(t)}&autoplay=${auto}&danmaku=0` }
  load(0, 0); stage.replaceChildren(f)
  return { video: null, time: () => null, seek: t => load(t, 1), play() {}, pause() {}, playing: () => false, rate() {}, destroy: () => f.remove(), limited: true }
}

function native(stage, src) {
  const v = document.createElement('video')
  Object.assign(v, { src, controls: true, playsInline: true, preload: 'auto' })
  stage.replaceChildren(v)
  return new Promise((ok, fail) => {
    v.onerror = () => fail(new Error('浏览器放不了这个文件，换成 MP4 或 WebM 试试'))
    v.onloadeddata = () => ok({ video: v, time: () => v.currentTime, seek: t => { v.currentTime = t }, play: () => v.play(), pause: () => v.pause(),
      playing: () => !v.paused, rate: r => { v.playbackRate = r }, destroy: () => { v.pause(); v.removeAttribute('src'); v.load() }, duration: v.duration })
  })
}
