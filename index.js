import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createRotation, dispatchOptions, failureInfo, ordered, PROVIDER, siteKey } from './rotation.js'
import { queryBalance } from './balance.js'
import { levels, modelSpec, modelInspector, modelEntry, hostLimits, dshLimits } from './models.js'
import { createNetwork } from './proxy.js'
import { createUpdates, current as runningVersion } from './updates.js'
import { exportConfig, importFlag, InputError, readConfig, requireValue } from './transfer.js'

export const name = 'dsh-api-switch'
export const inject = ['llm', 'piAiProviders', 'credentials', 'typert']
const protocols = ['openai-completions', 'openai-responses', 'anthropic-messages', 'google-generative-ai']
const prefix = 'asw-'
const ungrouped = 'default'
const recoveryMinutes = { 请求限流: 1, 服务异常: 5, 请求超时: 5, 连接失败: 5, 空响应: 5 }
const keyRef = row => 'DSH_API_SWITCH_' + row.id.replaceAll('-', '').toUpperCase()
const newProxyRef = () => 'DSH_API_PROXY_' + randomUUID().replaceAll('-', '').toUpperCase()

// 配置升级只补充分组，不改变已有条目的 ID、顺序、开关或凭据引用。
function grouped({ rows, groups, activeGroup = ungrouped, current }) {
  if (!groups) {
    groups = [{ id: ungrouped, name: '未分组' }]
    rows = rows.map(row => ({ ...row, group: ungrouped }))
  }
  const enabled = Map.groupBy(rows.filter(r => r.enabled), row => row.group)
  groups = groups.map(group => {
    const list = enabled.get(group.id) ?? []
    const id = group.id === activeGroup ? current ?? group.current : group.current
    return { ...group, current: list.some(row => row.id === id) ? id : list[0]?.id ?? null }
  })
  return { rows, groups, activeGroup, current: groups.find(g => g.id === activeGroup).current }
}

function newGroup(name, groups) {
  name = name?.trim()
  requireValue(name, '请输入分组名称。')
  requireValue(!groups.some(g => g.name === name), '分组名称已存在。')
  return { id: randomUUID(), name, current: null }
}

// 代理密码只写入 DSH 凭据服务。修改代理地址或账号时绝不沿用旧密码。
function parseProxy(input, old) {
  if (!input || input.mode === 'default') return undefined
  if (input.mode === 'direct') return { mode: 'direct' }
  const url = URL.parse(input.url?.trim())
  requireValue(input.mode === 'custom' && url && ['http:', 'https:'].includes(url.protocol) &&
    !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash,
    '请填写 HTTP 或 HTTPS 代理地址，例如 http://127.0.0.1:7890。账号和密码请单独填写。')
  const username = input.username?.trim() || ''
  requireValue(!username.includes(':') && (!input.password || username), '请填写代理用户名，用户名不能包含冒号。')
  const proxy = { mode: 'custom', url: url.origin, username }
  if (!input.password && !input.clearPassword && old?.url === proxy.url && old.username === username && old.ref) {
    proxy.ref = old.ref
  }
  return proxy
}

function publicProxy(proxy) {
  if (!proxy) return { mode: 'default' }
  const { ref, ...visible } = proxy
  return { ...visible, hasPassword: !!ref }
}

function canRoute(row, connection) {
  if (!row.imported) return true
  // 无法确认使用 HTTP 请求的外部适配器不发起请求，避免绕过指定代理。
  return !connection.transport?.startsWith('websocket') &&
    (protocols.includes(connection.api) || (!connection.api &&
      ['deepseek-official', 'deepseek', 'openai', 'anthropic', 'google'].includes(row.provider)))
}

function siteURL(value) {
  const url = URL.parse(value?.trim())
  requireValue(url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash,
    '请输入完整的基础 URL，不要包含密钥、查询参数或锚点。')
  return url
}

// 只用固定的模型列表路径。分页参数由本站返回，不能将凭据发送到下一页链接或重定向地址。
async function fetchModels(request, base, api, key) {
  const google = api === 'google-generative-ai'
  const anthropic = api === 'anthropic-messages'
  const headers = google ? { 'x-goog-api-key': key } : anthropic
    ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : { Authorization: 'Bearer ' + key }
  const root = base.href.replace(/\/+$/, '')
  const version = /\/v\d+(beta\d*|alpha\d*)?$/i.test(root) ? '' : google ? '/v1beta' : anthropic ? '/v1' : ''
  const url = new URL(root + version + '/models')
  const signal = AbortSignal.timeout(12000)
  const models = new Map()
  const pages = new Set()
  while (!pages.has(url.href)) {
    pages.add(url.href)
    const response = await request(url.href, { headers, redirect: 'error', signal })
    // OpenAI 兼容站点既有直接提供 /models 的，也有只开放 /v1/models 的。
    if (response.status === 404 && !google && !anthropic && base.pathname === '/' && url.pathname === '/models') {
      url.pathname = '/v1/models'
      continue
    }
    if (!response.ok) {
      const reason = { 401: '请检查 API Key。', 403: '当前密钥没有访问权限。', 404: '请检查基础 URL 或手动输入模型 ID。',
        429: '请求过于频繁，请稍后再试。' }[response.status]
      throw new InputError('获取模型失败（HTTP ' + response.status + '）。' + (reason ?? '请检查站点和协议设置。'))
    }
    const body = await response.json().catch(() => null)
    let items = body?.data ?? body?.models ?? body
    if (items !== body && items && !Array.isArray(items) && typeof items === 'object') {
      items = Object.entries(items).map(([id, fields]) => ({ ...fields, id }))
    }
    requireValue(Array.isArray(items), '站点返回的模型列表格式不支持，请检查地址或手动输入模型 ID。')
    for (const item of items) {
      const id = typeof item === 'string' ? item : item?.id ?? item?.name
      if (typeof id !== 'string' || !id.trim()) continue
      const name = google ? id.trim().replace(/^models\//, '') : id.trim()
      models.set(name, { ...models.get(name), ...modelSpec(item) })
    }
    const cursor = google ? body.nextPageToken : body.has_more && body.last_id
    if (!cursor || !items.length) break
    url.searchParams.set(google ? 'pageToken' : anthropic ? 'after_id' : 'after', cursor)
  }
  return models
}

function makeRow(input, old) {
  const id = old?.id ?? randomUUID()
  const imported = Boolean(old ? old.imported : input.provider)
  const row = {
    id, name: input.name?.trim(), model: input.model?.trim(),
    provider: old?.provider ?? (imported ? input.provider : prefix + id),
    imported, enabled: old?.enabled ?? true, balance: input.balance ?? 'auto', group: input.group || old?.group || ungrouped,
  }
  requireValue(row.name && row.model, '请输入站点名称和模型 ID。')
  requireValue(['auto', 'new', 'one', 'deepseek', 'off'].includes(row.balance), '请选择余额查询方式。')
  if (imported) return row

  const url = siteURL(input.baseURL)
  row.baseURL = url.href.replace(/\/+$/, '')
  row.api = input.api
  requireValue(protocols.includes(row.api), '请选择协议。')
  requireValue(old || input.key?.trim(), '请填写 API Key。')
  if (old && new URL(old.baseURL).origin !== url.origin) {
    requireValue(input.key?.trim(), '已更改站点地址，请重新填写该站的 API Key。')
    // 更换域名时用新的凭据引用，旧的请求不会拿到新站点的密钥。
    row.id = randomUUID()
    row.provider = prefix + row.id
  }
  return row
}

function profile(row, connection, defaults) {
  const { baseURL, api, ref, config } = connection
  const original = config?.models?.find(m => m.id === row.model)
  return {
    displayName: '轮换 · ' + row.name, baseURL, api, apiKeyEnv: ref,
    models: [modelEntry(row, original, dshLimits(row, config, defaults))],
    ...(config?.compat && { compat: config.compat }),
    retryPolicy: { mode: 'normal', maxRetries: 0 },
    streamIdleTimeoutMs: 90000,
  }
}

// 一批导入项共用一次 DSH 配置读取。地址和凭据跟随原提供商，永远不写入导入记录。
function connectionLookup(ctx, rows) {
  const imported = new Map()
  if (rows.some(row => row.imported)) {
    const settings = ctx.get('settings')?.describe({ redactSecrets: true }) ?? []
    const values = new Map(settings.map(item => [item.ns, item.value]))
    for (const entry of ctx.llm.listConfigurableProviders()) {
      const config = entry.settingsPath.reduce((node, key) => node?.[key], values.get(entry.settingsNs))
      imported.set(entry.provider, {
        config, baseURL: config?.baseURL ?? entry.defaultBaseURL, ref: config?.apiKeyEnv,
        api: config?.api ?? ({ openai: 'openai-responses', anthropic: 'anthropic-messages', google: 'google-generative-ai', deepseek: 'openai-completions' })[entry.provider],
        transport: config?.transport,
      })
    }
  }
  return row => row.imported ? imported.get(row.originalProvider ?? row.provider) ?? {} :
    { baseURL: row.baseURL, ref: keyRef(row), api: row.api }
}

function moveRow(ctx, rows, input) {
  const lookup = connectionLookup(ctx, rows)
  const groups = [...Map.groupBy(rows, row => siteKey({ ...row, baseURL: lookup(row).baseURL })).values()]
  const site = groups.findIndex(group => group.some(row => row.id === input.id))
  const whole = input.scope === 'site' || input.direction !== undefined
  const list = whole ? groups : groups[site]
  const from = whole ? site : list.findIndex(row => row.id === input.id)
  const to = input.direction === undefined ? Number(input.position) - 1 : from + input.direction
  requireValue(Number.isInteger(to) && to >= 0 && to < list.length, '序号范围为 1 到 ' + list.length + '。')
  list.splice(to, 0, ...list.splice(from, 1))
  return groups.flat()
}

async function catalog(ctx) {
  const available = ctx.llm.listProviders().filter(p => p.id !== PROVIDER && !p.id.startsWith(prefix))
  const list = await Promise.all(available.map(async p => {
    try {
      const models = await ctx.llm.listModels(p.id)
      return { provider: p.id, name: p.name, models: models.map(m => m.id) }
    } catch { return { provider: p.id, name: p.name, models: [] } }
  }))
  return list.filter(item => item.models.length)
}

async function testConnection(ctx, stream, row) {
  const signal = AbortSignal.timeout(30000)
  const timeout = { code: 'TIMEOUT', message: '测试请求超过 30 秒，已停止等待。' }
  const messages = [{ role: 'user', content: [{ type: 'text', text: 'Reply with OK.' }] }]
  let output = false
  try {
    const info = await ctx.llm.resolveModelInfo(row.provider, row.model, signal)
    const options = dispatchOptions({ maxTokens: 24, messages, signal }, { ...row, info })
    for await (const chunk of stream(row, options)) {
      if (chunk.type === 'finish') {
        if (signal.aborted) return timeout
        if (chunk.reason.failure) return chunk.reason.failure
        return output ? null : { code: 'EMPTY_RESPONSE' }
      }
      if (chunk.type.endsWith('-delta') || chunk.type === 'block-end') output = true
    }
  } catch (error) {
    if (signal.aborted) return timeout
    return error.failure ?? { code: error.code ?? 'TRANSPORT', status: error.status, message: error.message }
  }
  return signal.aborted ? timeout : { code: 'EMPTY_RESPONSE' }
}

// 用 DSH 自己的 RPC 传输，桌面端不需要监听额外端口。仅应用所有者可以管理站点。
function registerPanel(ctx, manage) {
  const service = 'apiSwitch'
  const receiver = {
    ctx,
    version: runningVersion,
    [Symbol.for('cordis.tracker')]: { property: 'ctx', associate: service },
    async manage(request) {
      if (this.ctx.invocation?.peer.principal.kind !== 'owner') return { error: '仅 DSH 所有者可管理中转站。' }
      try { return await manage(request) }
      catch (error) {
        return { error: error instanceof InputError ? error.message : '操作失败，请检查站点配置和 DSH 凭据存储。' }
      }
    },
  }
  receiver.typertRemote = { service: receiver, serviceKey: service, namespace: service }
  ctx.provide(service, receiver)
  ctx.typert.register({
    package: '@local/dsh-api-switch', face: 'host', schemas: [],
    model: { services: [], events: [], objects: [] },
    invocations: [{
      id: '@local/dsh-api-switch#apiSwitch/manage', service, namespace: service, method: 'manage',
      invocation: { kind: 'direct' }, result: { mode: 'src-json' },
      parameters: [{ name: 'request', wire: 'request', source: 'json', codec: { mode: 'src-json' } }],
    }],
  })
}

export function apply(ctx) {
  const active = ctx.get('profileContext')
  const dir = join(active?.home || process.env.DSH_HOME || join(homedir(), '.dsh'), 'api-switch')
  const filename = (active?.name || process.env.DSH_PROFILE || 'default') + '.json'
  const file = join(dir, filename)
  const updates = createUpdates(join(dir, 'updates', filename), ctx)
  ctx.effect(updates.start)
  let config = { rows: [], current: null }
  try { config = JSON.parse(readFileSync(file, 'utf8')) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  config = grouped(config)
  const registrations = new Map()
  const inspect = modelInspector(ctx.llm)
  const defaults = hostLimits(ctx.get('settings')?.describe({ redactSecrets: true }).find(s => s.ns === 'llm-pi-ai')?.schema)
  const status = new Map()
  const network = createNetwork(ctx)
  ctx.effect(() => network.dispose)
  let pendingSwitch
  const log = []
  const record = (text, issue) => {
    // 面板清除临时错误后，仍能在最近记录里查看脱敏后的原因。
    if (issue) text += (issue.http ? ' · HTTP ' + issue.http : '') + ' · ' + issue.message
    log.unshift({ time: Date.now(), text })
    if (log.length > 30) log.pop()
  }
  const update = (row, fields) => status.set(row.id, { ...status.get(row.id), ...fields })
  // 同名密钥在切换记录里补上站点，避免出现「主密钥 → 主密钥」。
  function logName(row) {
    if (!config.rows.some(r => r.id !== row.id && r.name === row.name)) return row.name
    return row.name + ' (' + siteKey(row).replace(/^https?:\/\//, '').replace(/^provider:/, '') + ')'
  }
  // 测试和真实轮换共用同一份脱敏详情。凭据读取失败时仍允许继续轮换。
  async function describeFailure(row, failure) {
    let secret
    try {
      const { ref } = connectionLookup(ctx, [row])(row)
      if (ref) secret = (await ctx.credentials.resolve(ref))?.value
    } catch { /* 无法读取凭据时只展示分类说明。 */ }
    return failureInfo(failure, secret, Boolean(secret) || failure.code === 'PROXY')
  }

  function persist(next) {
    next = grouped(next)
    mkdirSync(dir, { recursive: true })
    writeFileSync(file + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 })
    renameSync(file + '.tmp', file)
    if (next.activeGroup !== config.activeGroup || next.current !== config.current) pendingSwitch = undefined
    config = next
  }

  function withdraw(id) {
    registrations.get(id)?.()
    registrations.delete(id)
  }

  // 导入项优先沿用原适配器。只有新增模型或覆盖模型能力时才注册独立路由，
  // 路由只引用 DSH 当前的凭据名，不复制原密钥，也不修改原提供商。
  function register(row, lookup) {
    if (row.imported && !row.separate) return withdraw(row.id)
    const connection = lookup(row)
    if (row.imported && !canRegister(connection)) return withdraw(row.id)
    const next = profile(row, connection, defaults)
    const live = registrations.get(row.id)
    if (live) live.replace(next)
    else registrations.set(row.id, ctx.piAiProviders.register(prefix + row.id, next))
  }
  function canRegister(connection) {
    return connection.ref && connection.baseURL && protocols.includes(connection.api) && !connection.transport?.startsWith('websocket')
  }
  function registerAll(rows) {
    const lookup = connectionLookup(ctx, rows)
    for (const row of rows) register(row, lookup)
  }
  registerAll(config.rows)
  ctx.on('app-boot/config-reload', () => registerAll(config.rows.filter(row => row.imported)))

  // 兼容旧版只保存数字的条目。切回自动或跟随 DSH 时清掉旧的手填值。
  function limitFields(input, key, label) {
    const value = input[key]
    const modeKey = key + 'Mode'
    const mode = input[modeKey] ?? (value == null || value === '' ? 'auto' : 'custom')
    requireValue(['auto', 'dsh', 'custom'].includes(mode), '请选择' + label + '模式。')
    const n = mode === 'custom' ? Number(value) : null
    requireValue(n === null || (Number.isSafeInteger(n) && n > 0), label + '应为正整数。')
    return { [modeKey]: mode, [key]: n }
  }

  async function inspectLimits(row, remote, lookup) {
    const provider = row.imported ? row.provider : undefined
    const { spec, native, installed } = await inspect(provider, row.model, remote)
    const catalogLimits = installed ? modelSpec({ context: installed.context, output: installed.output }) : null
    const dsh = dshLimits({ ...row, catalogLimits }, row.imported ? lookup(row).config : undefined, defaults, native)
    return { spec, native, dsh, catalogLimits }
  }

  async function parameters(row, input, lookup) {
    const remote = modelSpec(input.remote)
    const { spec, native, dsh, catalogLimits } = await inspectLimits(row, remote, lookup)
    const effort = input.effort ?? 'auto'
    requireValue(effort === 'auto' || levels.includes(effort), '请选择思考强度。')
    const next = { ...row, spec, remote, catalogLimits,
      ...limitFields(input, 'context', '上下文长度'), ...limitFields(input, 'output', '最大输出 Token'),
      image: typeof input.image === 'boolean' ? input.image : null, effort }
    const entry = modelEntry(next, null, dsh)
    if (row.imported) {
      const original = modelSpec(native)
      next.separate = !native || entry.input.includes('image') !== !!original.image ||
        (next.contextMode !== 'dsh' && entry.contextWindow !== original.context)
    }
    requireValue(Number.isSafeInteger(entry.contextWindow) && Number.isSafeInteger(entry.maxTokens) &&
      entry.maxTokens > 0 && entry.contextWindow >= entry.maxTokens, '上下文长度和最大输出应为正整数，最大输出不能超过上下文长度。')
    requireValue(!next.separate || canRegister(lookup(row)), '原提供商没有可复用的 HTTP 协议、地址或凭据。请使用「添加站点」配置该模型。')
    return next
  }
  function target(row, lookup) {
    if (!row.imported) return row
    const { baseURL, config } = lookup(row)
    // 原模型没有显式 maxTokens 时，resolveModelInfo 不包含提供商的默认输出值。
    const dshOutput = !row.separate ? dshLimits(row, config, defaults).output : undefined
    return { ...row, baseURL, dshOutput, originalProvider: row.provider,
      provider: row.separate ? prefix + row.id : row.provider }
  }
  function remember(row) {
    if (config.current === row.id) return
    record('已切换至 ' + logName(row))
    config = { ...config, current: row.id }
    // 站点已经开始返回，保存指针失败不能导致再次扣费。
    try { persist(config) } catch { record('未能保存当前站点，本次运行仍然有效。') }
    ctx.emit('llm/models-updated', PROVIDER)
  }
  // 一次请求持有它开始时的队列。切组后，旧请求的完成事件不能改变新组的起点。
  const stillActive = row => row.group === config.activeGroup &&
    config.rows.some(r => r.id === row.id && r.group === row.group && r.enabled)
  const state = {
    beginRequest: updates.beginRequest,
    get rows() {
      const rows = config.rows.filter(row => row.group === config.activeGroup)
      const lookup = connectionLookup(ctx, rows)
      return rows.map(row => target(row, lookup))
    },
    get current() { return config.current },
    describeFailure,
    success(row) {
      if (!stillActive(row)) return
      pendingSwitch = undefined
      update(row, { result: '可用', depleted: false, issue: undefined, balanceIssue: undefined })
      remember(row)
    },
    interrupted(row, issue) {
      update(row, { result: '断流', issue })
      if (!stillActive(row)) return
      // 前面可能已有站点在输出前失败，手动重试应从真正开始输出的密钥继续。
      remember(row)
      pendingSwitch = { id: row.id, requestId: randomUUID() }
      record(logName(row) + ' · 响应中断，已停止自动轮换')
      return pendingSwitch.requestId
    },
    failure(row, issue, next, detail) {
      if (stillActive(row)) pendingSwitch = undefined
      update(row, { result: issue.label, issue })
      record(logName(row) + ' · ' + detail + (next ? ' → ' + logName(next) : ' · 本轮已停止'), issue)
    },
  }
  function stream(row, options) {
    if (row.imported && (row.proxy || (!row.separate && options.reasoningEffort))) {
      const lookup = connectionLookup(ctx, [row])
      const connection = lookup(row)
      if (row.proxy && !canRoute(row, connection)) {
        throw Object.assign(new Error(), { failure: { code: 'PROXY', message: '此导入模型不支持指定代理，已停止请求。' } })
      }
      // 原适配器会在本地拒绝未声明的档位。此时复用原地址与凭据，通过完整七档的 HTTP 路由发送。
      const effort = options.reasoningEffort
      if (!row.separate && effort && canRegister(connection) &&
          !row.info?.reasoning?.efforts.some(e => e.id === effort)) {
        if (!registrations.has(row.id)) register({ ...row, separate: true }, lookup)
        options = { ...options, provider: prefix + row.id }
      }
    }
    return network.stream(row, options)
  }
  const route = ctx.llm.registerAdapter([PROVIDER], createRotation(ctx, state, stream))

  async function balance(row, { baseURL, ref }, prices) {
    const previous = status.get(row.id)
    let value = { amount: '未知', depleted: false }
    let balanceIssue
    try {
      if (ref && baseURL && row.balance !== 'off') {
        const key = (await ctx.credentials.resolve(ref))?.value
        // 不同出口独立获取计价信息，同站同代理的查询仍可复用。
        const channel = JSON.stringify(row.proxy || null)
        if (!prices.has(channel)) prices.set(channel, new Map())
        value = await network.run(row.proxy, request => queryBalance(baseURL, key, row.balance, request, prices.get(channel)))
      }
    } catch (error) {
      if (error.failure?.code === 'PROXY') balanceIssue = failureInfo(error.failure)
    }
    if (!config.rows.includes(row)) return
    const latest = status.get(row.id)
    // 查询失败不能当成充值。旧查询也不能抹掉查询期间新发生的请求错误。
    if (value.amount === '未知') value.depleted = latest?.depleted ?? false
    else if (!value.depleted && latest === previous &&
      (latest?.result === '额度不足' || (latest?.depleted && !latest.issue))) {
      value.result = '待命'
      value.issue = undefined
    }
    update(row, { ...value, balanceIssue, checked: Date.now() })
  }
  async function refresh(selected) {
    const automatic = !selected
    selected ??= config.rows.filter(row => row.group === config.activeGroup && row.enabled)
    const rows = selected.filter(row => row.balance !== 'off')
    const lookup = connectionLookup(ctx, rows)
    // 限制同时发出的余额请求，避免一次刷新向同一个站点发出上百个请求。
    const prices = new Map()
    let index = 0
    await Promise.all(Array.from({ length: Math.min(rows.length, 6) }, async () => {
      while (index < rows.length) {
        const row = rows[index++]
        if (automatic && row.group !== config.activeGroup) return
        await balance(row, lookup(row), prices)
      }
    }))
  }

  ctx.effect(() => {
    const timer = setInterval(() => refresh().catch(() => record('余额刷新失败')), 5 * 60 * 1000)
    timer.unref()
    return () => clearInterval(timer)
  })

  async function snapshot(extra = {}) {
    const saved = config
    const lookup = connectionLookup(ctx, saved.rows)
    const rows = await Promise.all(saved.rows.map(async row => {
      const { baseURL, api, ref } = lookup(row)
      const site = siteKey({ ...row, baseURL })
      // 只取 DSH 已脱敏的预览，不把密钥或凭据引用交给管理面板。
      const masked = ref ? (await ctx.credentials.describe(ref))?.masked : null
      const suffix = masked?.includes('•') ? masked.slice(-4) : ''
      const keyMask = suffix && !suffix.includes('•') ? '••••' + suffix : '••••'
      return { ...row, proxy: publicProxy(row.proxy), site, keyMask, baseURL: site.startsWith('provider:') ? '' : site, api: api ?? '' }
    }))
    // 余额查询的代理错误在下次刷新成功后消失，不能盖住断流等真实请求的错误。
    // 按面板读取时刻判断，无需每把密钥单独计时，也不发起模型请求或改动轮换起点。
    const now = Date.now()
    const visible = Object.fromEntries(status)
    for (const [id, item] of status) {
      const minutes = recoveryMinutes[item.result]
      if (minutes && now - item.issue.time >= minutes * 60000) {
        item.result = '待命'
        item.issue = undefined
      }
      if (item.balanceIssue && !item.issue) visible[id] = { ...item, result: '代理异常', issue: item.balanceIssue }
    }
    return { rows, current: saved.current, groups: saved.groups, activeGroup: saved.activeGroup,
      status: visible, log: log.slice(), updates: updates.snapshot(), ...extra }
  }

  async function listModels(input, old) {
    requireValue(!input.id || old, '条目已移除，请刷新。')
    const provider = old?.imported ? old.provider : !old && input.provider
    const local = []
    let base, api, key
    if (provider) {
      requireValue(provider !== PROVIDER && !provider.startsWith(prefix) &&
        ctx.llm.listProviders().some(p => p.id === provider), '请重新选择 DSH 提供商。')
      try { local.push(...(await ctx.llm.listModels(provider)).map(m => m.id)) }
      catch { /* 原模型目录不可读时仍可向站点查询。 */ }
      // 导入时地址、协议和密钥必须来自同一个 DSH 提供商，忽略面板传入的地址。
      const row = { imported: true, provider }
      const connection = connectionLookup(ctx, [row])(row)
      if (canRegister(connection)) {
        base = siteURL(connection.baseURL)
        api = connection.api
        key = (await ctx.credentials.resolve(connection.ref))?.value
      }
      if (!key) return { models: local, notice: '此提供商未提供可复用的 HTTP 地址或凭据，仅显示 DSH 本地模型。' }
    } else {
      base = siteURL(input.baseURL)
      api = input.api
      key = input.key?.trim()
    }
    requireValue(protocols.includes(api), '请选择 API 协议。')
    if (!key && old) {
      requireValue(base.origin === new URL(old.baseURL).origin, '已更改站点地址，请重新填写该站的 API Key。')
      key = (await ctx.credentials.resolve(keyRef(old)))?.value
    }
    requireValue(key, '获取模型前请填写 API Key。')
    const proxy = input.proxy === undefined ? old?.proxy : parseProxy(input.proxy, old?.proxy)
    try {
      const remote = await network.run(proxy, request => fetchModels(request, base, api, key), input.proxy?.password)
      const models = [...new Set([...remote.keys(), ...local])]
      return { models, details: Object.fromEntries(remote), remoteCount: remote.size, localCount: models.length - remote.size }
    } catch (error) {
      if (local.length) return { models: local, notice: (error instanceof InputError ? error.message : '站点查询失败。') + ' 已保留 DSH 本地模型。' }
      if (error instanceof InputError) throw error
      if (error.failure?.code === 'PROXY') throw new InputError(error.failure.message)
      throw new InputError(error.name === 'TimeoutError' ? '获取模型超时，请稍后重试。' : '无法连接模型接口，请检查地址和网络。')
    }
  }

  function manageGroup({ action, name, group, position }) {
    const groups = [...config.groups]
    let { activeGroup, rows } = config
    const index = groups.findIndex(g => g.id === group)
    let created
    if (action === 'createGroup') {
      created = newGroup(name, groups)
      groups.push(created)
    } else {
      requireValue(index >= 0, '分组已移除，请刷新。')
      if (action === 'activateGroup') {
        activeGroup = group
        record('已启用分组 · ' + groups[index].name)
      } else if (action === 'moveGroup') {
        requireValue(Number.isInteger(position) && position > 0 && position <= groups.length, '分组序号无效。')
        groups.splice(position - 1, 0, ...groups.splice(index, 1))
      } else {
        requireValue(group !== ungrouped, '「未分组」不能删除或改名。')
        if (action === 'renameGroup') {
          const next = name?.trim()
          requireValue(next && !groups.some(g => g.id !== group && g.name === next), '分组名称为空或已存在。')
          groups[index] = { ...groups[index], name: next }
        } else {
          groups.splice(index, 1)
          rows = rows.map(r => r.group === group ? { ...r, group: ungrouped } : r)
          if (activeGroup === group) activeGroup = ungrouped
        }
      }
    }
    persist({ groups, rows, activeGroup })
    route.replace([PROVIDER])
    return snapshot({ created: created?.id })
  }

  async function exportKey(row, ref = keyRef(row)) {
    const value = (await ctx.credentials.resolve(ref))?.value
    requireValue(value, row.name + ' 的凭据不可用，请重新保存后再备份。')
    return value
  }

  async function importRows(input) {
    const file = await readConfig(input)
    const groups = config.groups.map(g => ({ ...g }))
    const override = input.group && groups.find(g => g.id === input.group)
    requireValue(!input.group || override, '目标分组已移除。')
    const fresh = !config.rows.length && groups.length === 1
    function getGroup(name) {
      if (override) return override
      if (!name?.trim()) return groups.find(g => g.id === ungrouped)
      let group = groups.find(g => g.name === name.trim())
      if (!group) {
        group = newGroup(name, groups)
        groups.push(group)
      }
      return group
    }
    if (!override && Array.isArray(file.groups)) {
      for (const name of file.groups) if (typeof name === 'string' && name.trim()) getGroup(name)
      if (fresh) groups.sort((a, b) => file.groups.indexOf(a.name) - file.groups.indexOf(b.name))
    }
    const providers = new Set(ctx.llm.listProviders().map(p => p.id))
    const lookup = connectionLookup(ctx, file.rows.some(r => r?.provider) ? [{ imported: true }] : [])
    const pending = [], items = [], issues = []
    let duplicates = 0
    // 只在宿主内按完整凭据判断重复。不同组、协议或模型可以共用一把密钥。
    const identity = r => JSON.stringify([r.group, r.model, r.imported ? r.provider : r.baseURL, r.api])
    const existing = Map.groupBy(config.rows, identity)
    const seen = new Map()
    for (const [index, item] of file.rows.entries()) {
      const number = index + 1
      try {
        requireValue(item && typeof item === 'object', '条目无效，请检查列数或 JSON 格式。')
        const provider = item.provider?.trim()
        if (provider) requireValue(provider !== PROVIDER && !provider.startsWith(prefix) && providers.has(provider),
          '请先在 DSH 配置提供商 ' + provider + '，再重新导入。')
        const key = provider ? undefined : (item.key ?? item.apiKey)?.trim()
        const name = item.name?.trim() || provider || URL.parse(item.baseURL)?.host
        const row = makeRow({ name, model: item.model, provider, key, baseURL: item.baseURL,
          api: item.api || 'openai-completions', balance: item.balance })
        row.enabled = importFlag(item.enabled, true)
        row.proxy = parseProxy(item.proxy)
        requireValue(!row.proxy || canRoute(row, lookup(row)), '该提供商无法使用独立代理。')
        const ready = await parameters(row, { ...item, remote: item.remote ?? {}, image: importFlag(item.image, null) }, lookup)
        const group = getGroup(item.group)
        ready.group = group.id
        const token = identity(ready)
        if (!seen.has(token)) {
          const matches = new Set()
          for (const r of existing.get(token) ?? []) {
            matches.add(r.imported ? undefined : (await ctx.credentials.resolve(keyRef(r)))?.value)
          }
          seen.set(token, matches)
        }
        if (seen.get(token).has(key)) {
          duplicates++
          issues.push({ number, message: '同组已存在相同配置，跳过。' })
          continue
        }
        seen.get(token).add(key)
        if (item.current === true && !group.current) group.current = ready.id
        pending.push({ row: ready, key, password: row.proxy?.mode === 'custom' && item.proxy.password })
        items.push({ number, name: ready.name, group: group.name, model: ready.model, site: provider || ready.baseURL })
      } catch (error) {
        issues.push({ number, message: error instanceof InputError ? error.message : '条目格式有误，请核对字段类型。' })
      }
    }
    const valid = pending.length
    if (input.action === 'previewImport') return { total: file.rows.length, valid, duplicates,
      invalid: issues.length - duplicates, items, issues, newGroups: groups.length - config.groups.length }
    requireValue(valid || groups.length > config.groups.length, '没有可导入的新条目或分组。')
    // 预览不暂存密钥。确认时在写队列内重验，所有新增 ID 均由本机生成，失败只清理本批新增项。
    const refs = []
    const proxyRefs = new Map()
    try {
      for (const { row, key, password } of pending) {
        if (key) {
          const ref = keyRef(row)
          await ctx.credentials.set(ref, key)
          refs.push(ref)
        }
        if (password) {
          const identity = JSON.stringify([row.proxy.url, row.proxy.username, password])
          if (!proxyRefs.has(identity)) {
            const ref = newProxyRef()
            await ctx.credentials.set(ref, password)
            refs.push(ref)
            proxyRefs.set(identity, ref)
          }
          row.proxy.ref = proxyRefs.get(identity)
        }
        register(row, lookup)
      }
      const restored = fresh && !override && groups.find(g => g.name === file.activeGroup)
      const activeGroup = restored?.id ?? config.activeGroup
      persist({ rows: config.rows.concat(pending.map(p => p.row)), groups, activeGroup,
        current: fresh ? undefined : config.current })
    } catch (error) {
      for (const { row } of pending) withdraw(row.id)
      await Promise.allSettled(refs.map(ref => ctx.credentials.unset(ref)))
      throw error
    }
    route.replace([PROVIDER])
    return snapshot({ saved: pending[0]?.row.id, notice: '已导入 ' + valid + ' 条，跳过 ' + issues.length + ' 条。' })
  }

  async function manage(input) {
    const { action, id } = input
    if (action === 'get') return snapshot()
    if (action === 'updateStatus') return { updates: updates.snapshot() }
    if (action === 'checkUpdate' || action === 'updatePreferences' || action === 'installUpdate') {
      if (action === 'checkUpdate') await updates.check()
      else if (action === 'installUpdate') updates.install(input.version)
      else updates.configure(input)
      return { updates: updates.snapshot() }
    }
    if (action === 'catalog') return { catalog: await catalog(ctx) }
    if (action === 'export') return exportConfig(config, input, exportKey)
    if (action === 'previewImport' || action === 'commitImport') return importRows(input)
    if (['createGroup', 'activateGroup', 'renameGroup', 'moveGroup', 'deleteGroup'].includes(action)) return manageGroup(input)
    if (action === 'switch') {
      // 仅接受当前这一次断流的操作，旧会话和重复点击不能连续切换。
      requireValue(pendingSwitch && pendingSwitch.requestId === input.requestId && pendingSwitch.id === config.current,
        '此中断记录已失效，请在自动轮换设置中查看当前 API。')
      const next = ordered(state.rows, config.current)[1]
      requireValue(next, '没有其他已启用的 API，请先添加或启用其他密钥。')
      persist({ ...config, current: next.id })
      pendingSwitch = undefined
      record('手动切换至 ' + logName(next))
      route.replace([PROVIDER])
      return { notice: '已切换至 ' + logName(next) + '，请手动重试。' }
    }
    const ids = new Set(input.ids ?? [id])
    let rows = [...config.rows]
    const selected = rows.filter(row => ids.has(row.id))
    if (action === 'refresh' || action === 'balance') {
      await refresh(input.ids || id ? selected : undefined)
      return snapshot()
    }

    const index = rows.findIndex(row => row.id === id)
    const old = rows[index]
    if (action === 'inspect') {
      const { provider, model } = input
      const targets = input.ids ? selected : [{ provider, model, remote: input.remote, imported: !!provider }]
      const lookup = connectionLookup(ctx, targets)
      const items = await Promise.all(targets.map(async row => {
        const { spec, dsh } = await inspectLimits(row, row.remote, lookup)
        // 预览补全兜底值，保存的始终是模式。批量操作不能把首项的容量复制给其他条目。
        for (const key of ['context', 'output']) {
          if (!spec[key]) {
            spec[key] = dsh[key]
            spec.sources[key] = 'DSH 默认'
          }
        }
        return input.ids ? { id: row.id, name: row.name, model: row.model, spec, dsh } : { spec, dsh }
      }))
      return input.ids ? { items } : items[0]
    }
    if (action === 'models') {
      const result = await listModels(input, old)
      requireValue(result.models.length, '未返回可用模型，请检查密钥权限或手动输入模型 ID。')
      return result
    }
    if (action === 'testProxy') {
      const proxy = parseProxy(input.proxy, old?.proxy)
      requireValue(proxy?.mode === 'custom', '请先填写自定义代理。')
      const target = input.provider ? { provider: input.provider, imported: true } : selected[0]
      const url = URL.parse(input.baseURL ?? (target && connectionLookup(ctx, [target])(target).baseURL))
      requireValue(url && ['https:', 'http:'].includes(url.protocol), '请先填写站点基础 URL，或选择有基础地址的提供商。')
      try { return { notice: await network.check(proxy, input.proxy.password, url.origin) } }
      catch (error) { throw new InputError(error.failure?.message ?? '代理连接失败。') }
    }
    const bulk = ['delete', 'enable', 'disable', 'setProxy', 'setParams', 'setGroup'].includes(action)
    requireValue(bulk ? selected.length : old || (action === 'save' && !id), '条目已移除，请刷新。')
    let current = config.current
    const removed = []
    let saved
    if (action === 'test') {
      const finish = updates.beginRequest()
      const failure = await testConnection(ctx, stream, target(old, connectionLookup(ctx, [old]))).finally(finish)
      if (failure) {
        const issue = await describeFailure(old, failure)
        update(old, { result: issue.label, issue })
        record(logName(old) + ' · 测试失败', issue)
      } else update(old, { result: '测试通过', depleted: false, issue: undefined, balanceIssue: undefined })
      return snapshot({ notice: old.name + ' · ' + status.get(id).result })
    }
    const edited = action === 'save' ? makeRow(input, old) : undefined
    if (edited || action === 'setGroup') {
      requireValue(config.groups.some(g => g.id === (edited?.group ?? input.group)), '目标分组不存在。')
    }
    let proxy
    if (edited || action === 'setProxy') {
      proxy = input.proxy === undefined && edited ? old?.proxy : parseProxy(input.proxy, edited && old?.proxy)
      if (proxy) {
        const targets = edited ? [edited] : selected
        const lookup = connectionLookup(ctx, targets)
        requireValue(targets.every(row => canRoute(row, lookup(row))),
          '所选条目包含无法独立选路的导入模型。请选用支持的 HTTP 协议或跟随 DSH 默认设置。')
      }
    }
    if (edited) {
      const lookup = connectionLookup(ctx, [edited])
      const row = await parameters(edited, input, lookup)
      if (row.imported) {
        requireValue(row.provider !== PROVIDER && !row.provider.startsWith(prefix)
          && ctx.llm.listProviders().some(p => p.id === row.provider), '请重新选择 DSH 提供商。')
        requireValue(!rows.some(r => r.group === row.group && r.id !== id && r.provider === row.provider && r.model === row.model), '本组已导入这个模型。')
      } else if (input.key?.trim()) {
        await ctx.credentials.set(keyRef(row), input.key.trim())
      }
      row.proxy = proxy
      register(row, lookup)
      saved = row.id
      rows[old ? index : rows.length] = row
      if (old && old.id !== row.id) {
        removed.push(old)
        if (current === old.id) current = row.id
      }
      status.delete(id)
    } else if (action === 'setGroup') {
      rows = rows.map(row => ids.has(row.id) ? { ...row, group: input.group } : row)
    } else if (action === 'setParams') {
      const lookup = connectionLookup(ctx, selected)
      // 先逐项验证整批参数，再替换运行时路由，避免只应用了一半。
      const patch = { ...input.params }
      for (const key of ['context', 'output']) {
        if (key in patch && !(key + 'Mode' in patch)) patch[key + 'Mode'] = patch[key] == null ? 'auto' : 'custom'
      }
      const changed = await Promise.all(selected.map(row => parameters(row, { ...row, ...patch, remote: row.remote }, lookup)))
      const byId = new Map(changed.map(row => [row.id, row]))
      for (const row of changed) register(row, lookup)
      rows = rows.map(row => byId.get(row.id) ?? row)
    } else if (action === 'setProxy') {
      rows = rows.map(row => ids.has(row.id) ? { ...row, proxy } : row)
    } else if (action === 'delete') {
      removed.push(...selected)
      rows = rows.filter(row => !ids.has(row.id))
    } else if (action === 'enable' || action === 'disable' || action === 'toggle') {
      rows = rows.map(row => ids.has(row.id)
        ? { ...row, enabled: action === 'toggle' ? !row.enabled : action === 'enable' }
        : row)
    } else if (action === 'move') {
      const sorted = moveRow(ctx, rows.filter(r => r.group === old.group), input)
      let cursor = 0
      rows = rows.map(r => r.group === old.group ? sorted[cursor++] : r)
    } else if (action === 'select') {
      requireValue(old.group === config.activeGroup, '请先启用该分组。')
      requireValue(old.enabled, '请先启用该密钥。')
      current = old.id
      record('手动指定 ' + logName(old))
    } else {
      throw new InputError('不支持此操作。')
    }

    if (action === 'save' && id === current) pendingSwitch = undefined
    // 组合批量设置共用一份不可变的密码引用，单独编辑时分离，最后一项移除后清理。
    if (proxy?.mode === 'custom' && input.proxy?.password) {
      proxy.ref = newProxyRef()
      await ctx.credentials.set(proxy.ref, input.proxy.password)
    }
    const stale = new Set(config.rows.map(row => row.proxy?.ref).filter(Boolean))
    for (const row of rows) stale.delete(row.proxy?.ref)
    persist({ ...config, rows, current })
    for (const ref of stale) await ctx.credentials.unset(ref)
    if (action === 'setProxy') for (const row of selected) status.delete(row.id)
    for (const row of removed) {
      status.delete(row.id)
      withdraw(row.id)
      if (row.imported) continue
      await ctx.credentials.unset(keyRef(row))
    }
    route.replace([PROVIDER])
    if (action === 'setParams') return snapshot({ notice: '已更新 ' + selected.length + ' 把密钥的模型参数。' })
    if (action === 'setProxy') return snapshot({ notice: '已更新 ' + selected.length + ' 把密钥的代理设置。' })
    return snapshot(saved ? { saved } : {})
  }

  // 多个设置窗口同时操作时，将配置变更按到达顺序保存。查询和测试不占用写队列。
  let edits = Promise.resolve()
  registerPanel(ctx, request => {
    if (['get', 'catalog', 'refresh', 'test', 'balance', 'testProxy', 'models', 'inspect', 'checkUpdate', 'updatePreferences'].includes(request.action)) return manage(request)
    const result = edits.then(() => manage(request))
    edits = result.catch(() => {})
    return result
  })
}
