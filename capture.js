// 截取画面。本地视频直接取帧; 站外播放器跨域取不到像素, 改用"共享此标签页"再裁到播放器区域, 每次打开页面只需授权一次。
const MAX_WIDTH = 1280
let stream, screen, target

function toBlob(src, sx, sy, sw, sh) {
  const k = Math.min(1, MAX_WIDTH / sw), c = document.createElement('canvas')
  c.width = Math.round(sw * k); c.height = Math.round(sh * k)
  c.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height)
  return new Promise((ok, fail) => c.toBlob(b => b ? ok(b) : fail(new Error('截图失败')), 'image/webp', .85))
}
const nextFrame = v => new Promise(ok => { const t = setTimeout(ok, 350); v.requestVideoFrameCallback?.(() => { clearTimeout(t); ok() }) })

export const canShare = () => !!navigator.mediaDevices?.getDisplayMedia && 'CropTarget' in window
export const sharing = () => stream?.getVideoTracks()[0]?.readyState === 'live'

export async function grab(stage, player) {
  if (player?.video) { const v = player.video; return toBlob(v, 0, 0, v.videoWidth, v.videoHeight) }
  if (!canShare()) throw new Error('这个浏览器不能一键截图，请截图后粘贴，或点"加图"选图片')
  if (!sharing()) {
    let s
    try { s = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' }) }
    catch { throw new Error('没有获得授权，这条先不带图。也可以粘贴截图，或点"加图"选图片') }
    try { await s.getVideoTracks()[0].cropTo(await CropTarget.fromElement(stage)) }
    catch { s.getTracks().forEach(t => t.stop()); throw new Error('请在弹窗里选择"此标签页"') }
    stream = s; target = stage
    screen = Object.assign(document.createElement('video'), { muted: true, srcObject: s })
    await screen.play()
    await nextFrame(screen)
  } else if (target !== stage) { await stream.getVideoTracks()[0].cropTo(await CropTarget.fromElement(stage)); target = stage }
  await nextFrame(screen)
  return toBlob(screen, 0, 0, screen.videoWidth, screen.videoHeight)
}
export function stop() { stream?.getTracks().forEach(t => t.stop()); stream = screen = target = null }

/** 粘贴或拖入的图片可能很大, 统一缩小再上传。 */
export async function shrink(file) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('这不是能识别的图片') })
  return toBlob(img, 0, 0, img.width, img.height)
}
