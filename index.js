import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createRotation, failureInfo, failureLabel, ordered, PROVIDER, siteKey } from './rotation.js'
import { queryBalance } from './balance.js'

export const name = 'dsh-api-switch'
export const inject = ['llm', 'piAiProviders', 'credentials', 'typert']
const protocols = ['openai-completions', 'openai-responses', 'anthropic-messages', 'google-generative-ai']
const prefix = 'asw-'
const keyRef = row => 'DSH_API_SWITCH_' + row.id.replaceAll('-', '').toUpperCase()

class InputError extends Error {}
function requireValue(ok, message) {
  if (!ok) throw new InputError(message)
}

function makeRow(input, old) {
  const id = old?.id ?? randomUUID()
  const imported = Boolean(old ? old.imported : input.provider)
  const row = {
    id, name: input.name?.trim(), model: input.model?.trim(),
    provider: old?.provider ?? (imported ? input.provider : prefix + id),
    imported, enabled: old?.enabled ?? true, balance: input.balance ?? 'auto',
  }
  requireValue(row.name && row.model, '请输入站点名称和模型 ID。')
  requireValue(['auto', 'new', 'one', 'deepseek', 'off'].includes(row.balance), '请选择余额查询方式。')
  if (imported) return row

  const url = URL.parse(input.baseURL?.trim())
  requireValue(url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash,
    '请输入完整的基础 URL，不要包含密钥、查询参数或锚点。')
  row.baseURL = url.href.replace(/\/+$/, '')
  row.api = input.api
  row.context = Number(input.context ?? 131072)
  row.output = Number(input.output ?? 8192)
  row.image = Boolean(input.image)
  requireValue(protocols.includes(row.api), '请选择协议。')
  requireValue(Number.isSafeInteger(row.context) && Number.isSafeInteger(row.output) && row.output > 0 && row.context > row.output,
    '上下文长度应大于最大输出，两项都应为正整数。')
  requireValue(old || input.key?.trim(), '请填写 API Key。')
  if (old && new URL(old.baseURL).origin !== url.origin) {
    requireValue(input.key?.trim(), '已更改站点地址，请重新填写该站的 API Key。')
    // 更换域名时用新的凭据引用，旧的请求不会拿到新站点的密钥。
    row.id = randomUUID()
    row.provider = prefix + row.id
  }
  return row
}

function profile(row) {
  return {
    displayName: '轮换 · ' + row.name, baseURL: row.baseURL, api: row.api, apiKeyEnv: keyRef(row),
    models: [{ id: row.model, contextWindow: row.context, maxTokens: row.output, input: row.image ? ['text', 'image'] : ['text'] }],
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
        baseURL: config?.baseURL ?? entry.defaultBaseURL, ref: config?.apiKeyEnv, api: config?.api,
      })
    }
  }
  return row => row.imported ? imported.get(row.provider) ?? {} :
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

async function testConnection(ctx, row) {
  const signal = AbortSignal.timeout(30000)
  const timeout = { code: 'TIMEOUT', message: '测试请求超过 30 秒，已停止等待。' }
  const messages = [{ role: 'user', content: [{ type: 'text', text: 'Reply with OK.' }] }]
  let output = false
  try {
    for await (const chunk of ctx.llm.stream({ provider: row.provider, model: row.model, maxTokens: 24, messages, signal })) {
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
  const file = join(dir, (active?.name || process.env.DSH_PROFILE || 'default') + '.json')
  let config = { rows: [], current: null }
  try { config = JSON.parse(readFileSync(file, 'utf8')) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  const registrations = new Map()
  const status = new Map()
  let pendingSwitch
  const log = []
  const record = text => {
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
  async function report(row, failure, result = failureLabel(failure)) {
    let secret
    try {
      const { ref } = connectionLookup(ctx, [row])(row)
      if (ref) secret = (await ctx.credentials.resolve(ref))?.value
    } catch { /* 无法读取凭据时只展示分类说明。 */ }
    const issue = failureInfo(secret ? failure : { ...failure, message: '' }, secret)
    update(row, { result, issue })
  }

  function persist(next) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(file + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 })
    renameSync(file + '.tmp', file)
    config = next
  }

  function register(row) {
    if (row.imported) return
    const live = registrations.get(row.id)
    if (live) live.replace(profile(row))
    else registrations.set(row.id, ctx.piAiProviders.register(row.provider, profile(row)))
  }
  for (const row of config.rows) register(row)
  function remember(row) {
    if (config.current === row.id) return
    record('已切换至 ' + logName(row))
    config = { ...config, current: row.id }
    // 站点已经开始返回，保存指针失败不能导致再次扣费。
    try { persist(config) } catch { record('未能保存当前站点，本次运行仍然有效。') }
  }
  const state = {
    get rows() {
      const lookup = connectionLookup(ctx, config.rows)
      return config.rows.map(row => row.imported ? { ...row, baseURL: lookup(row).baseURL } : row)
    },
    get current() { return config.current },
    success(row) {
      if (!config.rows.some(r => r.id === row.id && r.enabled)) return
      pendingSwitch = undefined
      update(row, { result: '可用', depleted: false, issue: undefined })
      remember(row)
    },
    async interrupted(row, failure) {
      await report(row, failure, '断流')
      if (!config.rows.some(r => r.id === row.id && r.enabled)) return
      // 前面可能已有站点在输出前失败，手动重试应从真正开始输出的密钥继续。
      remember(row)
      pendingSwitch = { id: row.id, requestId: randomUUID() }
      record(logName(row) + ' · 响应中断，已停止自动轮换')
      return pendingSwitch.requestId
    },
    async failure(row, failure, next, detail) {
      pendingSwitch = undefined
      await report(row, failure)
      record(logName(row) + ' · ' + detail + (next ? ' → ' + logName(next) : ' · 本轮已停止'))
    },
  }
  const route = ctx.llm.registerAdapter([PROVIDER], createRotation(ctx, state))

  async function balance(row, { baseURL, ref }, prices) {
    let value = { amount: '未知', depleted: false }
    try {
      if (ref && baseURL && row.balance !== 'off') {
        const key = (await ctx.credentials.resolve(ref))?.value
        value = await queryBalance(baseURL, key, row.balance, fetch, prices)
      }
    } catch { /* 无余额权限时保留未知，轮换只依据推理请求的结果。 */ }
    if (config.rows.includes(row)) update(row, { ...value, checked: Date.now() })
  }
  async function refresh(selected = config.rows.filter(row => row.enabled)) {
    const rows = selected.filter(row => row.balance !== 'off')
    const lookup = connectionLookup(ctx, rows)
    // 限制同时发出的余额请求，避免一次刷新向同一个站点发出上百个请求。
    const prices = new Map()
    let index = 0
    await Promise.all(Array.from({ length: Math.min(rows.length, 6) }, async () => {
      while (index < rows.length) {
        const row = rows[index++]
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
      return { ...row, site, keyMask, baseURL: site.startsWith('provider:') ? '' : site, api: api ?? '' }
    }))
    return { rows, current: saved.current, status: Object.fromEntries(status), log: log.slice(), ...extra }
  }

  async function manage(input) {
    const { action, id } = input
    if (action === 'get') return snapshot()
    if (action === 'catalog') return { catalog: await catalog(ctx) }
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
    const bulk = ['delete', 'enable', 'disable'].includes(action)
    requireValue(bulk ? selected.length : old || (action === 'save' && !id), '条目已移除，请刷新。')
    let current = config.current
    const removed = []
    let saved
    if (action === 'test') {
      const failure = await testConnection(ctx, old)
      if (failure) await report(old, failure)
      else update(old, { result: '测试通过', depleted: false, issue: undefined })
      return snapshot({ notice: old.name + ' · ' + status.get(id).result })
    }
    if (action === 'save') {
      const row = makeRow(input, old)
      if (row.imported) {
        requireValue(row.provider !== PROVIDER && !row.provider.startsWith(prefix)
          && ctx.llm.listProviders().some(p => p.id === row.provider), '请重新选择 DSH 提供商。')
        requireValue(!rows.some(r => r.id !== id && r.provider === row.provider && r.model === row.model), '这个模型已导入。')
      } else if (input.key?.trim()) {
        await ctx.credentials.set(keyRef(row), input.key.trim())
      }
      register(row)
      saved = row.id
      rows[old ? index : rows.length] = row
      if (old && old.id !== row.id) {
        removed.push(old)
        if (current === old.id) current = row.id
      }
      status.delete(id)
    } else if (action === 'delete') {
      removed.push(...selected)
      rows = rows.filter(row => !ids.has(row.id))
    } else if (action === 'enable' || action === 'disable' || action === 'toggle') {
      rows = rows.map(row => ids.has(row.id)
        ? { ...row, enabled: action === 'toggle' ? !row.enabled : action === 'enable' }
        : row)
    } else if (action === 'move') {
      rows = moveRow(ctx, rows, input)
    } else if (action === 'select') {
      requireValue(old.enabled, '请先启用该密钥。')
      current = old.id
      record('手动指定 ' + logName(old))
    } else {
      throw new InputError('不支持此操作。')
    }

    if (!rows.some(row => row.id === current && row.enabled)) current = rows.find(row => row.enabled)?.id ?? null
    if (current !== config.current || (action === 'save' && id === current)) pendingSwitch = undefined
    persist({ rows, current })
    for (const row of removed) {
      status.delete(row.id)
      if (row.imported) continue
      registrations.get(row.id)?.()
      registrations.delete(row.id)
      await ctx.credentials.unset(keyRef(row))
    }
    route.replace([PROVIDER])
    return snapshot(saved ? { saved } : {})
  }

  // 多个设置窗口同时操作时，将配置变更按到达顺序保存。查询和测试不占用写队列。
  let edits = Promise.resolve()
  registerPanel(ctx, request => {
    if (['get', 'catalog', 'refresh', 'test', 'balance'].includes(request.action)) return manage(request)
    const result = edits.then(() => manage(request))
    edits = result.catch(() => {})
    return result
  })
}
