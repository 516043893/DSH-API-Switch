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
.asw .tools select { padding-inline:6px }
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
.asw .timeline summary { display:flex; gap:7px; align-items:center; font-size:12px; list-style:none }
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
  .asw .tools select { margin-right:auto }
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
    const select = (values, value, set, label) => h('select', { value, 'aria-label': label, onChange: e => set(e.target.value) },
      Object.entries(values).map(([id, label]) => h('option', { key: id, value: id }, label)))

    const paths = {
      all: 'M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5',
      good: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7.5 12l3 3 6-6',
      idle: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
      bad: 'M10.35 4a1.9 1.9 0 0 1 3.3 0l8.1 14a1.9 1.9 0 0 1-1.65 2.85H3.9A1.9 1.9 0 0 1 2.25 18z M12 9v4 M12 16.5h.01',
      empty: 'M19 8V4H5a2.5 2.5 0 0 0 0 5h16v11H5a2.5 2.5 0 0 1-2.5-2.5v-11 M21 12h-4a2 2 0 0 0 0 4h4',
      refresh: 'M20 4v6h-6 M4 20v-6h6 M20 10a8.2 8.2 0 0 0-15.5-2 M4 14a8.2 8.2 0 0 0 15.5 2',
      search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
      target: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 1v5 M12 18v5 M1 12h5 M18 12h5 M12 11v2',
      check: 'M4 5h16v15H4z M8 12l3 3 5-6',
      down: 'm5 9 7 7 7-7', up: 'm5 15 7-7 7 7', right: 'm9 5 7 7-7 7',
      history: 'M3 4v6h6 M3 10a9 9 0 1 1 1 7 M12 7v5l4 2',
      plus: 'M12 4v16 M4 12h16', import: 'M12 3v11 M7 9l5 5 5-5 M4 14v6h16v-6',
    }
    const icon = (name, size = 15) => h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
      h('path', { d: paths[name], stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    const action = (name, label, onClick, disabled, style = '', title = label) =>
      button(h('span', { className: 'with-icon' }, icon(name), h('span', null, label)), onClick, style, disabled, title)

    function Editor({ draft, set, choices, save, cancel, busy }) {
      const change = field => value => set({ ...draft, [field]: value })
      const field = (label, input, wide) => h('label', { className: 'field' + (wide ? ' wide' : '') }, label, input)
      const input = (key, placeholder, type = 'text') => h('input', {
        type, placeholder, value: draft[key] ?? '', autoComplete: type === 'password' ? 'new-password' : 'off',
        spellCheck: false, onChange: e => change(key)(e.target.value),
      })
      const source = choices.find(c => c.provider === draft.provider)
      const choose = provider => {
        const item = choices.find(c => c.provider === provider)
        set({ ...draft, provider, name: item.name, model: item.models[0] })
      }
      return h('div', { className: 'card' },
        h('h3', null, draft.id ? '编辑密钥' : draft.imported ? '从 DSH 导入' : '添加站点或密钥'),
        h('div', { className: 'form' },
          draft.imported && (draft.id ? text('来自 DSH · ' + draft.provider) :
            field('DSH 提供商', select(Object.fromEntries(choices.map(c => [c.provider, c.name + ' · ' + c.provider])), draft.provider, choose), true)),
          field('名称 / 备注', input('name', '例如 主站')),
          field('实际模型 ID', source && !draft.id
            ? select(Object.fromEntries(source.models.map(m => [m, m])), draft.model, change('model'))
            : input('model', '例如 deepseek-v4-pro')),
          !draft.imported && field('基础 URL', input('baseURL', 'https://example.com/v1', 'url'), true),
          !draft.imported && field('API 协议', select(protocols, draft.api, change('api'))),
          !draft.imported && field('API Key', input('key', draft.id ? '留空保留原密钥' : '仅由 DSH 保存', 'password')),
          field('余额查询', select(balances, draft.balance, change('balance'))),
          !draft.imported && h('label', { className: 'bar' },
            h('input', { type: 'checkbox', checked: !!draft.image, onChange: e => change('image')(e.target.checked) }), '支持图片输入')),
        !draft.imported && h('details', null, h('summary', null, '模型参数'),
          h('div', { className: 'form' }, field('上下文长度', input('context', '', 'number')), field('最大输出', input('output', '', 'number')))),
        text(draft.imported ? '使用 DSH 原有地址和凭据。删除此条目不会影响原配置。' : '填写 API 基础地址，省略 /chat/completions 等请求路径。'),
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
      额度不足: '耗尽', 鉴权失败: '失效', 请求限流: '限流', 请求超时: '超时', 连接失败: '离线',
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
          context: template?.context ?? 131072, output: template?.output ?? 8192, image: !!template?.image })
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
              state?.result, state?.amount, state?.checked && clock(state.checked)].filter(Boolean).join(' · ')),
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
              h('b', null, row.keyMask), h('span', { className: 'clip' }, row.name, h('span', { className: 'model' }, ' · ' + row.model)),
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
              icon(open ? 'down' : 'right', 13), h('span', { className: 'clip' }, name)),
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
        draft && h(Editor, { draft, set: setDraft, choices, save, cancel: () => { setDraft(null); setError('') }, busy: !!busy }),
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
