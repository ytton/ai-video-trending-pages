// 原生站内「反馈 / 推片」小浮窗（直连 Cloudflare Pages /api/feedback，零外链跳转）
(() => {
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname)
  const getVisitor = () => {
    try { return localStorage.getItem('td.vid') || 'anon' } catch { return 'anon' }
  }

  const style = document.createElement('style')
  style.textContent = `
    .tdf-fab{position:fixed;right:18px;bottom:18px;z-index:90;display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,235,215,.22);background:rgba(20,16,18,.92);color:#f6ebe2;font:500 13px/1 "Microsoft YaHei UI",system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35);backdrop-filter:blur(8px);transition:transform .14s,border-color .14s}
    @media(max-width:700px){.tdf-fab{bottom:70px;right:12px;height:34px;padding:0 12px;font-size:12px}}
    .tdf-fab:hover{transform:translateY(-1px);border-color:rgba(229,169,59,.6)}
    .tdf-mask{position:fixed;inset:0;z-index:120;background:rgba(0,0,0,.48);display:flex;align-items:flex-end;justify-content:flex-end;padding:20px}
    .tdf-box{width:min(360px,calc(100vw - 32px));background:#171315;color:#f5ebe2;border:1px solid rgba(255,235,215,.16);border-radius:14px;padding:16px;box-shadow:0 18px 48px rgba(0,0,0,.6);font:13px/1.5 "Microsoft YaHei UI",system-ui,sans-serif}
    .tdf-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
    .tdf-head strong{font-size:15px}
    .tdf-x{border:0;background:none;color:#b8a79c;font-size:18px;cursor:pointer;line-height:1;padding:2px 6px}
    .tdf-kinds{display:flex;gap:6px;margin-bottom:10px}
    .tdf-kinds button{flex:1;height:30px;border-radius:8px;border:1px solid rgba(255,235,215,.14);background:#0f0c0e;color:#c7b8ae;font:inherit;font-size:12px;cursor:pointer}
    .tdf-kinds button.on{border-color:#d93a3e;background:rgba(217,58,62,.18);color:#fff;font-weight:600}
    .tdf-box textarea,.tdf-box input{width:100%;box-sizing:border-box;border:1px solid rgba(255,235,215,.16);border-radius:9px;background:#0e0b0c;color:#f5ebe2;padding:8px 10px;font:inherit;outline:none;margin-bottom:8px}
    .tdf-box textarea:focus,.tdf-box input:focus{border-color:#e5a93b}
    .tdf-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px}
    .tdf-msg{font-size:12px;color:#e5a93b}
    .tdf-submit{height:32px;padding:0 16px;border:0;border-radius:8px;background:#d93a3e;color:#fff;font:600 13px/1 inherit;cursor:pointer}
    .tdf-submit:disabled{opacity:.55;cursor:not-allowed}
  `
  document.head.append(style)

  const fab = document.createElement('button')
  fab.type = 'button'
  fab.className = 'tdf-fab'
  fab.innerHTML = '<span>反馈 / 推片</span>'
  document.body.append(fab)

  let mask = null
  const close = () => { mask?.remove(); mask = null }

  const open = () => {
    if (mask) return close()
    let kind = 'suggest'
    mask = document.createElement('div')
    mask.className = 'tdf-mask'
    mask.innerHTML = `
      <div class="tdf-box" role="dialog" aria-label="网站反馈">
        <div class="tdf-head">
          <strong>网站反馈 / 顺手推片</strong>
          <button type="button" class="tdf-x" aria-label="关闭">×</button>
        </div>
        <div class="tdf-kinds">
          <button type="button" data-k="suggest" class="on">功能建议</button>
          <button type="button" data-k="bug">问题报错</button>
          <button type="button" data-k="submit">顺手推片</button>
        </div>
        <textarea rows="3" maxlength="1000" placeholder="想吐槽网站、提建议，或贴一个你觉得很爆的 AI 视频链接…"></textarea>
        <input type="text" maxlength="120" placeholder="昵称或联系方式（选填）" />
        <div class="tdf-foot">
          <span class="tdf-msg"></span>
          <button type="button" class="tdf-submit">发送</button>
        </div>
      </div>`
    document.body.append(mask)

    const msg = mask.querySelector('.tdf-msg')
    const ta = mask.querySelector('textarea')
    const contact = mask.querySelector('input')
    const submit = mask.querySelector('.tdf-submit')

    mask.addEventListener('click', (e) => { if (e.target === mask) close() })
    mask.querySelector('.tdf-x').addEventListener('click', close)
    mask.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
      kind = b.dataset.k
      mask.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x === b))
      ta.placeholder = kind === 'submit'
        ? '粘贴 B站 / 抖音 / 小红书 / YouTube 爆款 AI 视频链接…'
        : kind === 'bug'
        ? '说说哪个页面、什么问题…'
        : '想吐槽网站或建议什么功能…'
    }))

    submit.addEventListener('click', async () => {
      const content = ta.value.trim()
      if (content.length < 2) { msg.textContent = '请至少写 2 个字'; return }
      submit.disabled = true
      msg.textContent = '发送中…'
      if (isLocal) {
        msg.textContent = '本地预览模式（上线 CF Pages 后入库）'
        setTimeout(close, 1200)
        return
      }
      try {
        const r = await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ kind, content, contact: contact.value.trim(), page_url: location.href, visitor: getVisitor() }),
        })
        const data = await r.json().catch(() => ({}))
        if (r.ok && data.ok) {
          msg.textContent = '收到啦，感谢反馈！'
          setTimeout(close, 1000)
        } else {
          msg.textContent = data.error || '发送失败，请稍后重试'
          submit.disabled = false
        }
      } catch {
        msg.textContent = '网络出错，请稍后重试'
        submit.disabled = false
      }
    })
    setTimeout(() => ta.focus(), 20)
  }

  fab.addEventListener('click', open)
})()
