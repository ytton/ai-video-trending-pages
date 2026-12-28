import { html, put } from './lib.js'
import home from './views/home.js'
import film from './views/film.js'
import notebook from './views/notebook.js'
import week from './views/week.js'
import me from './views/me.js'
import guide from './views/guide.js'
import library from './views/library.js'

const routes = [
  [/^\/$/, home, 'home'], [/^\/day\/([\d-]+)$/, home, 'home'], [/^\/film\/([\w-]+)$/, film, 'home'],
  [/^\/film\/([\w-]+)\/notes$/, (el, [id]) => notebook(el, { film: id }), 'home'],
  [/^\/note\/([\w-]+)$/, (el, [id]) => notebook(el, { id }), 'home'],
  [/^\/week(?:\/(\d{4}-W\d\d))?$/, week, 'week'], [/^\/me$/, me, 'me'],
  [/^\/guide$/, guide, 'guide'], [/^\/library$/, library, 'library'],
]
const main = document.getElementById('main')
let cleanup = null, turn = 0

async function show() {
  const mine = ++turn
  cleanup?.(); cleanup = null
  const hit = routes.map(([re, view, nav]) => [re.exec(location.pathname), view, nav]).find(r => r[0])
  for (const a of document.querySelectorAll('[data-nav]')) a.toggleAttribute('aria-current', a.dataset.nav === hit?.[2])
  // 每个页面渲染到自己的容器, 慢请求回来时不会盖掉新页面
  const el = document.createElement('div')
  main.replaceChildren(el)
  try {
    if (!hit) throw Object.assign(new Error('没有这个页面'), { status: 404 })
    const done = await hit[1](el, hit[0].slice(1))
    if (mine === turn) cleanup = done; else done?.()
  } catch (e) {
    if (!e.status) console.error(e)
    put(el, html`<section class="band empty"><h1>${e.message}</h1><p><a class="btn" href="/">回到每日</a></p></section>`)
  }
}
export function go(url) { history.pushState(null, '', url); scrollTo(0, 0); show() }

document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="/"]')
  if (!a || a.target || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return
  e.preventDefault(); go(a.getAttribute('href'))
})
addEventListener('popstate', show)
show()
