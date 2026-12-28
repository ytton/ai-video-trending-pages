import { html, length, SLOTS, ring } from './lib.js'
/** 放映厅: 银幕内容按图中银幕的位置叠放, 几何参数在 style.css 的 .hall 里。 */
export const hall = (screen, house, cls = '') => html`<section class="hall ${cls}"><div class="room"><img src="/img/hall.webp" alt=""><div class="screen">${screen}</div></div><div class="house">${house}</div></section>`

const NUM = '一二三四五六七八九十'
export const hallName = i => `${i < 10 ? NUM[i] : i + 1}号厅`
export const ticketBody = (f, i) => html`<span class="stub">${hallName(i)}</span><span class="tk"><b>${SLOTS[f.slot]}</b><small>${f.platform}，${length(f.duration)}</small>
  <small class="${f.liked ? 'on' : ''}">${f.revealed ? html`<span class="circled">${ring}${f.liked ? '已圈选' : '看过了'}</span>` : '还没看'}</small></span>`

/** 红蜡笔"正"字计票, 最多画 6 个字, 准确数字始终写在旁边。 */
const STROKES = ['M4 5C12 4 22 5 29 4', 'M17 5C16 13 17 21 16 29', 'M17 16C21 15 25 16 28 15', 'M8 15C7 20 8 25 7 29', 'M2 30C11 28 22 30 31 28']
export const tally = n => html`<span class="tallies" aria-hidden="true">${Array.from({ length: Math.min(6, Math.ceil(n / 5)) }, (_, i) => html`<svg viewBox="0 0 34 34">${STROKES.slice(0, Math.min(5, n - i * 5)).map(d => html`<path d="${d}"/>`)}</svg>`)}</span>`

/** 老电影片头倒计时, 结束后 resolve。 */
export async function leader(screen) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  screen.innerHTML = '<div class="leader" role="timer" aria-label="影片即将开始"><i></i><b></b></div>'
  for (const n of [3, 2, 1]) {
    screen.querySelector('b').textContent = n
    const i = screen.querySelector('i'); i.style.animation = 'none'; void i.offsetWidth; i.style.animation = ''
    await new Promise(r => setTimeout(r, 800))
  }
}
