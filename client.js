// DSH 在桌面端和 Web 端提供同一个 React 模块与设置页插槽。
window.__ModuleLoader__.load({
  id: '@local/dsh-api-switch',
  factory(require) {
    const clientVersion = '1.8.0'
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
  --control:34px;
  font:inherit; font-size:13px; line-height:1.5; color:var(--ink); font-variant-numeric:tabular-nums;
  max-width:720px; min-width:0; overflow-wrap:anywhere; container-type:inline-size;
  display:flex; flex-direction:column; gap:14px
}
.asw * { box-sizing:border-box }
.asw svg { flex:none }
.asw h2,.asw h3,.asw p { margin:0 }
.asw h2 { font-size:17px; font-weight:600; letter-spacing:-.25px }
.asw h3 { font-size:14px; font-weight:550 }
.asw small,.asw .sub { color:var(--muted); font-size:12px; font-weight:400 }
.asw .bar,.asw .with-icon,.asw .caption { display:flex; gap:8px; align-items:center; min-width:0 }
.asw .bar { flex-wrap:wrap }
.asw .with-icon { display:inline-flex; gap:5px; justify-content:center }
.asw .flow,.asw .card,.asw .editor { display:flex; flex-direction:column; gap:14px; min-width:0 }
.asw .flex { flex:1; min-width:0 }
.asw .split { justify-content:space-between }
.asw .clip { white-space:nowrap; text-overflow:ellipsis; overflow:hidden; min-width:0 }
.asw :is(button,select,input,textarea) {
  font:inherit; font-size:13px; color:inherit; border:1px solid var(--edge); background:var(--panel);
  border-radius:8px; padding:0 10px; height:var(--control); min-width:0; margin:0; box-shadow:none
}
.asw button,.asw select,.asw input[type=checkbox] { cursor:pointer }
.asw button { background:transparent; white-space:nowrap; font-weight:500; font-size:12px; display:inline-flex; align-items:center; justify-content:center; gap:5px }
.asw button:hover:not(:disabled) { background:var(--hover); color:var(--ink) }
.asw button:disabled { opacity:.42; cursor:default }
.asw :is(input,select,textarea,button):focus-visible { outline:2px solid color-mix(in srgb,var(--accent) 28%,transparent); outline-offset:1px; border-color:var(--accent) }
.asw :is(input,textarea)::placeholder { color:var(--muted); opacity:.85 }
.asw input[type=checkbox] { appearance:auto; height:14px; width:14px; accent-color:var(--accent); justify-self:center; flex:none }
.asw button.primary { background:var(--dsw-alias-button-primary-fill); color:var(--dsw-alias-label-primary-foreground); border-color:transparent; padding:0 15px }
.asw button.primary:hover:not(:disabled) { background:var(--dsw-alias-button-primary-hover); color:var(--dsw-alias-label-primary-foreground) }
.asw button.flat,.asw button.link { border-color:transparent; padding:0 5px }
.asw button.square { width:var(--control); padding:0; color:var(--muted) }
.asw button.danger,.asw .error { color:var(--alert) }
.asw .ok { color:var(--success) }
.asw .link { color:var(--accent) }
.asw .masked { -webkit-text-security:disc }
.asw .notice { display:flex; justify-content:space-between; align-items:center; font-size:12px; color:var(--muted) }
.asw progress { width:100%; height:3px; accent-color:var(--accent) }
.asw .header { min-height:32px }
.asw .header .back { height:28px; width:28px; margin-left:-5px; color:var(--muted) }
.asw .header .primary { height:31px; padding:0 12px }
.asw .popover > .more { border:0; height:30px; width:30px; padding:0 }
.asw .header .popover { position:relative }
.asw .popover .popup { position:absolute; top:calc(100% + 4px); right:0; padding:5px; background:var(--dsw-alias-settings-card-fill);
  border-radius:10px; border:1px solid var(--line); box-shadow:0 5px 18px rgb(0 0 0 / .12); z-index:5; min-width:150px }
.asw .popup button { width:100%; justify-content:flex-start; padding:0 9px; height:32px }
.asw .popup .with-icon { gap:9px }
.asw .popup .has-update::after { content:""; margin-left:auto; background:var(--alert); width:6px; height:6px; border-radius:50% }
.asw .header .upgrade { height:24px; font-size:12px; background:var(--hint); padding:0 8px; border-radius:12px }
.asw .update-row { display:flex; gap:12px; align-items:center; justify-content:space-between }
.asw .update-row + .update-row { border-top:1px solid var(--line); padding-top:14px }
.asw .update-row h3 { font-size:15px; margin-bottom:3px }
.asw .update-row .switch { width:34px; height:20px; padding:2px; border-radius:12px; background:var(--muted); border:0; flex:none; justify-content:flex-start }
.asw .update-row .switch[aria-checked=true] { background:var(--accent); justify-content:flex-end }
.asw .switch::before { content:""; background:#fff; width:16px; height:16px; border-radius:50% }
.asw .release-notes { white-space:pre-wrap; max-height:230px; overflow:auto; margin-top:6px; line-height:1.7 }
.asw .release-link { display:inline-flex; align-items:center; gap:6px; color:var(--accent); font-weight:500; font-size:12px; text-decoration:none; min-height:32px }
.asw .release-link:hover { text-decoration:underline }
.asw .update-actions { flex-wrap:wrap; gap:12px }
.asw .update-status { font-size:13px; line-height:1.6; background:var(--hint); padding:10px 12px; border-radius:8px }
.asw .dot { display:inline-block; width:6px; height:6px; background:var(--success); flex:none; border-radius:50% }
.asw .running { display:flex; gap:6px; align-items:center; color:var(--muted); font-size:12px }
.asw .groupbar { display:flex; gap:10px; align-items:center; min-width:0 }
.asw .groupbar .select-box { width:clamp(112px,36%,190px) }
.asw .groupbar .select-box select { height:32px; font-size:13px; font-weight:500; background:transparent }
.asw .groupbar .manage { margin-left:auto; color:var(--muted) }
.asw .groupbar .link { height:26px }
.asw .tabs { display:flex; align-items:center; gap:22px; min-width:0; overflow-x:auto; scrollbar-width:thin; box-shadow:inset 0 -1px var(--line) }
.asw .tabs button { color:var(--muted); border:none; border-radius:0; height:36px; padding:0 1px; gap:6px; font-size:13px; font-weight:400 }
.asw .tabs button:hover:not(:disabled) { background:transparent; color:var(--ink) }
.asw .tabs button[aria-pressed=true] { color:var(--ink); box-shadow:inset 0 -2px var(--ink); font-weight:550 }
.asw .tabs button:focus-visible { outline-offset:-2px }
.asw .tabs .count { font-weight:400; font-size:12px; color:var(--muted) }
.asw .tabs .bad .count { color:var(--alert) }
.asw .tabs .empty-quota .count { color:var(--amber) }
.asw .stats { margin-top:-6px; gap:clamp(12px,4cqi,22px) }
.asw .tools { gap:7px }
.asw .search-box { position:relative; display:flex; flex:1; align-items:center; min-width:0; color:var(--muted) }
.asw .search-box svg { position:absolute; left:10px; pointer-events:none }
.asw input.search { width:100%; padding-left:32px; color:var(--ink); font-size:12px }
.asw .tools .search { border-color:transparent }
.asw .tools button { border-color:var(--edge); color:var(--muted) }
.asw .tools button.selected { color:var(--accent); background:var(--hint); border-color:transparent }
.asw .table { min-width:0; font-size:12px; margin-top:-5px }
.asw .scroll { max-height:clamp(210px,calc(100dvh - 408px),540px); overflow:auto; scrollbar-width:thin; scroll-padding:36px 0 4px }
.asw .tr { display:grid; grid-template-columns:var(--pick, ) [main] minmax(0,1fr) 100px 76px 26px;
  align-items:center; column-gap:8px; grid-template-rows:36px; padding:0 3px 0 7px;
  box-shadow:inset 0 -1px var(--line) }
.asw .batch-mode { --pick:18px }
.asw .th { color:var(--muted); grid-template-rows:31px; font-size:12px }
.asw .th .heading { display:flex; align-items:center; gap:6px; min-width:0 }
.asw .tr button.locate { color:var(--muted); padding:0 3px; height:22px }
.asw .tr:not(.th):hover { background-color:var(--hover) }
.asw .tr.active { box-shadow:inset 2px 0 var(--accent), inset 0 -1px var(--line) }
.asw .site.open > .tr { position:sticky; top:0; z-index:1; background:var(--dsw-alias-settings-card-fill) }
.asw .child .tr { grid-template-rows:34px }
.asw .tr button { border:0; height:26px; padding:0 2px; gap:7px; justify-content:flex-start; min-width:0; text-align:left; font-size:13px }
.asw .tr button.name { width:100%; background:transparent; overflow:hidden }
.asw .tr button.more { justify-content:center; color:var(--muted) }
.asw .tr button[aria-expanded=true].more { color:var(--accent); background:var(--hint) }
.asw .tr button.key { padding-left:23px; font-weight:400; gap:10px }
.asw .name .model,.asw .name .quantity { font-size:12px; color:var(--muted); font-weight:400 }
.asw .name .quantity { flex:none }
.asw .name .keymask { color:var(--muted); font-size:11px }
.asw .name svg { color:var(--muted) }
.asw .proxy-mark { display:inline-flex; flex:none; align-items:center }
.asw .mid,.asw .state { text-align:center; justify-self:center; max-width:100% }
.asw .amount { text-align:right; font-size:12px; padding-right:4px }
.asw .state { font-size:12px; white-space:nowrap; color:var(--muted) }
.asw .state.current { color:var(--accent); font-weight:550 }
.asw .state.bad { color:var(--alert) }
.asw .state.limited,.asw .state.empty-quota { color:var(--amber) }
.asw .issue-row { grid-column:main/-1; display:flex; align-items:center; gap:8px; margin:-3px 0 5px; min-width:0 }
.asw .tr button.reason { flex:1; color:var(--alert); padding:1px 0 1px 23px; height:auto; min-height:22px; font-weight:400; gap:6px; font-size:12px; line-height:17px }
.asw .tr button.retest { flex:none; font-size:12px; height:22px; padding:0 5px }
.asw .tr button.reason.empty-quota,.asw .tr button.reason.limited { color:var(--amber) }
.asw .tr button.reason:hover { background:transparent }
.asw .tr button.reason:hover span { text-decoration:underline }
.asw .reason .body { flex:1; min-width:0; white-space:normal }
.asw time { flex:none; white-space:nowrap; font-size:11px; color:var(--muted); margin-right:8px }
.asw .empty { align-items:center; text-align:center; padding:36px 10px }
.asw .actions,.asw .batch { padding:8px 10px; background:var(--panel); display:flex; flex-direction:column; gap:6px }
.asw .actions .bar,.asw .batch .bar { gap:3px }
.asw .actions button,.asw .batch button,.asw .pager button,.asw .pager select { height:26px; padding:2px 6px; font-size:12px; border-color:transparent }
.asw .actions input[type=number],.asw .pager input { width:54px; height:26px; text-align:center; padding:1px 4px }
.asw .batch { border-radius:8px; font-size:12px }
.asw .batch.warn { color:var(--alert) }
.asw .pager { display:flex; gap:6px; align-items:center; padding:8px 2px; color:var(--muted); flex-wrap:wrap; font-size:12px }
.asw .pager select { background:transparent }
.asw .pager.inner { background:var(--panel); padding-left:22px }
.asw .pager button { font-size:18px; width:24px }
.asw .timeline { padding:0; margin:0; list-style:none; max-height:380px; overflow:auto }
.asw .timeline li { display:flex; align-items:baseline; gap:10px; padding:8px 0; border-bottom:1px solid var(--line) }

/* 列表、分页、表单使用同一套箭头。选择框保留原生的键盘和菜单行为。 */
.asw .select-box { position:relative; display:inline-flex; align-items:center; min-width:0; max-width:100% }
.asw .select-box select,.asw .select-box .model-trigger { appearance:none; width:100%; padding-inline:10px 31px; text-align:left; text-overflow:ellipsis; overflow:hidden }
.asw .select-box > svg { position:absolute; right:9px; color:var(--muted); pointer-events:none }
.asw .select-box:focus-within > svg { color:var(--accent) }
.asw .form { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px 14px; min-width:0 }
.asw .field { display:flex; flex-direction:column; gap:5px; min-width:0; font-weight:450; font-size:13px }
.asw .field :is(input,select,textarea) { font-weight:400 }
.asw .wide { grid-column:1/-1 }
.asw .footer { display:flex; justify-content:flex-end; align-items:center; gap:8px; padding-top:4px; flex-wrap:wrap }
.asw .footer button { min-width:66px }
.asw .key-input { display:flex; position:relative; min-width:0; align-items:center }
.asw .key-input input { width:100%; padding-right:38px }
.asw .key-input button { position:absolute; right:4px; width:28px; height:26px; color:var(--muted) }
.asw .field .reveal { height:21px; color:var(--muted) }
.asw .proxy-form { display:flex; flex-direction:column; gap:10px }
.asw .proxy-form select { min-width:145px }
.asw .editor .advanced { border-block:1px solid var(--line) }
.asw .fold + .fold { border-top:1px solid var(--line) }
.asw summary { cursor:pointer; user-select:none; list-style:none }
.asw summary::-webkit-details-marker { display:none }
.asw .fold > summary { display:flex; align-items:center; gap:7px; padding:10px 1px; font-size:13px }
.asw .fold > summary > svg { color:var(--muted); transform:rotate(-90deg); order:-1 }
.asw .fold[open] > summary > svg { transform:none }
.asw .fold .summary-value { margin-left:auto; min-width:0; max-width:65%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; text-align:right }
.asw .fold > :not(summary) { margin:2px 0 13px 21px }
.asw .fold[open] summary { font-weight:500 }
.asw .params .field small { font-size:11px }
.asw .params .note { font-size:12px; color:var(--muted) }
.asw .params .note button { padding:0; height:auto; border:0 }
.asw .params .note span { flex:1; min-width:160px }
.asw .manage-row { border-bottom:1px solid var(--line); min-height:46px; padding:6px 0 }
.asw .manage-row button { padding:0 6px; height:28px }
.asw .manage-row .bar { gap:4px }
.asw .manage-row .flex { min-width:min(100%,105px) }
.asw .manage-row .group-title { gap:8px; flex-wrap:nowrap }
.asw .manage-row .group-title small { flex:none }
.asw .manage-row .group-title .clip { font-weight:500 }
.asw .manage-row .small-action { color:var(--muted) }
.asw .manage-row .edit-name { flex:1 }
.asw .upload { width:100%; border:1px dashed var(--edge); height:92px; flex-direction:column; gap:6px; background:var(--panel); font-size:13px }
.asw .file-actions { display:flex; gap:12px; justify-content:space-between; margin-top:-10px }
.asw .file-actions button { padding:0 }
.asw .upload .with-icon { gap:8px }
.asw .file-pill { background:var(--panel); border-radius:8px; padding:6px 10px }
.asw textarea { width:100%; min-height:100px; resize:vertical; font:12px/1.55 ui-monospace,monospace; padding:8px 10px }
.asw .review { overflow:auto; max-height:260px; font-size:12px }
.asw .review > div,.asw .review p { padding:7px 1px; border-bottom:1px solid var(--line) }
.asw .review-head { font-size:13px; gap:14px }
.asw .review-head b { font-size:15px; font-weight:550 }
.asw .review .review-item { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.6fr); gap:10px }
.asw .review-item .sub { text-align:right }
.asw .hint { color:var(--muted); font-size:12px; line-height:1.7 }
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
.asw .model-field { position:relative; display:grid; gap:4px; min-width:0 }
.asw .model-field .link { height:auto; padding:0 2px; border:0 }
.asw .model-row { display:flex; gap:8px; align-items:center; min-width:0 }
.asw .model-row > :first-child { flex:1; min-width:0 }
.asw .model-row .model-trigger { background:var(--panel) }
.asw .model-row .model-trigger[aria-expanded=true] { border-color:var(--accent) }
.asw .model-row > button { color:var(--muted); width:var(--control); padding:0 }
.asw .model-row .model-trigger { justify-content:space-between; font-size:13px; font-weight:400; display:block }
.asw .model-field .link { color:var(--muted) }
.asw .model-row .model-trigger[aria-expanded=true] + svg { transform:rotate(180deg) }
.asw .model-menu { position:absolute; top:calc(100% + 4px); inset-inline:0; z-index:2; border:1px solid var(--edge); background:var(--dsw-alias-settings-card-fill); padding:7px; border-radius:9px; box-shadow:0 6px 20px rgb(0 0 0 / .14); min-width:0 }
.asw .model-menu.above { top:auto; bottom:calc(100% - 18px) }
.asw .model-menu .search-box { min-width:0; margin-bottom:4px }
.asw .model-menu input.search:focus { outline:0; border-color:var(--accent) }
.asw .model-options { max-height:158px; overflow-y:auto; overscroll-behavior:contain; scrollbar-width:thin }
.asw .model-options [role=option] { display:flex; align-items:center; gap:6px; padding:6px 9px; cursor:pointer; border-radius:5px; font-size:12px }
.asw .model-options [role=option]:hover,.asw .model-options .highlight { background:var(--hover) }
.asw .model-options [aria-selected=true] { color:var(--accent); background:var(--hint); font-weight:550 }
.asw .model-options [role=option] svg { margin-left:auto }
.asw .model-options .sub { padding:9px; text-align:center }
@container (max-width:490px) {
  .asw .tr { grid-template-columns:var(--pick, ) [main] minmax(0,1fr) 76px 58px 24px; column-gap:5px; padding:0 3px 0 5px }
  .asw .tr button.key,.asw .tr button.reason { padding-left:13px }
  .asw .tr button.name { font-size:12px; gap:5px }
  .asw .name .keymask,.asw .site > .tr .name .model { display:none }
  .asw .params .form,.asw .proxy-form .form { grid-template-columns:1fr }
  .asw .tabs { gap:16px }
  .asw .stats { gap:12px }
  .asw .stats button { font-size:12px; gap:4px }
  .asw .form { gap:10px }
  .asw .manage-row { gap:2px }
  .asw .manage-row .bar { gap:0 }
  .asw .manage-row .group-title { gap:5px }
  .asw .manage-row button { padding:0 4px }
}
@container (max-width:375px) {
  .asw .upgrade .long { display:none }
  .asw .groupbar { gap:4px }
  .asw .tr { grid-template-columns:var(--pick, ) [main] minmax(0,1fr) 65px 49px 22px; column-gap:3px }
  .asw .tr .reason:not([aria-expanded=true]) time,.asw .tools .with-icon > span { display:none }
  .asw .tools button { width:var(--control); padding:0 }
  .asw .tr button.key { padding-left:7px }
  .asw .form { grid-template-columns:1fr }
  .asw .form.identity { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .asw .manage-row .group-title { min-width:80px }
  .asw .manage-row .row-controls { margin-left:auto }
  .asw .tabs { gap:13px }
  .asw .tabs.stats { gap:11px }
}
`
    const text = (value, cls = 'sub') => h('p', { className: cls }, value)
    const bar = (...children) => h('div', { className: 'bar' }, ...children)
    const footer = (cancel, busy, ...actions) => h('div', { className: 'footer' },
      button('取消', cancel, 'flat', busy), ...actions)
    const clock = time => new Date(time).toLocaleTimeString('zh-CN', { hour12: false })
    const button = (label, onClick, className = '', disabled = false, title = label) =>
      h('button', { type: 'button', onClick, className, disabled, title, 'aria-label': title }, label)
    const select = (values, value, set, label) => h('span', { className: 'select-box' },
      h('select', { value, 'aria-label': label, onChange: e => set(e.target.value) },
        Object.entries(values).map(([id, label]) => h('option', { key: id, value: id }, label))), icon('down', 14))

    const paths = {
      globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c6 5 6 15 0 20-6-5-6-15 0-20',
      direct: 'M4 12h16 M14 6l6 6-6 6',
      back: 'M19 12H5m7 7-7-7 7-7',
      more: 'M5 12h.1M12 12h.1M19 12h.1',
      eye: 'M2 12C6 3 18 3 22 12C18 21 6 21 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
      hide: 'M3 3l18 18M10 6c6-1 10 3 12 6l-3 4M6 6c-2 2-3 3-4 6 3 6 9 8 15 5M10 10a3 3 0 0 0 4 4',
      settings: 'M4 7h6m4 0h6M4 17h10m4 0h2M14 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
      transfer: 'M4 7h15m-5-5 5 5-5 5M20 17H5m5-5-5 5 5 5',
      edit: 'M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z',
      trash: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
      refresh: 'M20 4v6h-6 M4 20v-6h6 M20 10a8.2 8.2 0 0 0-15.5-2 M4 14a8.2 8.2 0 0 0 15.5 2',
      search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
      target: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 1v5 M12 18v5 M1 12h5 M18 12h5 M12 11v2',
      check: 'M4 5h16v15H4z M8 12l3 3 5-6',
      tick: 'm5 12 4 4 10-10', down: 'm5 9 7 7 7-7', up: 'm5 15 7-7 7 7', right: 'm9 5 7 7-7 7',
      history: 'M3 4v6h6 M3 10a9 9 0 1 1 1 7 M12 7v5l4 2',
      plus: 'M12 4v16 M4 12h16', import: 'M12 3v11 M7 9l5 5 5-5 M4 14v6h16v-6',
    }
    const icon = (name, size = 15) => h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
      h('path', { d: paths[name], stroke: 'currentColor', strokeWidth: name === 'more' ? 3.5 : 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    const action = (name, label, onClick, disabled, style = '', title = label) =>
      button(h('span', { className: 'with-icon' }, icon(name), h('span', null, label)), onClick, style, disabled, title)

    const eye = (shown, toggle) => button(icon(shown ? 'hide' : 'eye', 16),
      () => toggle(!shown), 'flat reveal', false, shown ? '隐藏密钥' : '显示密钥')
    const proxyModes = { default: '跟随 DSH 默认设置', direct: '强制直连', custom: '自定义代理' }
    const proxyTitle = proxy => proxy?.mode === 'custom' ? proxy.url || '自定义代理' : proxyModes[proxy?.mode ?? 'default']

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
        // 加载按钮被禁用时浏览器会触发失焦，快速返回的模型列表此时可能已经展开。
        if (!e.target.disabled && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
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
          button(icon('refresh', 16), load, 'square', loading || busy, loading ? '获取中…' :
            draft.imported ? '获取全部模型' : models.length ? '刷新模型' : '获取模型')),
        loading && h('small', { role: 'status' }, '正在获取模型…'),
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

    // 仅调整显示名称，保存配置和请求仍使用小写档位 ID。
    const efforts = { auto: '跟随会话', off: 'Off', minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Xhigh', max: 'Max' }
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
      const fields = h('div', { className: 'form' },
        number('context', '上下文长度'),
        number('output', '最大输出 Token'),
        choice('effort', '思考强度', efforts, fixed, v => v),
        choice('image', '图片输入', { auto: bulk ? '自动识别' : '自动 · ' + vision, yes: '支持', no: '不支持' },
          values.image == null ? 'auto' : values.image ? 'yes' : 'no', v => v === 'auto' ? null : v === 'yes'))
      const warning = preview?.error && text(preview.error, 'error')
      if (bulk) return h('div', { className: 'params' }, fields, warning,
        items.length > 0 && h(LimitTable, { items }))
      const customized = ['context', 'output'].some(key => modeOf(key) !== 'auto') || fixed !== 'auto' || values.image != null
      return h('details', { className: 'fold params' },
        h('summary', null, '模型参数', h('small', { className: 'summary-value', title: summary.join(' · ') },
          customized ? summary.join(' · ') : '自动识别'), icon('down', 14)),
        fields, warning,
        !!clipped && h('div', { className: 'note' }, '输出上限随上下文收窄至 ' + formatTokens(context) + '，实际还需扣除输入。'),
        h('div', { className: 'note bar split' },
          h('span', null, fixed === 'auto' ? '思考强度可在会话中选择，实际支持情况由中转站决定。'
            : '此密钥固定使用 ' + efforts[fixed] + '，优先于会话设置。'),
          button('恢复自动', () => patch(automatic), 'link')))
    }

    function Editor({ draft, set, choices, save, cancel, busy, call, groupOptions, paste = false }) {
      const [reveal, setReveal] = useState(false)
      const proxyEditor = h(ProxyEditor, { draft, set, call, busy, key: draft.provider || draft.baseURL })
      if (draft.ids) return h('div', { className: 'flow' },
        text(draft.params ? '仅修改指定的参数。自动识别和跟随 DSH 都按各自的模型取值。' : '选择「跟随 DSH 默认设置」可批量清除代理。'),
        draft.params ? h(ModelParams, { draft, set, call }) : proxyEditor,
        footer(cancel, busy, button('应用到 ' + draft.ids.length + ' 把密钥', save, 'primary', busy || !!draft.params && !Object.keys(draft.params).length)))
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
        h('div', { className: 'form identity' },
          draft.imported && (draft.id ? text('来自 DSH · ' + draft.provider) :
            field('DSH 提供商', select(Object.fromEntries(choices.map(c => [c.provider, c.name + ' · ' + c.provider])), draft.provider, choose), true)),
          field(paste ? '名称前缀' : '名称 / 备注', input('name', paste ? '默认用站点域名，自动编号' : '例如 主站'), !groupOptions),
          groupOptions && field('所属分组', select(groupOptions, draft.group ?? 'default', change('group'), '所属分组')),
          !draft.imported && field('API 协议', select(protocols, draft.api, change('api'), 'API 协议'), true),
          !draft.imported && field('基础 URL', input('baseURL', 'https://example.com/v1', 'url'), true),
          !draft.imported && !paste && h('div', { className: 'field wide' }, 'API Key',
            h('div', { className: 'key-input' },
              h('input', { 'aria-label': 'API Key', type: reveal ? 'text' : 'password', value: draft.key ?? '',
                placeholder: draft.id ? '留空保留原密钥' : '粘贴 API Key', spellCheck: false, autoComplete: 'new-password',
                onChange: e => change('key')(e.target.value) }), eye(reveal, setReveal))),
          paste && h('div', { className: 'field wide' },
            h('div', { className: 'bar split' }, 'API Key 列表', eye(reveal, setReveal)),
            h('textarea', { 'aria-label': 'API Key 列表', value: draft.keys ?? '', autoComplete: 'off', spellCheck: false,
              className: reveal || !draft.keys ? '' : 'masked', placeholder: '每行一把密钥，获取模型时只使用第一把',
              onChange: e => set({ ...draft, keys: e.target.value,
                key: e.target.value.trim().split(/\r?\n/, 1)[0].trim(), remote: undefined }) }))),
        h(ModelPicker, { draft, source, call, setModel, received, busy }),
        h('div', { className: 'advanced' },
          h(ModelParams, { draft, set, call }),
          h('details', { className: 'fold' },
            h('summary', null, '代理设置', h('small', { className: 'summary-value' }, proxyTitle(draft.proxy)), icon('down', 14)), proxyEditor),
          h('details', { className: 'fold' },
            h('summary', null, '余额查询', h('small', { className: 'summary-value' }, balances[draft.balance]), icon('down', 14)),
            h('div', { className: 'bar' }, '查询方式', select(balances, draft.balance, change('balance'), '余额查询')))),
        draft.imported && text('沿用 DSH 的地址和凭据。模型参数仅在轮换中生效。'),
        footer(cancel, busy, button(paste ? '预览导入' : draft.imported && !draft.id ? '确认导入' : '保存', save, 'primary', busy)))
    }

    const labels = { all: '全部状态', good: '正常', idle: '待命', bad: '异常', empty: '额度耗尽', off: '已停用' }
    function health(row, status) {
      if (!row.enabled) return 'off'
      const result = status[row.id]?.result
      if (result === '断流') return 'bad'
      if (result === '额度不足' || status[row.id]?.depleted) return 'empty'
      if (!result || result === '待命') return 'idle'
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
      else if (active && !(rows.length === 1 && status[current]?.result === '待命')) kind = 'current'
      else if (missing) kind = 'limited'
      else if (enabled.some(r => r.health === 'good')) kind = 'good'
      const result = rows.length === 1 && status[rows[0].id]?.result
      const label = kind === 'empty' ? '耗尽' : kind === 'current' ? '当前' : kind === 'limited' ? '部分异常' :
        (kind === 'bad' && tags[result]) || labels[kind]
      const detail = rows.length === 1 ? result : '已启用 ' + enabled.length + ' 项，异常或耗尽 ' + missing + ' 项'
      return h('span', { className: 'state ' + tone(kind, result), title: detail || label }, label)
    }

    // 站点折叠时只显示一条最新问题。展开后由每把密钥单独显示，避免重复。
    function Reason({ rows, status, test, busy }) {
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
      return h('div', { className: 'issue-row' },
        h('button', {
          type: 'button', className: 'reason ' + tone(row.health, result), 'aria-expanded': open,
          title: (open ? '收起原因' : '展开原因') + ' · ' + stamp, onClick: () => setOpen(!open),
        }, http && h('b', null, 'HTTP ' + http),
        h('span', { className: open ? 'body' : 'clip flex' }, detail),
        h('time', { title: stamp }, clock(time)), icon(open ? 'up' : 'down', 12)),
        // 折叠站点时只测试这条错误对应的密钥，避免请求整站。
        h('button', { type: 'button', className: 'link retest', disabled: busy, onClick: () => test(row.id),
          title: '向「' + row.name + '」发送一条简短模型请求，可能产生费用' }, '重新测试'))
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

    function GroupManager({ data, run, busy, finish }) {
      const [name, setName] = useState('')
      const [edit, setEdit] = useState(null)
      const [remove, setRemove] = useState(null)
      const create = () => run('createGroup', { name }, () => setName(''))
      return h('div', { className: 'card' },
        bar(h('input', { value: name, className: 'flex', 'aria-label': '新分组名称', placeholder: '新分组名称',
          onChange: e => setName(e.target.value), onKeyDown: e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && name.trim() && !busy) create()
          } }), action('plus', '新建分组', create, busy || !name.trim(), 'primary')),
        h('div', null, data.groups.map(({ id, name }, i) => {
          const active = id === data.activeGroup
          const move = position => run('moveGroup', { group: id, position })
          const update = () => run('renameGroup', { group: id, name: edit.value }, () => setEdit(null))
          return h('div', { className: 'bar manage-row', key: id },
            edit?.id === id ? h('div', { className: 'bar edit-name' },
              h('input', { autoFocus: true, value: edit.value, className: 'flex', 'aria-label': '修改分组名称',
                onChange: e => setEdit({ id, value: e.target.value }), onKeyDown: e => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && !busy) update()
                } }), button('保存', update, 'primary', busy || !edit.value.trim()), button('取消', () => setEdit(null))) :
            remove === id ? h('div', { className: 'bar' },
              text('删除「' + name + '」后，组内 API 将移入「未分组」。' + (active ? '同时启用「未分组」。' : '')),
              button('取消', () => setRemove(null)), button('确认删除', () => run('deleteGroup', { group: id }, () => setRemove(null)), 'danger', busy)) :
            h('div', { className: 'bar flex group-title' },
              h('span', { className: 'clip', title: name }, name), h('small', null, data.rows.filter(r => r.group === id).length + ' 把')),
            edit?.id !== id && remove !== id && h('div', { className: 'bar row-controls' },
              active ? h('span', { className: 'running' }, h('span', { className: 'dot' }), '已启用') :
                button('启用', () => run('activateGroup', { group: id }), 'flat', busy),
              button(icon('up'), () => move(i), 'flat small-action', busy || i === 0, '上移 ' + name),
              button(icon('down'), () => move(i + 2), 'flat small-action', busy || i === data.groups.length - 1, '下移 ' + name),
              button(icon('edit'), () => { setEdit({ id, value: name }); setRemove(null) }, 'flat small-action', busy || id === 'default', '改名 ' + name),
              button(icon('trash'), () => { setRemove(id); setEdit(null) }, 'flat small-action', busy || id === 'default', '删除 ' + name)))
        })),
        text('一次只启用一个分组。删除分组后，组内的 API 会移到「未分组」。'),
        h('div', { className: 'footer' }, button('完成', finish, 'primary', busy)))
    }

    function download(filename, content, type) {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([content], { type }))
      link.download = filename
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    }

    // 添加与文件迁移共用批量粘贴、预览和确认流程，各标签独立保留草稿。
    function EntryForms({ initial, save, call, run, busy, groupOptions, viewing, picked, cancel, imported, clearError }) {
      const [mode, setMode] = useState(initial ? 'manual' : 'file')
      const [manual, setManual] = useState(initial)
      const [native, setNative] = useState(null)
      const [catalog, setCatalog] = useState(null)
      const [content, setContent] = useState('')
      const [filename, setFilename] = useState('')
      const [pasting, setPasting] = useState(false)
      const [password, setPassword] = useState('')
      const [repeat, setRepeat] = useState('')
      const [group, setGroup] = useState('')
      const [draft, setDraft] = useState({ api: 'openai-completions', balance: 'auto', group: 'default' })
      const [scope, setScope] = useState(picked.length ? 'picked' : viewing)
      const [kind, setKind] = useState('backup')
      const [preview, setPreview] = useState(null)
      const [fileError, setFileError] = useState('')
      const file = useRef(null)
      const format = /^[{\[]/.test(content.trim()) ? 'json' : 'csv'
      const encrypted = kind === 'backup'
      function changeTab(id) {
        if (mode === id) return
        setMode(id)
        setPassword('')
        setRepeat('')
        setPreview(null)
        setFileError('')
        clearError()
        if (id === 'dsh' && !catalog?.length) {
          run('catalog', {}, ({ catalog }) => {
            setCatalog(catalog)
            const first = catalog[0]
            if (first) setNative({ imported: true, name: first.name, provider: first.provider, model: first.models[0], balance: 'auto' })
          })
        }
      }
      const tab = (id, label) => h('button', { type: 'button', 'aria-pressed': mode === id,
        disabled: busy, onClick: () => changeTab(id) }, label)
      const field = (name, control) => h('label', { className: 'field' }, name, control)
      const pass = (name, value, change) => field(name, h('input', { type: 'password', value, autoComplete: 'new-password',
        onChange: e => change(e.target.value) }))
      function check() {
        const { key, keys, ...defaults } = draft
        const request = mode === 'keys' ? { format: 'keys', content: keys ?? '', defaults, group: draft.group }
          : { format, content, group, password }
        run('previewImport', request, reply => setPreview({ ...reply, request }))
      }
      function saveFile() {
        const selection = scope === 'picked' ? { ids: picked.map(r => r.id) } : scope === 'all' ? {} : { group: scope }
        run('export', { ...selection, mode: kind, password: encrypted ? password : '' }, result => {
          const name = 'dsh-api-switch-' + kind + '-' + new Date().toISOString().slice(0, 10) + '.json'
          download(name, result.content, 'application/json')
          cancel()
        })
      }
      const sample = () => download('api-template.csv', '\uFEFF名称,基础地址,协议,API Key,模型,分组,启用\r\n示例,https://example.com/v1,openai-completions,,model-id,,是\r\n', 'text/csv;charset=utf-8')
      function review() {
        const { valid, total, duplicates, invalid, items, issues, newGroups } = preview
        return h('div', { className: 'flow' },
          h('div', { className: 'bar review-head' }, h('b', null, '共 ' + total + ' 条'), h('span', { className: 'ok' }, '可导入 ' + valid),
            h('small', null, '重复 ' + duplicates + ' · 无效 ' + invalid + ' · 新分组 ' + newGroups)),
          !!issues.length && h('details', { className: 'fold', open: invalid > 0 },
            h('summary', null, '将跳过 ' + issues.length + ' 条', icon('down')),
            h('div', { className: 'review' }, issues.map(i => h('p', { key: i.number }, '第 ' + i.number + ' 条 · ' + i.message)))),
          !!items.length && h('div', { className: 'review' }, items.map(i => h('div', { key: i.number, className: 'review-item' },
            h('span', null, h('b', null, i.name), ' · ', i.group), h('div', { className: 'sub' }, i.site + ' · ' + i.model)))),
          text('仅追加新条目，保留已有配置。请确认站点和分组可信后再导入。'),
          footer(cancel, busy, button('返回修改', () => { setPreview(null); clearError() }, '', busy),
            button('确认导入 ' + valid + ' 条', () => run('commitImport', preview.request, imported), 'primary', busy || (!valid && !newGroups))))
      }
      return h('div', { className: 'flow transfer' },
        initial ? h('div', { className: 'tabs' }, tab('manual', '手动添加'), tab('dsh', '从 DSH 导入'), groupOptions && tab('keys', '批量添加')) :
          h('div', { className: 'tabs' }, tab('file', '文件导入'), tab('keys', '批量粘贴'), tab('export', '导出配置')),
        preview ? review() :
        mode === 'manual' ? h(Editor, { key: mode, draft: manual, set: setManual, save: () => save(manual), busy, cancel, call, groupOptions }) :
        mode === 'dsh' ? native ? h(Editor, { key: mode, draft: native, choices: catalog, set: setNative,
          save: () => save(native), busy, cancel, call, groupOptions }) :
          !busy && text('请先在 DSH 模型设置中配置提供商和模型。') :
        mode === 'keys' ? h(Editor, { draft, set: setDraft, save: check, busy, cancel, call, groupOptions, paste: true }) :
        mode === 'export' ? h('div', { className: 'flow' },
          field('导出范围', select({ all: '全部分组', ...(picked.length && { picked: '已勾选的 ' + picked.length + ' 条' }),
            ...groupOptions }, scope, setScope, '导出范围')),
          field('导出方式', select({ backup: '完整备份 · 密码加密', template: '配置模板 · 不含密钥和代理密码' }, kind, setKind, '导出方式')),
          encrypted && h('div', { className: 'form' }, pass('备份密码', password, setPassword), pass('确认密码', repeat, setRepeat)),
          encrypted && repeat && password !== repeat && text('两次输入的密码不一致。', 'error'),
          text(encrypted ? '备份包含插件保存的密钥和代理密码，请妥善保管备份密码。' :
            '模板不含密钥和代理密码，导入前请补齐相应字段。'),
          text('DSH 模型仅保留提供商引用，需在新设备上配置同名提供商。'),
          footer(cancel, busy, button('导出 JSON', saveFile, 'primary', busy || (encrypted && (!password.trim() || password !== repeat))))) :
        h('div', { className: 'flow' },
          !filename && !pasting && button(h('span', { className: 'flow' },
            h('span', { className: 'with-icon' }, icon('import', 17), '选择文件'), h('small', null, '支持 JSON 和 CSV')),
          () => file.current.click(), 'upload', busy, '选择文件'),
          h('input', { type: 'file', hidden: true, ref: file, accept: '.json,.csv', onChange: async e => {
            const source = e.target.files[0]
            if (!source) return
            e.target.value = ''
            setFileError('')
            setPasting(false)
            setFilename('')
            setContent('')
            setPassword('')
            try { setContent(await source.text()); setFilename(source.name); clearError() }
            catch { setFileError('文件读取失败，请重新选择。') }
          } }),
          fileError && text(fileError, 'error'),
          filename ? h('div', { className: 'bar file-pill' }, h('span', { className: 'flex clip', title: filename }, filename),
            button('查看内容', () => { setFilename(''); setPasting(true) }, 'link flat'),
            button('移除', () => { setFilename(''); setContent(''); setPassword(''); clearError() }, 'flat')) :
          pasting && h('textarea', { autoFocus: true, value: content, 'aria-label': '文件内容', autoComplete: 'off', spellCheck: false,
            placeholder: '也可直接粘贴 JSON 或带表头的 CSV 内容', onChange: e => setContent(e.target.value) }),
          !filename && h('div', { className: 'file-actions' },
            pasting ? button('选择文件', () => file.current.click(), 'link flat', busy)
              : button('粘贴文本', () => setPasting(true), 'link flat', busy),
            button('下载 CSV 示例', sample, 'link flat')),
          field('导入到', select({ '': '按文件分组，缺省放入「未分组」', ...groupOptions }, group, setGroup, '导入到')),
          format === 'json' && /"encrypted"\s*:\s*true/.test(content) && pass('备份密码', password, setPassword),
          text('预览时会检查重复项和无效行。确认后自动创建缺少的分组并追加新配置。'),
          footer(cancel, busy, button('预览导入', check, 'primary', busy || !content.trim()))))
    }

    function Updates({ info, run, busy, error, cancel }) {
      const { current, latest, available, checked, auto, notes, download, details, notify, method, install } = info
      busy ||= install?.busy
      const restart = install?.phase === 'restart'
      const stale = !busy && !restart && current !== clientVersion
      const failed = ['rollback', 'failed'].includes(install?.phase)
      const hint = method === 'link' ? '校验安装包并备份当前目录，模型请求结束后自动加载。' :
        method === 'git' ? '请求结束后由 DSH 安装正式版对应的 Git 提交。' :
        download ? '此安装方式暂不支持一键更新，请下载 ZIP 手动安装。' : '该版本暂未提供安装包，请查看发布详情。'
      const configure = patch => run('updatePreferences', patch)
      const stamp = checked && new Date(checked).toLocaleString('zh-CN', { hour12: false })
      const summary = restart ? '等待重启 DSH' : available ? '发现新版本 v' + latest : !latest ? '尚未检查' :
        latest === current ? '已是最新版本' : '当前版本高于最新正式版'
      const external = { target: '_blank', rel: 'noopener noreferrer' }
      return h('div', { className: 'card' },
        h('div', { className: 'update-row' },
          h('div', null, h('h3', null, error ? '上次检查结果' : summary),
            text('当前版本 v' + current + (latest ? '　最新版本 v' + latest : ''))),
          action('refresh', '立即检查', () => run('checkUpdate'), busy, 'flat link')),
        h('div', { className: 'update-row' },
          h('div', null, '自动检查更新', text('启动时及之后每 24 小时检查 GitHub 正式版')),
          h('button', { type: 'button', className: 'switch', role: 'switch', 'aria-checked': auto,
            'aria-label': '自动检查更新', disabled: busy, onClick: () => configure({ auto: !auto }) })),
        available && !restart && h('div', { className: 'update-row' },
          h('div', { className: 'flex' },
            h('div', { className: 'bar split' }, h('b', null, '更新内容'),
              button(notify ? '忽略此版本' : '恢复提醒', () => configure({ ignored: notify ? latest : null }), 'flat', busy)),
            h('div', { className: 'release-notes' }, notes || '此版本没有附带更新说明。'),
            !install?.busy && text(hint))),
        (stale || install) && h('div', { className: 'update-status' + (failed ? ' error' : ''), role: 'status' },
          stale ? '后台 v' + current + '，界面 v' + clientVersion + '。请刷新界面以同步版本。' : install.message,
          install?.busy && h('progress', { 'aria-label': install.message })),
        h('div', { className: 'bar split update-actions' },
          h('small', null, stamp ? '上次检查　' + stamp : '暂无成功检查记录'),
          h('div', { className: 'bar update-actions' },
            h('a', { ...external, className: 'release-link', href: details }, '发布详情', icon('right', 13)),
            download && !restart && h('a', { ...external, className: 'release-link', href: download }, '下载 ZIP'),
            restart ? button('稍后重启', cancel) : stale ? button('刷新界面', () => window.location.reload(), 'primary') :
              method && button(install?.busy ? '更新中…' : '立即更新', () => run('installUpdate', { version: latest }), 'primary', busy))))
    }

    function Panel({ call }) {
      const [data, setData] = useState(null)
      const [notice, setNotice] = useState('')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState('')
      const [refreshing, setRefreshing] = useState(false)
      const [draft, setDraft] = useState(null)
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
      const [view, setView] = useState(null)
      const [destination, setDestination] = useState('default')
      const scroll = useRef(null)
      const more = useRef(null)
      const version = useRef(0)
      const folders = data?.groups ?? []
      // DSH 可能先更新面板，重启前旧服务仍能管理原有 API，但没有分组和导入导出接口。
      const groupOptions = data?.groups && Object.fromEntries(folders.map(g => [g.id, g.name]))
      const viewing = groupOptions?.[view] ? view : data?.activeGroup
      const active = viewing === data?.activeGroup
      const rows = data?.rows.filter(r => r.group === viewing) ?? []
      const groups = data ? groupsOf({ rows, status: data.status }) : []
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
      // 浏览和启用分离。查看其他组只影响面板，不改变对话的轮换范围。
      function browse(group) {
        setView(group)
        setQuery('')
        setFilter('all')
        setBatchMode(false)
        resetResults()
      }
      useEffect(() => {
        if (menu !== 'more') return
        const dismiss = event => { if (!more.current?.contains(event.target)) setMenu(null) }
        document.addEventListener('pointerdown', dismiss)
        return () => document.removeEventListener('pointerdown', dismiss)
      }, [menu])
      // 按组内完整的站点顺序定位，自动清除会遮住目标的筛选并翻到对应密钥页。
      function locate(id, source = data, siteOnly = false) {
        const folder = source.rows.find(r => r.id === id)?.group
        if (folder !== viewing) browse(folder)
        const all = groupsOf({ rows: source.rows.filter(r => r.group === folder), status: source.status })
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
        setBusy(({ checkUpdate: '正在检查更新', installUpdate: '正在准备更新', test: '正在测试连接', catalog: '正在读取模型', previewImport: '正在检查配置',
          commitImport: '正在导入配置', export: '正在生成备份' })[action] || '正在更新')
        try {
          const reply = await call({ ...payload, action })
          if (ticket !== version.current) return
          if (reply.error) return setError(reply.error)
          if (reply.rows) setData(reply)
          else if (reply.updates) setData(old => ({ ...old, updates: reply.updates }))
          if (reply.notice) {
            setNotice(reply.notice)
            // 测试提示是当次反馈，避免状态恢复后顶部还留着旧故障。
            if (action === 'test') setTimeout(() => {
              if (ticket === version.current) setNotice('')
            }, 6000)
          }
          done?.(reply)
        } catch { setError('无法连接自动轮换插件，请检查插件是否已启用。') }
        finally { if (ticket === version.current) setBusy('') }
      }
      useEffect(() => {
        run('get', {}, result => {
          const missing = result.rows.some(r => r.group === result.activeGroup && r.enabled && r.balance !== 'off' && !result.status[r.id]?.checked)
          if (missing) refresh()
        })
      }, [])
      const updating = data?.updates?.install?.busy
      useEffect(() => {
        if (busy || (draft && draft.screen !== 'updates') || !data) return
        const timer = setInterval(async () => {
          const ticket = version.current
          try {
            const latest = await call({ action: updating ? 'updateStatus' : 'get' })
            if (ticket !== version.current) return
            if (latest.rows) setData(latest)
            else if (latest.updates) setData(old => ({ ...old, updates: latest.updates }))
          } catch { /* 临时断连后下一次轮询恢复。 */ }
        }, updating ? 800 : 6000)
        return () => clearInterval(timer)
      }, [busy, draft, !!data, updating])
      function edit(row) {
        closeActions()
        setError('')
        setNotice('')
        setDraft(row)
      }
      function add(template) {
        // 同站新增只预填连接信息，不继承旧条目的 ID、凭据或 DSH 路由。
        edit({ screen: 'add', initial: { name: template?.name ?? '', baseURL: template?.baseURL ?? '', model: template?.model ?? '',
          api: protocols[template?.api] ? template.api : 'openai-completions', balance: template?.balance ?? 'auto',
          contextMode: template?.contextMode, outputMode: template?.outputMode,
          context: template?.context, output: template?.output, image: template?.image, effort: template?.effort } })
      }
      function save(fields = draft) {
        if (fields.ids) return run(fields.params ? 'setParams' : 'setProxy', fields, () => {
          setDraft(null)
          setSelected(new Set())
          setBatchMode(false)
        })
        run('save', fields, result => {
          setDraft(null)
          const row = result.rows.find(r => r.id === result.saved)
          locate(result.saved, result)
          if (row?.group === result.activeGroup && row.enabled && row.balance !== 'off') refresh([row])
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
          groupOptions && button('移动分组', () => {
            setDestination(folders.find(g => g.id !== viewing)?.id ?? 'default')
            edit({ screen: 'move', ids: ids(list) })
          }, '', !!busy || folders.length < 2),
          button('刷新余额', () => refresh(list), '', refreshing || list.every(r => r.balance === 'off')),
          button('删除', () => remove(list), 'danger', !!busy))
      }
      function menuButton(id, label) {
        return h('button', { type: 'button', 'aria-expanded': menu === id, 'aria-label': label, title: label,
          className: 'more', onClick: () => { setConfirm(null); setMenu(menu === id ? null : id) } }, icon('more', 17))
      }
      const test = id => run('test', { id })
      const reason = list => h(Reason, { rows: list, status: data.status, test, busy: !!busy })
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
            bar(active && row.enabled && id !== data.current && button('设为当前', () => run('select', { id }), 'primary', !!busy),
              button('测试', () => test(id), '', !!busy, '发送一条简短模型请求，可能产生费用'),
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
            h('button', { type: 'button', className: 'name key', title: description,
              onClick: () => setMenu(menu === id ? null : id) },
              h('span', { className: 'clip' }, row.name, h('span', { className: 'model' }, ' · ' + row.model)),
              h(ProxyMark, { proxy: row.proxy }), h('span', { className: 'keymask' }, row.keyMask),
              row.imported && h('small', { className: 'link' }, 'DSH')),
            amount(row),
            h(State, { rows: [row], current: data.current, status: data.status }),
            menuButton(id, '密钥操作 ' + row.name + ' ' + row.keyMask),
            reason([row])),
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
          h('div', { className: 'tr' + (active && !open ? ' active' : ''), 'data-row': site },
            check(matches, '选择本站匹配的全部密钥 ' + name),
            h('button', { type: 'button', className: 'name', 'aria-expanded': open, title: site, onClick: toggle },
              icon(open ? 'down' : 'right', 13), h('span', { className: 'clip' }, name),
              group.rows.length > 1 && h('span', { className: 'quantity' },
                '(' + (matches.length === group.rows.length ? matches.length : matches.length + '/' + group.rows.length) + ')'),
              !open && matches.length === 1 && h('span', { className: 'clip model' }, matches[0].model),
              !open && matches.length === 1 && h(ProxyMark, { proxy: matches[0].proxy })),
            !open && matches.length === 1 ? amount(matches[0]) : h('span', { className: 'amount sub' }, !open && '—'),
            open ? h('span') : h(State, { rows: matches, current: data.current, status: data.status }),
            menuButton(site, '站点操作 ' + name),
            !open && reason(matches)),
          menu === site && actions(group),
          open && matches.slice(index * size, (index + 1) * size).map(r => keyRow(r, group)),
          open && pager(matches.length, size, index, jump))
      }

      const healths = groups.flatMap(g => g.rows.map(r => r.health))
      const total = kind => healths.filter(value => value === kind).length
      const selectedPage = visible.flatMap(group => group.matches)
      const manual = confirm?.filter(r => !r.imported).length
      const cancel = () => { setDraft(null); setError('') }
      function renderDraft() {
        if (draft.screen === 'updates') return h(Updates, { info: data.updates, run, busy: !!busy, error, cancel })
        if (draft.screen === 'groups') return h(GroupManager, { data, run, busy: !!busy, finish: () => {
          cancel()
          browse(data.activeGroup)
        } })
        if (draft.screen === 'move') return h('div', { className: 'card' },
          h('label', { className: 'field' }, '目标分组', select(Object.fromEntries(folders.filter(g => g.id !== viewing)
            .map(g => [g.id, g.name])), destination, setDestination, '目标分组')),
          text('保留密钥和模型参数，当前启用的分组不变。'),
          footer(cancel, !!busy, button('确认移动', () => run('setGroup', { group: destination, ids: draft.ids }, () => {
            cancel()
            browse(destination)
            setNotice('已移动 ' + draft.ids.length + ' 把密钥至「' + groupOptions[destination] + '」。')
          }), 'primary', !!busy)))
        if (draft.screen === 'history') return data.log.length ? h('ol', { className: 'timeline' }, data.log.map((event, i) =>
          h('li', { key: i }, h('time', null, clock(event.time)), h('span', null, event.text)))) : text('本次启动后还没有切换记录。')
        if (draft.screen === 'transfer' || draft.screen === 'add') return h(EntryForms, { initial: draft.initial, save, run, call, busy: !!busy, groupOptions, viewing,
          picked, cancel, clearError: () => setError(''), imported: result => {
            cancel()
            const first = result.rows.find(r => r.id === result.saved)
            browse(result.activeGroup !== data.activeGroup ? result.activeGroup : first?.group ?? result.activeGroup)
          } })
        return h(Editor, { draft, set: setDraft, save: () => save(draft), call, cancel, groupOptions, busy: !!busy })
      }
      const titles = { add: '添加 API', groups: '管理分组', transfer: '导入导出', history: '最近切换记录', move: '移动分组', updates: '检查更新' }
      const update = data?.updates
      const title = draft ? titles[draft.screen] ?? (draft.ids ? draft.params ? '批量设置模型参数' : '批量设置代理' : '编辑 API') : 'API 自动轮换'
      return h('section', { className: 'asw', onKeyDown: e => {
        if (e.key === 'Escape' && !busy && (draft || menu || confirm)) {
          e.stopPropagation()
          closeActions()
          cancel()
        }
      } }, h('style', null, css),
        h('div', { className: 'bar header split' },
          h('div', { className: 'caption' }, draft && button(icon('back', 18), cancel, 'back flat', !!busy, '返回'),
            h('h2', null, title),
            !draft && update?.notify && button(h('span', null, h('span', { className: 'long' }, '发现新版本 '), 'v' + update.latest),
              () => edit({ screen: 'updates' }), 'upgrade link', !!busy, '发现新版本 v' + update.latest)),
          data && !draft && bar(action('plus', '添加', () => add(), !!busy, 'primary', '添加 API'),
            h('div', { className: 'popover', ref: more }, menuButton('more', '更多操作'),
              menu === 'more' && h('div', { className: 'popup' },
                groupOptions && action('transfer', '导入导出', () => edit({ screen: 'transfer' }), !!busy, 'flat'),
                action('history', '最近切换记录', () => edit({ screen: 'history' }), !!busy, 'flat'),
                update && action('refresh', '检查更新', () => {
                  edit({ screen: 'updates' })
                  run('checkUpdate')
                }, !!busy, update.notify ? 'flat has-update' : 'flat'))))),
        busy && h('div', { role: 'status' }, text(busy + '…'), h('progress', { 'aria-label': busy })),
        error && h('div', { role: 'alert', className: 'error' }, error, !data && button('重试', () => run('get'))),
        notice && !draft && h('div', { className: 'notice' }, h('span', { role: 'status' }, notice), button('×', () => setNotice(''), 'flat', false, '关闭提示')),
        !draft && update?.install && h('div', { className: 'notice' },
          h('span', { role: 'status' }, !updating && update.current !== clientVersion && update.install.phase !== 'restart' ?
            '界面版本与后台不一致，请刷新界面。' : update.install.message),
          button('更新详情', () => edit({ screen: 'updates' }), 'flat link')),
        draft && renderDraft(),
        !draft && data && !groupOptions && text('DSH 正在运行旧版插件。请在任务结束后完全退出并重新打开 DSH，启用分组和导入导出。'),
        !draft && groupOptions && h('div', { className: 'groupbar' },
          select(groupOptions, viewing, browse, '浏览分组'),
          active ? h('span', { className: 'running' }, h('span', { className: 'dot' }), '已启用') :
            button('启用此组', () => run('activateGroup', { group: viewing }), 'link', !!busy),
          action('settings', '管理分组', () => edit({ screen: 'groups' }), !!busy, 'manage flat')),
        !draft && groupOptions && !rows.length && h('div', { className: 'card empty' }, h('h3', null, '此分组暂无 API'),
          text('添加或导入时选择「' + groupOptions[viewing] + '」，也可从其他分组批量移动。')),
        !draft && !!rows.length && h('div', { className: 'tabs stats', role: 'group', 'aria-label': '状态筛选' },
          ['all', 'good', 'bad', 'empty', 'idle', 'off'].map(kind => {
            const label = kind === 'all' ? '全部' : kind === 'empty' ? '耗尽' : labels[kind]
            const count = kind === 'all' ? rows.length : total(kind)
            if (!count && filter !== kind && (kind === 'idle' || kind === 'off')) return null
            return h('button', {
              type: 'button', key: kind, className: count ? tone(kind) : '', 'aria-pressed': filter === kind,
              title: label + ' · ' + count + ' 把密钥',
              onClick: () => {
                if (kind === 'all') setQuery('')
                filterBy(filter === kind ? 'all' : kind)
              },
            }, label, h('span', { className: 'count' }, count))
          })),
        !draft && !!rows.length && h('div', { className: 'bar tools' },
          h('label', { className: 'search-box' }, icon('search'),
            h('input', { className: 'search', type: 'search', placeholder: '搜索站点、模型或密钥尾号', 'aria-label': '搜索',
              value: query, onChange: e => { setQuery(e.target.value); resetResults() } })),
          button(icon('refresh', 16), () => refresh(rows.filter(r => r.enabled)), 'square', refreshing, refreshing ? '刷新中…' : '刷新余额'),
          action('check', batchMode ? '退出' : '批量', toggleBatch, !!busy, batchMode ? 'selected' : '', batchMode ? '退出批量' : '批量管理')),
        !draft && confirm && h('div', { className: 'batch warn', role: 'alert' },
          text('确认删除 ' + (confirm.length === 1 ? confirm[0].name + ' ' + confirm[0].keyMask : countKeys(confirm)) + '？' +
            (manual ? '将清除插件保存的 ' + manual + ' 份凭据。' : '') + (manual < confirm.length ? 'DSH 原配置保留。' : '')),
          bar(button('取消', closeActions), button('确认删除', () => batch('delete', confirm), 'danger', !!busy))),
        !draft && !confirm && !!picked.length && h('div', { className: 'batch' },
          h('div', { className: 'bar split' }, h('b', null, '已选 ' + picked.length), controls(picked, false),
            button('取消选择', () => setSelected(new Set()), 'flat'))),
        !draft && !!rows.length && h('div', { className: batchMode ? 'table batch-mode' : 'table' },
          h('div', { className: 'tr th' }, check(selectedPage, '选择本页站点的全部匹配密钥'),
            h('div', { className: 'heading' }, '站点 / 模型',
              active && data.current && button(icon('target', 14), () => locate(data.current), 'locate', false, '定位当前')),
            h('span', { className: 'amount' }, '余额'),
            h('span', { className: 'mid' }, '状态'), h('span')),
          h('div', { className: 'scroll', ref: scroll },
            visible.length ? visible.map(siteRow) : h('div', { className: 'empty' }, text('没有符合条件的密钥。'),
              button('清除筛选', () => { setQuery(''); setFilter('all'); resetResults() }, 'link flat'))),
          pager(results.length, size, currentPage, go, n => { setSize(n); resetResults() })))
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
