// DSH 在桌面端和 Web 端提供同一个 React 模块与设置页插槽。
window.__ModuleLoader__.load({
  id: '@local/dsh-api-switch',
  factory(require) {
    const { createElement: h, useState, useEffect, useRef } = require('react')
    const protocols = {
      'openai-completions': 'OpenAI Chat Completions',
      'openai-responses': 'OpenAI Responses',
      'anthropic-messages': 'Anthropic Messages',
      'google-generative-ai': 'Gemini API',
    }
    const balances = { auto: '自动识别', new: 'New API', one: 'One API', deepseek: 'DeepSeek', off: '不查询' }
    const css = `
.asw {
  --ink:var(--dsw-alias-label-primary); --muted:var(--dsw-alias-label-secondary);
  --edge:var(--dsw-alias-settings-card-stroke); --line:color-mix(in srgb,var(--ink) 8%,transparent);
  --panel:var(--dsw-alias-bg-module-platform); --hover:var(--dsw-alias-interactive-bg-hover);
  --accent:color-mix(in srgb,var(--dsw-alias-link) 85%,var(--ink));
  --hint:color-mix(in srgb,var(--dsw-alias-link) 8%,transparent);
  --alert:color-mix(in srgb,#ec4955 72%,var(--ink));
  --success:color-mix(in srgb,#0cab77 68%,var(--ink));
  --amber:color-mix(in srgb,#ea9218 62%,var(--ink));
  font:inherit; font-size:13px; line-height:1.5; color:var(--ink); display:flex; flex-direction:column;
  gap:12px; max-width:720px; min-width:0; overflow-wrap:anywhere; container-type:inline-size
}
.asw svg { flex:none }
.asw .with-icon,.asw .caption { display:inline-flex; gap:6px; align-items:center }
.asw .caption { gap:10px }
.asw .caption small { font-variant-numeric:tabular-nums }
.asw .stats { display:grid; grid-template-columns:repeat(5,1fr); border-radius:12px; border:1px solid var(--line); padding:5px; gap:3px; background:var(--dsw-alias-settings-card-fill) }
.asw .stats button { display:flex; align-items:center; justify-content:center; gap:9px; height:56px; border:0; padding:5px 0; border-radius:8px }
.asw .stats button[aria-pressed=true] { background:color-mix(in srgb,var(--tone) 8%,transparent) }
.asw .stats button:hover { background:color-mix(in srgb,var(--tone) 12%,transparent) }
.asw .stat-icon { display:grid; place-items:center; width:30px; height:30px; border-radius:10px; background:color-mix(in srgb,var(--tone) 11%,transparent); color:var(--tone) }
.asw .metric { display:flex; flex-direction:column; gap:1px; color:var(--muted); font-size:11px; line-height:15px; text-align:left }
.asw .metric b { font-size:18px; line-height:22px; color:var(--ink); font-weight:600; font-variant-numeric:tabular-nums }
.asw .all,.asw .current { --tone:var(--accent) }
.asw .good { --tone:var(--success) }
.asw .bad { --tone:var(--alert) }
.asw .empty-quota,.asw .limited { --tone:var(--amber) }
.asw .off,.asw .idle { --tone:var(--muted) }
.asw * { box-sizing:border-box }
.asw h2,.asw h3,.asw p { margin:0 }
.asw h2 { font-size:16px; font-weight:550 }
.asw h3 { font-size:14px; font-weight:550 }
.asw .sub,.asw small,.asw .position { font-size:12px; color:var(--muted) }
.asw .bar { display:flex; align-items:center; flex-wrap:wrap; gap:6px }
.asw .flex { flex:1; min-width:0 }
.asw .split { justify-content:space-between }
.asw .card { padding:12px; border:1px solid var(--edge); border-radius:12px; background:var(--dsw-alias-settings-card-fill); display:flex; flex-direction:column; gap:10px }
.asw button,.asw select,.asw input { font:inherit; font-size:12px; color:inherit; border:1px solid var(--edge); background:var(--panel); border-radius:7px; box-shadow:none; margin:0; padding:5px 8px; min-width:0; height:30px }
.asw button,.asw select,.asw input[type=checkbox] { cursor:pointer }
.asw button { background:transparent; line-height:18px; white-space:nowrap }
.asw button:hover:not(:disabled) { background:var(--hover) }
.asw button:disabled { opacity:.46; cursor:default }
.asw :is(input,select,button):focus-visible { outline:2px solid var(--accent); outline-offset:1px }
.asw input[type=checkbox] { appearance:auto; height:14px; width:14px; padding:0; accent-color:var(--accent); border-radius:4px; justify-self:center; flex:none }
.asw button.primary { background:var(--dsw-alias-button-primary-fill); border-color:transparent; color:var(--dsw-alias-label-primary-foreground) }
.asw button.primary:hover:not(:disabled) { background:var(--dsw-alias-button-primary-hover) }
.asw button.flat { border-color:transparent; padding-inline:5px }
.asw button.danger,.asw .error { color:var(--alert) }
.asw .ok { color:var(--success) }
.asw .link { color:var(--accent) }
.asw .form { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr)); gap:12px }
.asw .field { display:flex; flex-direction:column; gap:4px; min-width:0 }
.asw .wide { grid-column:1/-1 }
.asw .proxy-form { display:grid; gap:9px; padding:10px 12px; border-radius:10px; background:color-mix(in srgb,var(--accent) 5%,transparent) }
.asw .proxy-form .form { gap:8px }
.asw .proxy-form select { min-width:144px }
.asw .proxy-mark { display:inline-flex; flex:none; align-items:center }
.asw .name .proxy-mark svg { color:var(--accent) }
.asw .empty { align-items:center; text-align:center; padding:30px 12px }
.asw summary { cursor:pointer; font-weight:500 }
.asw details p { margin-top:6px; font-size:12px }
.asw progress { width:100%; height:4px; accent-color:var(--accent) }
.asw time { flex:none; white-space:nowrap; font-variant-numeric:tabular-nums; color:var(--muted); margin-right:10px }
.asw .search-box { flex:1; min-width:145px; position:relative; display:flex; align-items:center; color:var(--muted) }
.asw .search-box svg { position:absolute; left:9px; pointer-events:none }
.asw input.search { width:100%; padding-left:30px; color:var(--ink) }
.asw .tools { gap:7px }
.asw .tools :is(input,select,button) { height:32px; border-radius:8px; background:transparent; border-color:var(--line) }
.asw .tools button.selected { background:var(--hint); color:var(--accent); border-color:transparent }
.asw .table { border:1px solid var(--line); border-radius:12px; overflow:hidden; font-size:12px; font-variant-numeric:tabular-nums; background:var(--dsw-alias-settings-card-fill) }
.asw .scroll { max-height:clamp(190px,calc(100dvh - 510px),490px); overflow:auto; scrollbar-width:thin; scroll-padding:38px 0 4px }
.asw .tr {
  display:grid; grid-template-columns:var(--pick, ) 24px [main] minmax(0,1fr) 108px 78px 30px;
  align-items:center; column-gap:7px; grid-template-rows:36px; padding:0 10px;
  box-shadow:inset 0 -1px var(--line)
}
.asw .batch-mode { --pick:17px }
.asw .th { background:color-mix(in srgb,var(--ink) 3%,transparent); color:var(--muted); grid-template-rows:32px; font-size:11px }
.asw .th .heading { display:flex; align-items:center; justify-content:space-between }
.asw .tr .locate { font-size:11px; gap:4px; color:var(--accent); padding:0 5px }
.asw .tr:not(.th):hover { background:var(--hover) }
.asw .tr.active { background:var(--hint); box-shadow:inset 3px 0 var(--accent),inset 0 -1px var(--line) }
.asw .site.open > .tr { position:sticky; top:0; z-index:1; background:var(--panel) }
.asw .site.open > .tr.active { background:linear-gradient(var(--hint),var(--hint)),var(--panel) }
.asw .site.open > .tr .name { color:var(--accent) }
.asw .child { background:color-mix(in srgb,var(--ink) 1.7%,transparent) }
.asw .clip { white-space:nowrap; text-overflow:ellipsis; overflow:hidden; min-width:0 }
.asw .position { text-align:center; font-size:11px; color:color-mix(in srgb,var(--muted) 85%,transparent) }
.asw .tr button { border:0; display:flex; align-items:center; height:26px; padding:0 3px; gap:7px; text-align:left; font-weight:500; font-size:13px }
.asw .tr button.name { width:100%; background:transparent }
.asw .tr button.more { justify-content:center; font-size:17px; letter-spacing:1px; color:var(--muted) }
.asw .tr button[aria-expanded=true].more { color:var(--accent); background:var(--hint) }
.asw .tr button.key { padding-left:23px; font-size:12px; font-weight:400 }
.asw .key b { font-weight:500; flex:none }
.asw .key .model { color:var(--muted) }
.asw .name svg { color:var(--muted) }
.asw .mid { text-align:center; justify-self:center; max-width:100% }
.asw .amount { text-align:right; font-size:12px; padding-right:5px }
.asw .quantity { color:var(--muted) }
.asw .state { display:inline-flex; align-items:center; gap:5px; justify-self:center; font-size:11px; white-space:nowrap; color:var(--tone); background:color-mix(in srgb,var(--tone) 10%,transparent); padding:2px 8px; line-height:16px; border-radius:6px; font-weight:500 }
.asw .state:before { content:""; width:5px; height:5px; background:currentColor; border-radius:50% }
.asw .state.idle { background:transparent }
.asw .state.off { opacity:.78 }
.asw .tr button.reason { grid-column:main/-1; align-items:baseline; color:var(--alert); padding:0 7px 4px 23px; margin-top:-4px; font-size:12px; line-height:17px; height:auto; min-height:22px; font-weight:400; gap:6px }
.asw .tr button.reason.empty-quota,.asw .tr button.reason.limited { color:var(--amber) }
.asw .tr button.reason:hover { background:transparent }
.asw .tr button.reason:hover span { text-decoration:underline; text-underline-offset:2px }
.asw .reason .body { flex:1; min-width:0; white-space:normal }
.asw .reason time { font-size:11px; color:var(--muted); margin:0 }
.asw .reason svg { align-self:center }
.asw .reason b { flex:none; font-weight:550 }
.asw .timeline { padding-bottom:4px }
.asw .timeline summary { padding-right:9px; display:flex; gap:7px; align-items:center; font-size:12px; list-style:none }
.asw .timeline summary::-webkit-details-marker { display:none }
.asw .timeline summary svg:last-child { margin-left:auto }
.asw .timeline[open] summary svg:last-child { transform:rotate(180deg) }
.asw .timeline ol { margin:10px 0 0 7px; padding:0; list-style:none; font-size:12px }
.asw .timeline li { position:relative; display:flex; align-items:baseline; padding:4px 5px 4px 16px; border-left:1px solid var(--edge) }
.asw .timeline li:before { position:absolute; content:""; background:var(--accent); top:10px; left:-4px; width:7px; height:7px; border-radius:50% }
.asw .timeline li:first-child:before { box-shadow:0 0 0 3px var(--hint) }
.asw .actions,.asw .batch { padding:7px 10px; background:var(--panel); display:flex; flex-direction:column; gap:6px; border-top:1px solid var(--edge) }
.asw .batch { border-radius:9px; border:1px solid var(--edge); background:var(--hint) }
.asw .actions button,.asw .batch button,.asw .pager button,.asw .pager select { height:26px; padding:2px 7px; font-size:12px }
.asw .actions input[type=number],.asw .pager input { width:54px; height:26px; text-align:center; padding:1px 4px }
.asw .pager { display:flex; gap:6px; align-items:center; justify-content:flex-end; padding:6px 9px; border-top:1px solid var(--edge); color:var(--muted); font-size:12px; flex-wrap:wrap }
.asw .pager.inner { background:var(--panel) }
.asw .warn { border-color:var(--alert) }

/* 列表、分页、表单使用同一套箭头。选择框保留原生的键盘和菜单行为。 */
.asw .select-box { position:relative; display:inline-flex; align-items:center; min-width:0; max-width:100% }
.asw .select-box select,.asw .select-box .model-trigger { appearance:none; width:100%; padding-inline:10px 31px; text-align:left; text-overflow:ellipsis; overflow:hidden }
.asw .select-box > svg { position:absolute; right:9px; color:var(--muted); pointer-events:none }
.asw .select-box:focus-within > svg { color:var(--accent) }
.asw .fold { border:1px solid var(--edge); border-radius:8px; min-width:0; overflow:hidden }
.asw .fold summary { display:flex; align-items:center; gap:6px; list-style:none; padding:8px 9px 8px 10px; font-size:12px; user-select:none }
.asw .fold summary:hover { background:var(--hover) }
.asw .fold summary::-webkit-details-marker { display:none }
.asw .fold summary small { font-weight:400 }
.asw .fold summary .summary-value { margin-left:auto; min-width:0; max-width:55%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.asw .fold summary > svg { color:var(--muted) }
.asw .fold[open] summary > svg:last-child,.asw .model-trigger[aria-expanded=true] + svg { transform:rotate(180deg) }
.asw .fold > .form { padding:4px 10px 10px }
.asw .fold .proxy-form { border-radius:0; background:var(--panel); padding:10px }
.asw .editor { gap:9px }
.asw .editor .form { gap:8px 12px }
.asw .params > summary .summary-value { max-width:none; font-size:11px; font-variant-numeric:tabular-nums }
.asw .params .summary-value span + span::before { content:' · '; color:var(--muted) }
.asw .params[open] summary { background:var(--hint); margin-bottom:6px }
.asw .params .form { grid-template-columns:repeat(2,minmax(0,1fr)) }
.asw .params .field small { font-size:11px }
.asw .params .note { padding:0 10px 9px; font-size:11px; color:var(--muted) }
.asw .params .note button { padding:0; height:auto; border:0; font-size:11px }
.asw .params input::placeholder { color:var(--muted); opacity:1 }
.asw .params .field :is(input,select) { font-variant-numeric:tabular-nums }
.asw .limits-list { margin-top:10px; font-size:12px }
.asw .limits-list .limits-scroll { max-height:188px; overflow:auto; scrollbar-width:thin }
.asw .limits-list table { width:100%; border-collapse:collapse; font-size:11px; line-height:1.5; font-variant-numeric:tabular-nums }
.asw .limits-list :is(th,td) { text-align:right; padding:5px 8px; border-top:1px solid var(--line); white-space:nowrap }
.asw .limits-list th { color:var(--muted); font-weight:500; position:sticky; top:0; background:var(--panel) }
.asw .limits-list :is(th,td):first-child { text-align:left; max-width:155px; text-overflow:ellipsis; overflow:hidden }
.asw .limits-list td small { display:block; overflow:hidden; text-overflow:ellipsis; font-size:11px }
@container (max-width:455px) {
  .asw .limits-list thead { display:none }
  .asw .limits-list :is(table,tbody,tr) { display:block }
  .asw .limits-list td:first-child { display:block; max-width:none; padding-bottom:2px }
  .asw .limits-list td small { display:inline; margin-left:6px }
  .asw .limits-list td[data-label] { display:flex; justify-content:space-between; padding-block:2px; border:0 }
  .asw .limits-list td[data-label]::before { content:attr(data-label); color:var(--muted) }
  .asw .limits-list td:last-child { padding-bottom:6px }
}
@container (max-width:405px) {
  .asw .params .form { grid-template-columns:1fr }
  .asw .params .summary-value span:last-child { display:none }
}
.asw .model-field { position:relative; display:grid; gap:4px; min-width:0 }
.asw .model-field .link { height:auto; padding:0 2px; border:0 }
.asw .model-row { display:flex; gap:8px; align-items:center; min-width:0 }
.asw .model-row > :first-child { flex:1; min-width:0 }
.asw .model-row .model-trigger { background:var(--panel) }
.asw .model-row .model-trigger[aria-expanded=true] { border-color:var(--accent) }
.asw .model-row > button { color:var(--accent); background:var(--hint); display:inline-flex; align-items:center; justify-content:center; gap:5px; padding-inline:10px }
.asw .model-menu { position:absolute; top:calc(100% + 4px); inset-inline:0; z-index:2; border:1px solid var(--edge); background:var(--dsw-alias-settings-card-fill); padding:7px; border-radius:9px; box-shadow:0 6px 20px rgb(0 0 0 / .14); min-width:0 }
.asw .model-menu.above { top:auto; bottom:35px }
.asw .model-menu .search-box { min-width:0; margin-bottom:4px }
.asw .model-menu input.search:focus { outline:0; border-color:var(--accent) }
.asw .model-options { max-height:158px; overflow-y:auto; overscroll-behavior:contain; scrollbar-width:thin }
.asw .model-options [role=option] { display:flex; align-items:center; gap:6px; padding:6px 9px; cursor:pointer; border-radius:5px; font-size:12px }
.asw .model-options [role=option]:hover,.asw .model-options .highlight { background:var(--hover) }
.asw .model-options [aria-selected=true] { color:var(--accent); background:var(--hint); font-weight:550 }
.asw .model-options [role=option] svg { margin-left:auto }
.asw .model-options .sub { padding:9px; text-align:center }
.asw .listHint { font-size:11px; color:var(--muted); display:flex; align-items:center; gap:5px; flex-wrap:wrap }
@container (max-width:505px) {
  .asw .tr { grid-template-columns:var(--pick, ) 18px [main] minmax(0,1fr) 82px 65px 24px; column-gap:4px; padding:0 5px }
  .asw .tr button.key,.asw .tr button.reason { padding-left:10px }
  .asw .tr button.name { font-size:12px; gap:4px }
  .asw .state { padding:2px 5px; gap:3px }
  .asw .stat-icon { width:24px; height:24px; border-radius:7px }
  .asw .stats button { gap:5px }
  .asw .tools { gap:5px }
  .asw .tools .search-box { flex-basis:100% }
  .asw .tools .select-box { margin-right:auto }
}
@container (max-width:390px) {
  .asw .position,.asw .stat-icon,.asw .state:before,.asw .heading .locate span span { display:none }
  .asw .metric { align-items:center }
  .asw .tr button.key,.asw .tr button.reason { padding-left:0 }
  .asw .caption small { display:none }
  .asw .tr { grid-template-columns:var(--pick, ) [main] minmax(0,1fr) 78px 58px 22px }
  .asw .tr .reason time { display:none }
  .asw .tr .reason[aria-expanded=true] time { display:block }
}
`
    const text = (value, cls = 'sub') => h('p', { className: cls }, value)
    const bar = (...children) => h('div', { className: 'bar' }, ...children)
    const clock = time => new Date(time).toLocaleTimeString('zh-CN', { hour12: false })
    const button = (label, onClick, className = '', disabled = false, title = label) =>
      h('button', { type: 'button', onClick, className, disabled, title, 'aria-label': title }, label)
    const select = (values, value, set, label) => h('span', { className: 'select-box' },
      h('select', { value, 'aria-label': label, onChange: e => set(e.target.value) },
        Object.entries(values).map(([id, label]) => h('option', { key: id, value: id }, label))), icon('down', 14))

    const paths = {
      globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c6 5 6 15 0 20-6-5-6-15 0-20',
      direct: 'M4 12h16 M14 6l6 6-6 6',
      all: 'M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5',
      good: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7.5 12l3 3 6-6',
      idle: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
      bad: 'M10.35 4a1.9 1.9 0 0 1 3.3 0l8.1 14a1.9 1.9 0 0 1-1.65 2.85H3.9A1.9 1.9 0 0 1 2.25 18z M12 9v4 M12 16.5h.01',
      empty: 'M19 8V4H5a2.5 2.5 0 0 0 0 5h16v11H5a2.5 2.5 0 0 1-2.5-2.5v-11 M21 12h-4a2 2 0 0 0 0 4h4',
      refresh: 'M20 4v6h-6 M4 20v-6h6 M20 10a8.2 8.2 0 0 0-15.5-2 M4 14a8.2 8.2 0 0 0 15.5 2',
      search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
      target: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 1v5 M12 18v5 M1 12h5 M18 12h5 M12 11v2',
      check: 'M4 5h16v15H4z M8 12l3 3 5-6',
      tick: 'm5 12 4 4 10-10', down: 'm5 9 7 7 7-7', up: 'm5 15 7-7 7 7', right: 'm9 5 7 7-7 7',
      history: 'M3 4v6h6 M3 10a9 9 0 1 1 1 7 M12 7v5l4 2',
      plus: 'M12 4v16 M4 12h16', import: 'M12 3v11 M7 9l5 5 5-5 M4 14v6h16v-6',
    }
    const icon = (name, size = 15) => h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
      h('path', { d: paths[name], stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    const action = (name, label, onClick, disabled, style = '', title = label) =>
      button(h('span', { className: 'with-icon' }, icon(name), h('span', null, label)), onClick, style, disabled, title)

    const proxyModes = { default: '跟随 DSH 默认设置', direct: '强制直连', custom: '自定义代理' }
    const proxyTitle = proxy => proxy?.mode === 'custom' ? '代理 · ' + proxy.url : proxyModes[proxy?.mode ?? 'default']

    function ProxyMark({ proxy }) {
      if (!proxy || proxy.mode === 'default') return null
      const title = proxyTitle(proxy)
      return h('span', { className: 'proxy-mark', role: 'img', title, 'aria-label': title },
        icon(proxy.mode === 'custom' ? 'globe' : 'direct', 14))
    }

    function ProxyEditor({ draft, set, call, busy }) {
      const proxy = draft.proxy ?? { mode: 'default' }
      const [checking, setChecking] = useState(false)
      const [feedback, setFeedback] = useState(null)
      function change(fields) {
        setFeedback(null)
        set({ ...draft, proxy: { ...proxy, ...fields } })
      }
      const field = (name, label, placeholder, type = 'text') => h('label', { className: 'field' }, label,
        h('input', { type, value: proxy[name] ?? '', placeholder, spellCheck: false, disabled: checking,
          autoComplete: type === 'password' ? 'new-password' : 'off',
          onChange: e => change({ [name]: e.target.value }) }))
      async function check() {
        setChecking(true)
        setFeedback(null)
        try {
          const reply = await call({ action: 'testProxy', proxy, id: draft.id, ids: draft.ids,
            provider: draft.imported ? draft.provider : undefined, baseURL: draft.imported ? undefined : draft.baseURL })
          setFeedback(reply)
        } catch { setFeedback({ error: '无法连接插件，请稍后重试。' }) }
        finally { setChecking(false) }
      }
      return h('div', { className: 'proxy-form' },
        h('div', { className: 'bar split' },
          h('label', { className: 'bar' }, draft.ids ? icon('globe') : null, draft.ids ? '代理设置' : '网络模式',
            select(proxyModes, proxy.mode, mode => change({ mode }), '代理设置')),
          proxy.mode === 'custom' && button(checking ? '测试中…' : '测试代理', check, 'link', checking || busy)),
        proxy.mode === 'custom' && h('div', { className: 'form' },
          h('div', { className: 'wide' }, field('url', '代理地址', 'http://127.0.0.1:7890', 'url')),
          field('username', '代理用户名', '可选'),
          field('password', '代理密码', proxy.hasPassword ? '留空保留原密码' : '可选，由 DSH 保存', 'password'),
          proxy.hasPassword && !proxy.password && h('label', { className: 'bar wide' },
            h('input', { type: 'checkbox', checked: !!proxy.clearPassword,
              onChange: e => change({ clearPassword: e.target.checked }) }), '清除已保存的代理密码')),
        proxy.mode === 'custom' && text((draft.ids ? '仅测试首个选中站点。' : '') +
          '测试不发送 API Key。请使用可信的 HTTP 或 HTTPS 代理。'),
        proxy.mode === 'direct' && text('所选密钥的请求将绕过 DSH 默认代理。'),
        feedback && h('small', { role: 'status', className: feedback.error ? 'error' : 'ok' }, feedback.error || feedback.notice))
    }


    function ModelPicker({ draft, source, call, setModel, busy, received }) {
      const [details, setDetails] = useState({})
      const [hint, setHint] = useState('')
      const [models, setModels] = useState([])
      const [open, setOpen] = useState(false)
      const [manual, setManual] = useState(false)
      const [above, setAbove] = useState(false)
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')
      const [query, setQuery] = useState('')
      const [cursor, setCursor] = useState(0)
      const trigger = useRef(null)
      const row = useRef(null)
      const list = useRef(null)
      const version = useRef(0)
      const matches = models.filter(name => name.toLowerCase().includes(query.trim().toLowerCase()))

      // 地址、密钥或代理改变后丢弃旧列表和迟到的响应，保留用户已经填写的模型 ID。
      useEffect(() => {
        version.current++
        setModels(source?.models ?? [])
        setDetails({})
        setHint('')
        setLoading(false)
        setError('')
        setOpen(false)
      }, [source, draft.baseURL, draft.api, draft.key, draft.proxy])
      useEffect(() => {
        if (open) list.current?.children[cursor]?.scrollIntoView({ block: 'nearest' })
      }, [open, cursor, query])

      function show(items) {
        // 靠近设置窗口底部时向上打开，避免展开列表把保存按钮推到屏幕外。
        const rect = row.current.getBoundingClientRect()
        setAbove(rect.bottom + 255 > window.innerHeight && rect.top > 255)
        setQuery('')
        setCursor(Math.max(0, items.indexOf(draft.model)))
        setManual(false)
        setOpen(true)
      }
      async function load() {
        const ticket = ++version.current
        setLoading(true)
        setOpen(false)
        setError('')
        const { id, provider, imported, baseURL, api, key, proxy } = draft
        try {
          const reply = await call({ action: 'models', id, provider: imported ? provider : undefined, baseURL, api, key, proxy })
          if (ticket !== version.current) return
          if (reply.error) {
            setError(reply.error)
            setManual(true)
          } else {
            setModels(reply.models)
            setDetails(reply.details ?? {})
            setHint(reply.notice || (imported ? '站点 ' + reply.remoteCount + ' · 仅本地 ' + reply.localCount : ''))
            if (reply.details) received(reply.details)
            show(reply.models)
          }
        } catch {
          if (ticket === version.current) setError('无法连接插件，请稍后再试。')
        } finally {
          if (ticket === version.current) setLoading(false)
        }
      }
      function close() {
        setOpen(false)
        trigger.current?.focus()
      }
      function pick(value) {
        setModel(value, details[value])
        setError('')
        close()
      }
      function onKey(e) {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Escape') close()
        else if (e.key === 'ArrowDown') setCursor(Math.min(cursor + 1, Math.max(0, matches.length - 1)))
        else if (e.key === 'ArrowUp') setCursor(Math.max(0, cursor - 1))
        else if (e.key === 'Enter' && matches[cursor]) pick(matches[cursor])
        else return
        e.stopPropagation()
        e.preventDefault()
      }
      return h('div', { className: 'model-field', onBlur: e => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      } },
        h('div', { className: 'bar split' },
          h('span', { className: 'bar' }, '模型', !!models.length && h('small', null, (source && !hint ? 'DSH 本地 ' : '') + models.length + ' 个可选')),
          button(manual ? '列表选择' : '手动输入', () => {
            setOpen(false)
            setError('')
            setManual(!manual)
          }, 'link', loading)),
        h('div', { className: 'model-row', ref: row },
          manual ? h('input', { 'aria-label': '模型 ID', value: draft.model ?? '', spellCheck: false, autoFocus: true,
            placeholder: '输入模型 ID，例如 deepseek-v4-pro', onChange: e => { setModel(e.target.value); setError('') } }) :
            h('span', { className: 'select-box' },
              h('button', { type: 'button', ref: trigger, className: 'model-trigger' + (!draft.model ? ' sub' : ''),
                'aria-label': '选择模型', 'aria-expanded': open, 'aria-haspopup': 'listbox', title: draft.model || '选择模型',
                disabled: loading || busy, onClick: () => open ? close() : models.length ? show(models) : load() },
              draft.model || '请选择模型'), icon('down', 14)),
          h('button', { type: 'button', disabled: loading || busy, onClick: load },
            icon('refresh', 14), loading ? '获取中…' : draft.imported ? '获取全部模型' : models.length ? '刷新模型' : '获取模型')),
        !error && hint && h('small', { role: 'status' }, hint),
        error && h('small', { className: 'error', role: 'alert' }, error),
        open && h('div', { className: 'model-menu' + (above ? ' above' : '') },
          h('div', { className: 'search-box' }, icon('search', 14),
            h('input', { className: 'search', autoFocus: true, role: 'combobox', 'aria-label': '搜索模型',
              placeholder: '搜索模型', value: query, spellCheck: false, 'aria-expanded': true, 'aria-controls': 'asw-models',
              'aria-activedescendant': matches.length ? 'asw-option-' + cursor : undefined,
              onKeyDown: onKey, onChange: e => { setQuery(e.target.value); setCursor(0) } })),
          h('div', { className: 'model-options', role: 'listbox', 'aria-label': '模型列表', id: 'asw-models', ref: list },
            matches.length ? matches.map((name, i) => h('div', { role: 'option', key: name, id: 'asw-option-' + i,
              className: i === cursor ? 'highlight' : '', 'aria-selected': name === draft.model,
              onMouseDown: e => e.preventDefault(), onClick: () => pick(name) }, name, name === draft.model && icon('tick', 15))) :
              text('未找到匹配模型，可以切换到手动输入。'))))
    }

    const efforts = { auto: '跟随会话', off: '关闭', minimal: '极低', low: '低', medium: '中', high: '高', xhigh: '超高', max: '最大' }
    const automatic = { image: null, effort: 'auto', contextMode: 'auto', outputMode: 'auto', context: null, output: null }
    function forNewModel(draft) {
      return { ...automatic, contextMode: draft.contextMode === 'dsh' ? 'dsh' : 'auto',
        outputMode: draft.outputMode === 'dsh' ? 'dsh' : 'auto' }
    }
    const formatTokens = value => Number(value).toLocaleString('en-US')

    function LimitTable({ items }) {
      const pair = limits => [limits.context, limits.output].map(formatTokens).join(' / ')
      return h('details', { className: 'fold limits-list' },
        h('summary', null, '逐项预览', h('small', { className: 'summary-value' }, '上下文 / 最大输出'), icon('down', 14)),
        h('div', { className: 'limits-scroll' }, h('table', null,
          h('thead', null, h('tr', null, h('th', null, '模型'), h('th', null, '自动识别'), h('th', null, '跟随 DSH'))),
          h('tbody', null, items.map(item => h('tr', { key: item.id },
            h('td', { title: item.name + ' · ' + item.model }, item.name, h('small', null, item.model)),
            h('td', { 'data-label': '自动识别' }, pair(item.spec)), h('td', { 'data-label': '跟随 DSH' }, pair(item.dsh))))))))
    }

    function ModelParams({ draft, set, call }) {
      const bulk = !!draft.ids
      const values = bulk ? draft.params : draft
      const [preview, setPreview] = useState(null)
      const model = draft.model?.trim()
      useEffect(() => {
        let alive = true
        setPreview(null)
        // 只读取本机模型和已获取的站点信息，批量预览共用一次调用。
        const timer = setTimeout(async () => {
          try {
            const args = bulk ? { ids: draft.ids } : { provider: draft.imported ? draft.provider : undefined,
              model: model || '', remote: draft.remote }
            const reply = await call({ action: 'inspect', ...args })
            if (alive) setPreview(reply)
          } catch { if (alive) setPreview({ error: '无法读取 DSH 模型参数。' }) }
        }, 100)
        return () => { alive = false; clearTimeout(timer) }
      }, [model, draft.provider, draft.remote, draft.ids])
      const spec = preview?.spec ?? {}
      const items = bulk ? preview?.items ?? [] : preview?.spec ? [preview] : []
      function patch(fields) {
        if (bulk) {
          const params = { ...values, ...fields }
          for (const key in params) if (params[key] === undefined) delete params[key]
          set({ ...draft, params })
        } else set({ ...draft, ...fields })
      }
      const keep = bulk ? { keep: '保持不变' } : {}
      function choice(key, label, options, value, parse) {
        return h('label', { className: 'field' }, label, select({ ...keep, ...options },
          bulk && !(key in values) ? 'keep' : value, v => patch({ [key]: v === 'keep' ? undefined : parse(v) }), label))
      }
      const modeOf = key => values[key + 'Mode'] ?? (bulk ? 'keep' : values[key] == null ? 'auto' : 'custom')
      const selectedLimit = key => {
        const mode = modeOf(key)
        return mode === 'custom' ? Number(values[key]) : mode === 'dsh' ? preview?.dsh?.[key] : spec[key]
      }
      function number(key, label) {
        const mode = modeOf(key)
        const options = { ...keep }
        for (const [id, title] of [['auto', '自动识别'], ['dsh', '跟随 DSH']]) {
          const field = id === 'dsh' ? 'dsh' : 'spec'
          const numbers = new Set(items.map(item => item[field][key]).filter(Boolean))
          const hint = numbers.size === 1 ? formatTokens([...numbers][0]) : numbers.size > 1 ? '各自生效' : ''
          options[id] = hint ? title + '（' + hint + '）' : title
        }
        options.custom = '自定义'
        function changeMode(next) {
          const value = next === 'custom' ? selectedLimit(key) ?? '' : next === 'keep' ? undefined : null
          patch({ [key + 'Mode']: next === 'keep' ? undefined : next, [key]: value })
        }
        return h('div', { className: 'field' },
          h('div', { className: 'bar split' }, h('span', null, label),
            !bulk && mode === 'auto' && h('small', null, spec.sources?.[key])),
          select(options, mode, changeMode, label),
          mode === 'custom' && h('input', { type: 'number', min: 1, 'aria-label': '自定义' + label,
            value: values[key] ?? '', placeholder: '输入正整数', onChange: e => patch({ [key]: e.target.value }) }))
      }
      const vision = spec.image == null ? '未知' : spec.image ? '支持' : '不支持'
      const fixed = values.effort ?? 'auto'
      const context = selectedLimit('context')
      const output = selectedLimit('output')
      const clipped = context && output > context && modeOf('output') !== 'custom'
      const summary = [context, clipped ? context : output]
        .map((n, i) => (i ? '输出 ' : '上下文 ') + (n ? formatTokens(n) : '自动'))
      summary.push((values.image ?? spec.image) ? '图文' : values.image == null && spec.image == null ? '图片自动' : '纯文本', efforts[fixed])
      const supported = spec.efforts?.map(level => efforts[level]).join(' / ')
      const fields = h('div', { className: 'form' },
        number('context', '上下文长度'),
        number('output', '最大输出 Token'),
        choice('effort', '思考强度', efforts, fixed, v => v),
        choice('image', '图片输入', { auto: bulk ? '自动识别' : '自动 · ' + vision, yes: '支持', no: '不支持' },
          values.image == null ? 'auto' : values.image ? 'yes' : 'no', v => v === 'auto' ? null : v === 'yes'))
      const warning = preview?.error && text(preview.error, 'error')
      if (bulk) return h('div', { className: 'params' }, fields, warning,
        items.length > 0 && h(LimitTable, { items }))
      return h('details', { className: 'fold params' },
        h('summary', null, '模型参数', h('small', { className: 'summary-value', title: summary.join(' · ') },
          summary.map((label, i) => h('span', { key: i }, label))), icon('down', 14)),
        fields, warning,
        !!clipped && h('div', { className: 'note' }, '输出上限随上下文收窄至 ' + formatTokens(context) + '，实际还需扣除输入。'),
        h('div', { className: 'note bar split' },
          h('span', null, supported ? (spec.sources.efforts + '思考档位 · ' + supported) : '未识别思考档位，可按站点实际能力指定。'),
          button('恢复自动', () => patch(automatic), 'link')),
        fixed !== 'auto' && fixed !== 'off' && !spec.efforts?.includes(fixed) &&
          h('div', { className: 'note' }, '该档位未经站点确认，强制使用可能导致请求失败。'))
    }

    function Editor({ draft, set, choices, save, cancel, busy, call }) {
      if (draft.params) return h('div', { className: 'card editor' },
        h('h3', null, '批量设置模型参数 · ' + draft.ids.length + ' 把密钥'),
        text('仅修改指定的参数。自动识别和跟随 DSH 都按每把密钥各自的模型取值。'),
        h(ModelParams, { draft, set, call }),
        bar(button('应用到 ' + draft.ids.length + ' 把密钥', save, 'primary', busy || !Object.keys(draft.params).length),
          button('取消', cancel, '', busy)))
      const proxyEditor = h(ProxyEditor, { draft, set, call, busy, key: draft.provider || draft.baseURL })
      if (draft.ids) return h('div', { className: 'card' },
        h('h3', null, '批量设置代理 · ' + draft.ids.length + ' 把密钥'),
        text('保存后覆盖所选密钥的代理设置。选择「跟随 DSH 默认设置」可批量清除。'),
        proxyEditor,
        bar(button('应用到 ' + draft.ids.length + ' 把密钥', save, 'primary', busy), button('取消', cancel, '', busy)))
      const change = field => value => set({ ...draft, [field]: value,
        ...(['baseURL', 'api', 'key'].includes(field) && { remote: undefined }) })
      const setModel = (model, remote) => set({ ...draft, ...(model !== draft.model && forNewModel(draft)), model,
        remote: remote ?? (model === draft.model ? draft.remote : undefined) })
      const received = details => set(current => current && Object.hasOwn(details, current.model)
        ? { ...current, remote: details[current.model] } : current)
      const field = (label, input, wide) => h('label', { className: 'field' + (wide ? ' wide' : '') }, label, input)
      const input = (key, placeholder, type = 'text') => h('input', {
        type, placeholder, value: draft[key] ?? '', autoComplete: type === 'password' ? 'new-password' : 'off',
        spellCheck: false, onChange: e => change(key)(e.target.value),
      })
      const source = draft.imported && !draft.id ? choices.find(c => c.provider === draft.provider) : undefined
      const choose = provider => {
        const item = choices.find(c => c.provider === provider)
        set({ ...draft, ...forNewModel(draft), provider, name: item.name, model: item.models[0], remote: undefined })
      }
      return h('div', { className: 'card editor' },
        h('h3', null, draft.id ? '编辑密钥' : draft.imported ? '从 DSH 导入' : '添加站点或密钥'),
        h('div', { className: 'form' },
          draft.imported && (draft.id ? text('来自 DSH · ' + draft.provider) :
            field('DSH 提供商', select(Object.fromEntries(choices.map(c => [c.provider, c.name + ' · ' + c.provider])), draft.provider, choose), true)),
          field('名称 / 备注', input('name', '例如 主站'), true),
          !draft.imported && field('基础 URL', input('baseURL', 'https://example.com/v1（省略 /chat/completions）', 'url'), true),
          !draft.imported && field('API 协议', select(protocols, draft.api, change('api'))),
          !draft.imported && field('API Key', input('key', draft.id ? '留空保留原密钥' : '仅由 DSH 保存', 'password'))),
        h('details', { className: 'fold' },
          h('summary', null, icon('globe', 14), '代理设置', h('small', null, '选填'),
            h('small', { className: 'summary-value' }, draft.proxy?.mode === 'custom' ? draft.proxy.url || '自定义代理' : proxyTitle(draft.proxy)),
            icon('down', 14)), proxyEditor),
        h(ModelPicker, { draft, source, call, setModel, received, busy }),
        h(ModelParams, { draft, set, call }),
        field('余额查询', select(balances, draft.balance, change('balance'))),
        draft.imported && text('沿用 DSH 的地址和凭据。模型参数仅在轮换中生效。'),
        bar(button(draft.imported && !draft.id ? '确认导入' : '保存', save, 'primary', busy),
          button('取消', cancel, '', busy)))
    }

    const labels = { all: '全部状态', good: '正常', idle: '待命', bad: '异常', empty: '额度耗尽', off: '已停用' }
    function health(row, status) {
      if (!row.enabled) return 'off'
      const result = status[row.id]?.result
      if (result === '断流') return 'bad'
      if (result === '额度不足' || status[row.id]?.depleted) return 'empty'
      if (!result) return 'idle'
      return ['可用', '测试通过'].includes(result) ? 'good' : 'bad'
    }

    function groupsOf(data) {
      const groups = new Map()
      for (const row of data.rows) {
        if (!groups.has(row.site)) {
          const name = row.baseURL ? row.baseURL.replace(/^https?:\/\//, '') : row.provider
          groups.set(row.site, { site: row.site, name, rank: groups.size + 1, rows: [] })
        }
        const group = groups.get(row.site)
        group.rows.push({ ...row, rank: group.rows.length + 1, health: health(row, data.status) })
      }
      return [...groups.values()]
    }

    const tags = {
      代理异常: '代理异常', 额度不足: '耗尽', 鉴权失败: '失效', 请求限流: '限流', 请求超时: '超时', 连接失败: '离线',
      服务异常: '故障', 模型或地址不可用: '不支持', 原配置已移除: '已移除', 空响应: '空响应', 上下文超限: '超限', 断流: '断流',
    }
    const tone = (kind, result) => kind === 'empty' ? 'empty-quota' :
      kind === 'bad' && result === '请求限流' ? 'limited' : kind

    function State({ rows, current, status }) {
      const active = rows.some(r => r.id === current)
      const enabled = rows.filter(r => r.enabled)
      const missing = enabled.filter(r => r.health === 'bad' || r.health === 'empty').length
      let kind = 'idle'
      if (!enabled.length) kind = 'off'
      else if (enabled.every(r => r.health === 'empty')) kind = 'empty'
      else if (enabled.length === missing) kind = 'bad'
      else if (active) kind = 'current'
      else if (missing) kind = 'limited'
      else if (enabled.some(r => r.health === 'good')) kind = 'good'
      const result = rows.length === 1 && status[rows[0].id]?.result
      const label = kind === 'empty' ? '耗尽' : kind === 'current' ? '当前' : kind === 'limited' ? '部分异常' :
        (kind === 'bad' && tags[result]) || labels[kind]
      const detail = rows.length === 1 ? result : '已启用 ' + enabled.length + ' 项，异常或耗尽 ' + missing + ' 项'
      return h('span', { className: 'state ' + tone(kind, result), title: detail || label }, label)
    }

    // 站点折叠时只显示一条最新问题。展开后由每把密钥单独显示，避免重复。
    function Reason({ rows, status }) {
      const [open, setOpen] = useState(false)
      let latest
      for (const row of rows) {
        const state = status[row.id]
        if (!row.enabled && (rows.length > 1 || !state?.issue)) continue
        const issue = state?.issue ?? (state?.depleted && { message: '余额查询显示可用额度已耗尽。', time: state.checked })
        if (issue && (!latest || latest.time < issue.time)) latest = { ...issue, row, result: state.result }
      }
      if (!latest) return null
      const { row, result, http, time, message } = latest
      const detail = (rows.length > 1 ? row.keyMask + ' · ' : '') + message
      const stamp = new Date(time).toLocaleString('zh-CN', { hour12: false })
      return h('button', {
        type: 'button', className: 'reason ' + tone(row.health, result), 'aria-expanded': open,
        title: (open ? '收起原因' : '展开原因') + ' · ' + stamp, onClick: () => setOpen(!open),
      }, http && h('b', null, 'HTTP ' + http),
      h('span', { className: open ? 'body' : 'clip flex' }, detail),
      h('time', { title: stamp }, clock(time)), icon(open ? 'up' : 'down', 12))
    }

    function Check({ rows, selected, change, label }) {
      const count = rows.filter(row => selected.has(row.id)).length
      return h('input', { type: 'checkbox', 'aria-label': label, title: label, disabled: !rows.length,
        checked: !!count && count === rows.length,
        ref: el => { if (el) el.indeterminate = count > 0 && count < rows.length },
        onChange: event => change(rows, event.target.checked) })
    }

    function pager(count, size, page, go, setSize) {
      const pages = Math.max(1, Math.ceil(count / size))
      if (!setSize && pages === 1) return null
      return h('div', { className: 'pager' + (setSize ? '' : ' inner') },
        h('span', { className: 'flex' }, count + (setSize ? ' 个站点' : ' 把密钥')),
        setSize && select({ 20: '20 条/页', 50: '50 条/页', 100: '100 条/页' }, size, value => setSize(Number(value)), '每页数量'),
        button('‹', () => go(page - 1), '', page <= 0, setSize ? '上一页' : '站内上一页'),
        pages === 1 ? '1 / 1' : select(Object.fromEntries(Array.from({ length: pages }, (_, i) =>
          [i, (i + 1) + ' / ' + pages])), page, value => go(Number(value)), setSize ? '站点页码' : '站内页码'),
        button('›', () => go(page + 1), '', page + 1 >= pages, setSize ? '下一页' : '站内下一页'))
    }

    function Move({ rank, count, move, busy, site }) {
      const [value, set] = useState(rank)
      if (count <= 1) return null
      return bar(h('small', null, site ? '站点序号' : '站内序号'),
        h('input', { type: 'number', value, min: 1, max: count, 'aria-label': site ? '站点序号' : '站内序号',
          onChange: e => set(e.target.value), onKeyDown: e => {
            if (e.key === 'Enter' && !busy && value >= 1 && value <= count) move(Number(value))
          } }), h('small', null, '/ ' + count),
        button('移动', () => move(Number(value)), '', busy || !(value >= 1 && value <= count) || Number(value) === rank))
    }

    function Panel({ call }) {
      const [data, setData] = useState(null)
      const [notice, setNotice] = useState('')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState('')
      const [refreshing, setRefreshing] = useState(false)
      const [draft, setDraft] = useState(null)
      const [choices, setChoices] = useState([])
      const [query, setQuery] = useState('')
      const [filter, setFilter] = useState('all')
      const [size, setSize] = useState(20)
      const [page, setPage] = useState(0)
      const [expanded, setExpanded] = useState({})
      const [inside, setInside] = useState({})
      const [batchMode, setBatchMode] = useState(false)
      const [selected, setSelected] = useState(new Set())
      const [menu, setMenu] = useState(null)
      const [confirm, setConfirm] = useState(null)
      const [target, setTarget] = useState(null)
      const scroll = useRef(null)
      const version = useRef(0)
      const rows = data?.rows ?? []
      const groups = data ? groupsOf(data) : []
      const keyword = query.trim().toLowerCase()
      const searching = !!keyword || filter !== 'all'
      const results = groups.map(group => ({
        ...group,
        matches: group.rows.filter(row => (filter === 'all' || row.health === filter) &&
          [row.name, row.model, row.baseURL, row.keyMask, row.imported ? row.provider : ''].some(
            value => String(value).toLowerCase().includes(keyword))),
      })).filter(group => group.matches.length)
      const currentPage = Math.max(0, Math.min(page, Math.ceil(results.length / size) - 1))
      const visible = results.slice(currentPage * size, (currentPage + 1) * size)
      const picked = rows.filter(r => selected.has(r.id))
      const ids = list => list.map(r => r.id)

      function closeActions() {
        setMenu(null)
        setConfirm(null)
      }
      function go(n) {
        setPage(n)
        closeActions()
        if (scroll.current) scroll.current.scrollTop = 0
      }
      function resetResults() {
        go(0)
        setExpanded({})
        setInside({})
        setSelected(new Set())
      }
      // 按完整的站点顺序定位，自动清除会遮住目标的筛选并翻到对应密钥页。
      function locate(id, source = data, siteOnly = false) {
        const all = groupsOf(source)
        const index = all.findIndex(g => g.rows.some(r => r.id === id))
        if (index < 0) return
        const group = all[index]
        const keyIndex = group.rows.findIndex(r => r.id === id)
        setQuery('')
        setFilter('all')
        go(Math.floor(index / size))
        setExpanded({ [group.site]: !siteOnly })
        setInside({ [group.site]: Math.floor(keyIndex / size) })
        setTarget(siteOnly ? group.site : id)
      }
      useEffect(() => {
        if (!target) return
        const row = [...(scroll.current?.querySelectorAll('[data-row]') ?? [])].find(el => el.dataset.row === target)
        row?.scrollIntoView({ block: 'nearest' })
        setTarget(null)
      }, [target])
      useEffect(() => {
        if (menu) scroll.current?.querySelector('.actions')?.scrollIntoView({ block: 'nearest' })
      }, [menu])

      // 余额刷新在后台运行，查询数十把密钥时仍可以筛选和编辑。
      async function refresh(list) {
        setRefreshing(true)
        try {
          const next = await call({ action: 'refresh', ids: list ? ids(list) : undefined })
          if (next.error) setError(next.error)
          else setData(old => old && { ...old, status: next.status })
        } catch { setError('刷新余额失败，请检查 DSH 连接。') }
        finally { setRefreshing(false) }
      }
      async function run(action, payload = {}, done) {
        const ticket = ++version.current
        setNotice('')
        setError('')
        closeActions()
        setBusy(({ test: '正在测试连接', catalog: '正在读取模型' })[action] || '正在更新')
        try {
          const reply = await call({ ...payload, action })
          if (ticket !== version.current) return
          if (reply.error) return setError(reply.error)
          if (reply.rows) setData(reply)
          if (reply.notice) setNotice(reply.notice)
          done?.(reply)
        } catch { setError('无法连接自动轮换插件，请检查插件是否已启用。') }
        finally { if (ticket === version.current) setBusy('') }
      }
      useEffect(() => {
        run('get', {}, result => {
          const missing = result.rows.filter(r => r.enabled && r.balance !== 'off' && !result.status[r.id]?.checked)
          if (missing.length) refresh(missing)
        })
      }, [])
      useEffect(() => {
        if (busy || draft || !data) return
        const timer = setInterval(async () => {
          const ticket = version.current
          try {
            const latest = await call({ action: 'get' })
            if (ticket === version.current && latest.rows) setData(latest)
          } catch { /* 临时断连后下一次轮询恢复。 */ }
        }, 6000)
        return () => clearInterval(timer)
      }, [busy, draft, !!data])
      function edit(row) {
        closeActions()
        setError('')
        setNotice('')
        setDraft(row)
      }
      function add(template) {
        // 同站新增只预填连接信息，不继承旧条目的 ID、凭据或 DSH 路由。
        edit({ name: template?.name ?? '', baseURL: template?.baseURL ?? '', model: template?.model ?? '',
          api: protocols[template?.api] ? template.api : 'openai-completions', balance: template?.balance ?? 'auto',
          contextMode: template?.contextMode, outputMode: template?.outputMode,
          context: template?.context, output: template?.output, image: template?.image, effort: template?.effort })
      }
      function load() {
        run('catalog', {}, ({ catalog }) => {
          if (!catalog.length) return setError('未找到可用模型，请先在 DSH 的模型设置中配置。')
          setChoices(catalog)
          const first = catalog[0]
          edit({ imported: true, name: first.name, provider: first.provider, model: first.models[0], balance: 'auto' })
        })
      }
      function save() {
        if (draft.ids) return run(draft.params ? 'setParams' : 'setProxy', draft, () => {
          setDraft(null)
          setSelected(new Set())
          setBatchMode(false)
        })
        run('save', draft, result => {
          setDraft(null)
          const row = result.rows.find(r => r.id === result.saved)
          locate(result.saved, result)
          if (row?.enabled && row.balance !== 'off') refresh([row])
        })
      }
      function change(list, checked) {
        const next = new Set(selected)
        for (const row of list) checked ? next.add(row.id) : next.delete(row.id)
        setSelected(next)
        closeActions()
      }
      function check(list, label) {
        return batchMode && h(Check, { rows: list, label, selected, change })
      }
      function toggleBatch() {
        closeActions()
        setSelected(new Set())
        setBatchMode(!batchMode)
      }
      function filterBy(value) {
        setFilter(value)
        resetResults()
      }
      function batch(op, list) {
        run(op, { ids: ids(list) }, () => setSelected(new Set()))
      }
      function remove(list) {
        setMenu(null)
        setConfirm(list)
      }
      function controls(list, whole) {
        const prefix = whole ? '整站' : ''
        return bar(
          button(prefix + '启用', () => batch('enable', list), '', !!busy || list.every(r => r.enabled)),
          button(prefix + '停用', () => batch('disable', list), '', !!busy || list.every(r => !r.enabled)),
          button('模型参数', () => edit({ ids: ids(list), params: {} }), '', !!busy),
          button('设置代理', () => edit({ ids: ids(list), proxy: { mode: 'custom' } }), '', !!busy),
          button('刷新余额', () => refresh(list), '', refreshing || list.every(r => r.balance === 'off')),
          button('删除', () => remove(list), 'danger', !!busy))
      }
      function menuButton(id, label) {
        return h('button', { type: 'button', 'aria-expanded': menu === id, 'aria-label': label, title: label,
          className: 'more', onClick: () => { setConfirm(null); setMenu(menu === id ? null : id) } }, '⋯')
      }
      function actions(group, member) {
        const site = !member
        const row = member ?? group.rows[0]
        const { id } = row
        const state = data.status[id]
        const count = site ? groups.length : group.rows.length
        const rank = site ? group.rank : row.rank
        const move = position => run('move', { id, scope: site ? 'site' : 'key', position }, result => locate(id, result, site))
        return h('div', { className: 'actions' },
          site ? text((row.baseURL || row.provider) + ' · 整站操作影响全部 ' + countKeys(group.rows)) :
            text([row.name, row.model, row.imported ? 'DSH / ' + row.provider : protocols[row.api],
              proxyTitle(row.proxy), state?.result, state?.amount, state?.checked && clock(state.checked)].filter(Boolean).join(' · ')),
          site ? bar(button('＋ 添加密钥', () => add(row), 'primary', !!busy || !row.baseURL,
              row.baseURL ? '在本站添加密钥' : 'DSH 未提供基础地址，请通过添加站点手动填写'), controls(group.rows, true)) :
            bar(row.enabled && id !== data.current && button('设为当前', () => run('select', { id }), 'primary', !!busy),
              button('测试', () => run('test', { id }), '', !!busy, '发送一条简短模型请求，可能产生费用'),
              button('编辑', () => edit(row), '', !!busy),
              button('查询余额', () => refresh([row]), '', refreshing || row.balance === 'off'),
              button(row.enabled ? '停用' : '启用', () => run('toggle', { id }), '', !!busy),
              button('删除', () => remove([row]), 'danger', !!busy)),
          h(Move, { site, rank, count, move, busy: !!busy, key: rank }))
      }
      function amount(row) {
        const state = data.status[row.id]
        const value = row.balance === 'off' ? '已关闭' : state?.amount ?? (refreshing && row.enabled ? '查询中' : '未查询')
        const color = state?.depleted ? ' error' : !state?.amount || value === '未知' ? ' sub' : ''
        return h('span', { className: 'amount clip' + color, title: value + (state?.checked ? ' · ' + clock(state.checked) : '') }, value)
      }
      function keyRow(row, group) {
        const { id } = row
        const description = [row.keyMask, row.name, row.model, row.imported && 'DSH'].filter(Boolean).join(' · ')
        return h('div', { key: id },
          h('div', { className: 'tr child' + (id === data.current ? ' active' : ''), 'data-row': id },
            check([row], '选择密钥 ' + row.name + ' ' + row.keyMask),
            h('span', { className: 'position' }, row.rank),
            h('button', { type: 'button', className: 'name key', title: description,
              onClick: () => setMenu(menu === id ? null : id) },
              h('b', null, row.keyMask), h(ProxyMark, { proxy: row.proxy }), h('span', { className: 'clip' }, row.name, h('span', { className: 'model' }, ' · ' + row.model)),
              row.imported && h('small', { className: 'link' }, 'DSH')),
            amount(row),
            h(State, { rows: [row], current: data.current, status: data.status }),
            menuButton(id, '密钥操作 ' + row.name + ' ' + row.keyMask),
            h(Reason, { rows: [row], status: data.status })),
          menu === id && actions(group, row))
      }
      function countKeys(list) { return list.length + ' 把密钥' }
      function siteRow(group) {
        const { site, matches, name } = group
        const open = expanded[site] ?? searching
        const active = matches.some(row => row.id === data.current)
        const index = Math.min(inside[site] ?? 0, Math.ceil(matches.length / size) - 1)
        const toggle = () => {
          closeActions()
          setExpanded({ ...expanded, [site]: !open })
        }
        const jump = n => {
          closeActions()
          setInside({ ...inside, [site]: n })
          setTarget(site)
        }
        return h('div', { key: site, className: open ? 'site open' : 'site' },
          h('div', { className: 'tr' + (active ? ' active' : ''), 'data-row': site },
            check(matches, '选择本站匹配的全部密钥 ' + name),
            h('span', { className: 'position' }, group.rank),
            h('button', { type: 'button', className: 'name', 'aria-expanded': open, title: site, onClick: toggle },
              icon(open ? 'down' : 'right', 13), h('span', { className: 'clip' }, name),
              !open && matches.length === 1 && h(ProxyMark, { proxy: matches[0].proxy })),
            group.rows.length === 1 && !open ? amount(group.rows[0]) :
              h('span', { className: 'amount quantity', title: '已启用 ' + group.rows.filter(r => r.enabled).length + ' 把' },
              matches.length === group.rows.length ? matches.length + ' 把' : matches.length + ' / ' + group.rows.length + ' 把'),
            h(State, { rows: matches, current: data.current, status: data.status }),
            menuButton(site, '站点操作 ' + name),
            !open && h(Reason, { rows: matches, status: data.status })),
          menu === site && actions(group),
          open && matches.slice(index * size, (index + 1) * size).map(r => keyRow(r, group)),
          open && pager(matches.length, size, index, jump))
      }

      const healths = groups.flatMap(g => g.rows.map(r => r.health))
      const total = kind => healths.filter(value => value === kind).length
      const selectedPage = visible.flatMap(group => group.matches)
      const manual = confirm?.filter(r => !r.imported).length
      return h('section', { className: 'asw', onKeyDown: e => {
        if (e.key === 'Escape' && (draft || menu || confirm)) {
          e.stopPropagation()
          closeActions()
          setDraft(null)
        }
      } }, h('style', null, css),
        h('div', { className: 'bar split' }, h('div', { className: 'caption' }, h('h2', null, 'API 自动轮换'),
          !draft && !!rows.length && h('small', null, countKeys(rows) + (total('off') ? ' · 已停用 ' + total('off') : ''))),
          data && !draft && bar(action('import', '从 DSH 导入', load, !!busy), action('plus', '添加站点', () => add(), !!busy, 'primary'))),
        busy && h('div', { role: 'status' }, text(busy + '…'), h('progress', { 'aria-label': busy })),
        error && h('div', { role: 'alert', className: 'error' }, error, !data && button('重试', () => run('get'))),
        notice && !draft && bar(h('span', { role: 'status' }, notice), button('×', () => setNotice(''), 'flat', false, '关闭提示')),
        draft && h(Editor, { draft, set: setDraft, choices, save, call, cancel: () => { setDraft(null); setError('') }, busy: !!busy }),
        !draft && data && !rows.length && h('div', { className: 'card empty' }, h('h3', null, '尚未添加中转站'),
          text('添加 API 地址和密钥，或直接使用 DSH 中已有的模型。')),
        !draft && !!rows.length && h('div', { className: 'stats', role: 'group', 'aria-label': '状态概览' },
          ['all', 'good', 'idle', 'bad', 'empty'].map(kind => {
            const label = kind === 'all' ? '站点' : kind === 'empty' ? '耗尽' : labels[kind]
            const count = kind === 'all' ? groups.length : total(kind)
            return h('button', {
              type: 'button', key: kind, className: tone(kind), 'aria-pressed': filter === kind,
              title: kind === 'all' ? '查看全部站点' : '筛选' + label + '的密钥',
              onClick: () => {
                if (kind === 'all') setQuery('')
                filterBy(filter === kind ? 'all' : kind)
              },
            }, h('span', { className: 'stat-icon' }, icon(kind, 17)),
            h('span', { className: 'metric' }, label, h('b', null, count)))
          })),
        !draft && !!rows.length && h('div', { className: 'bar tools' },
          h('label', { className: 'search-box' }, icon('search'),
            h('input', { className: 'search', type: 'search', placeholder: '搜索站点、模型或密钥尾号', 'aria-label': '搜索',
              value: query, onChange: e => { setQuery(e.target.value); resetResults() } })),
          select(labels, filter, filterBy, '状态筛选'),
          action('refresh', refreshing ? '刷新中…' : '刷新余额', () => refresh(), refreshing, '', '刷新全部启用项的余额'),
          action('check', batchMode ? '退出批量' : '批量管理', toggleBatch, !!busy, batchMode ? 'selected' : '')),
        !draft && confirm && h('div', { className: 'batch warn', role: 'alert' },
          text('确认删除 ' + (confirm.length === 1 ? confirm[0].name + ' ' + confirm[0].keyMask : countKeys(confirm)) + '？' +
            (manual ? '将清除插件保存的 ' + manual + ' 份凭据。' : '') + (manual < confirm.length ? 'DSH 原配置保留。' : '')),
          bar(button('取消', closeActions), button('确认删除', () => batch('delete', confirm), 'danger', !!busy))),
        !draft && !confirm && !!picked.length && h('div', { className: 'batch' },
          h('div', { className: 'bar split' }, h('b', null, '已选 ' + picked.length), controls(picked, false),
            button('取消选择', () => setSelected(new Set()), 'flat'))),
        !draft && !!rows.length && h('div', { className: batchMode ? 'table batch-mode' : 'table' },
          h('div', { className: 'tr th' }, check(selectedPage, '选择本页站点的全部匹配密钥'), h('span', { className: 'position' }, '#'),
            h('div', { className: 'heading' }, '站点 / 密钥',
              action('target', '定位当前', () => locate(data.current), !data.current, 'locate')),
            h('span', { className: 'amount' }, '数量 / 余额'),
            h('span', { className: 'mid' }, '状态'), h('span', { className: 'mid' }, '操作')),
          h('div', { className: 'scroll', ref: scroll },
            visible.length ? visible.map(siteRow) : h('div', { className: 'empty' }, text('没有符合条件的密钥。'),
              button('清除筛选', () => { setQuery(''); setFilter('all'); resetResults() }, 'link flat'))),
          pager(results.length, size, currentPage, go, n => { setSize(n); resetResults() })),
        !draft && data && h('div', { className: 'listHint' },
          '会话中选择「自动轮换」。切换会发送请求上下文，请只启用可信站点。'),
        !draft && data && h('details', { className: 'timeline' },
          h('summary', null, icon('history'), '最近切换记录', h('small', null, data.log.length), icon('down', 13)),
          data.log.length ? h('ol', null, data.log.map((event, i) => h('li', { key: i },
            h('time', null, clock(event.time)), h('span', null, event.text)))) : text('本次启动后还没有切换记录。')))
    }
    // 原生错误行显示中断提示。按钮只改变后续请求的起点，不触发重发。
    function SwitchButton({ requestId, call, turn, useChat }) {
      const [busy, setBusy] = useState(false)
      const [result, setResult] = useState(null)
      const latest = useChat(snapshot => snapshot.timeline.turnOrder.at(-1) === turn)
      if (!latest) return null
      async function switchApi() {
        setBusy(true)
        try { setResult(await call({ action: 'switch', requestId })) }
        catch { setResult({ error: '无法连接自动轮换插件，请稍后再试。' }) }
        finally { setBusy(false) }
      }
      return h('div', { className: 'asw-switch', style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 13 } },
        !result?.notice && h('button', {
          type: 'button', disabled: busy, onClick: switchApi, title: '切换至下一把已启用的密钥，不会自动重发请求',
          style: { display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, borderRadius: 8, padding: '6px 12px',
            cursor: busy ? 'wait' : 'pointer', background: 'var(--dsw-alias-button-primary-fill)', color: 'var(--dsw-alias-label-primary-foreground)' },
        }, icon('refresh'), busy ? '切换中…' : '切换 API'),
        result && h('span', { role: 'status', style: { color: result.error ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-secondary)' } },
          result.error || result.notice))
    }
    return {
      inject: ['slots', 'connection'],
      apply(ctx) {
        async function call(request) {
          const result = await ctx.connection.rpc.call('/api', 'apiSwitch/manage', { args: { request } }, new AbortController().signal)
          if (!result.ok) throw new Error('DSH RPC')
          return result.value
        }
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'dsh-api-switch', order: 11, label: () => 'API 自动轮换',
        }, () => h(Panel, { call })))
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail', id: 'dsh-api-switch',
        }, ({ turn, useChat }) => {
          const error = turn.end?.data.reason.error
          if (error?.code !== 'API_SWITCH_INTERRUPTED' || !error.requestId) return null
          return h(SwitchButton, { key: error.requestId, requestId: error.requestId, turn: turn.turn, useChat, call })
        }))
      },
    }
  },
})
