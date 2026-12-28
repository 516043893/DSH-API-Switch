export const PROVIDER = 'dsh-api-switch'
export const MODEL = 'auto'
const interruptedMessage = '当前中转站响应中断，为避免切换 API 导致缓存失效及额外费用，已停止自动轮换。请手动重试或切换中转站。'
const noRetry = Object.freeze({
  mode: 'normal', maxRetries: 0, retryableCodes: [],
  initialDelayMs: 500, maxDelayMs: 10000, jitterRatio: 0,
})

export function failureLabel({ code, status = Number(String(code).match(/^HTTP_(\d+)$/)?.[1]), message = '' }) {
  if (code === 'PROXY') return '代理异常'
  if (code === 'ABORTED') return '已取消'
  if (code === 'CONTEXT_WINDOW_EXCEEDED' || /context (window|length)|上下文.{0,4}(过长|超限)/i.test(message)) return '上下文超限'
  if (status === 402 || /QUOTA/.test(code) || /insufficient[_ ](balance|quota|credit)|quota.{0,16}(exhausted|exceeded|depleted)|余额不足|额度.{0,4}(不足|用尽|耗尽)|预扣费失败/i.test(message)) return '额度不足'
  if (status === 429 || code === 'RATE_LIMIT') return '请求限流'
  if (status === 401 || status === 403 || /AUTH|CREDENTIAL|TOKEN_INVALID/.test(code)) return '鉴权失败'
  if (status === 404 || code === 'MODEL_UNSUPPORTED' || /model.{0,32}(not found|not available|does not exist)|无可用渠道|不支持该模型/i.test(message)) return '模型或地址不可用'
  if (code === 'NO_ADAPTER') return '原配置已移除'
  if (code === 'TIMEOUT' || status === 408 || /timed? ?out|timeout/i.test(message)) return '请求超时'
  if (code === 'TRANSPORT' || /fetch failed|connection error/i.test(message)) return '连接失败'
  if (status >= 500 || code === 'SERVER') return '服务异常'
  if (code === 'STREAM_CLOSED') return '断流'
  if (code === 'EMPTY_RESPONSE') return '空响应'
  return status ? '请求失败 HTTP ' + status : '请求失败'
}

const explanations = {
  代理异常: '无法使用该代理，请检查连接设置。',
  额度不足: '账户余额或令牌可用额度不足，请检查余额。',
  请求限流: '请求过于频繁，请稍后重试。',
  鉴权失败: '密钥无效或没有访问此模型的权限。',
  模型或地址不可用: '未找到请求的模型或接口，请核对模型 ID 和基础地址。',
  原配置已移除: 'DSH 中找不到原提供商，请检查模型配置。',
  请求超时: '等待中转站响应超时，请稍后重试。',
  连接失败: '无法连接中转站，请检查网络和基础地址。',
  服务异常: '中转站服务暂时不可用，请稍后重试。',
  空响应: '请求结束时没有收到模型输出内容。',
  断流: '中转站在响应完成前关闭了连接。',
}

// DSH 可能返回「402: { "message": "…" }」。只取错误正文，不展示原始响应、请求头或调用栈。
export function failureInfo(failure, secret) {
  let message = String(failure.message ?? '').trim()
  const prefix = message.match(/^(?:(?:HTTP|API error)\s*)?\(?([45]\d\d)\)?(?:\s*[:：-]\s*|\s+|$)/i)
  const status = Number(failure.status || /^HTTP_(\d+)$/.exec(failure.code)?.[1] || prefix?.[1])
  const http = Number.isInteger(status) && status >= 400 && status < 600 ? status : undefined
  if (prefix) message = message.slice(prefix[0].length)
  if (message.startsWith('{') || message.startsWith('[')) {
    try {
      const data = JSON.parse(message)
      const reason = data.error?.message ?? data.message ?? data.detail ?? data.error
      message = typeof reason === 'string' ? reason : ''
    } catch { message = '' }
  }
  const label = failureLabel({ ...failure, status: http })
  if (/^\s*<|^(?:error|fetch failed|timeout|connection error|internal server error|service unavailable|unauthorized|forbidden|too many requests|insufficient[_ ](?:quota|balance))\.?$/i.test(message)) message = ''
  // 先匹配当前密钥，再处理站点可能回显的其他鉴权信息和带参数的 URL。
  if (secret) message = message.replaceAll(secret, '••••')
  message = message.split(/\n\s*at\s/)[0]
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[链接已隐藏]')
    .replace(/\b(?:Bearer|Basic)\s+[^\s"',;]+/gi, '••••')
    .replace(/(?:authorization|cookie|(?:x[-_])?api[-_ ]?key|(?:access[-_])?token|password|secret|密钥)["']?\s*[:=：]\s*["']?[^\s"',;]+/gi, '••••')
    .replace(/\bsk-[a-z0-9_.-]+|\b[a-z0-9_-]{32,}\b/gi, '••••')
    .replace(/\s+/g, ' ').trim()
  if (!message) message = explanations[label] || '请求失败，中转站未提供更详细的原因。'
  return { http, message: message.length > 1500 ? message.slice(0, 1500) + '…' : message, time: Date.now() }
}

const failed = (code, message) => ({ type: 'finish', reason: { kind: 'error', failure: { code, message } } })
const identity = { provider: PROVIDER, id: MODEL, name: '自动轮换' }

// 站点按完整基础地址区分，保留端口和路径。无法取得地址的 DSH 路由按提供商隔离。
export function siteKey(row) {
  const url = URL.parse(row.baseURL)
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.search || url.hash || url.username || url.password) {
    return 'provider:' + row.provider
  }
  return url.href.replace(/\/+$/, '')
}

function fromIndex(values, index) {
  return index > 0 ? values.slice(index).concat(values.slice(0, index)) : values
}

export function ordered(rows, current) {
  // 先分组再过滤，停用组内第一项不会改变整站的顺序。
  const groups = [...Map.groupBy(rows, siteKey).values()]
  const start = groups.findIndex(group => group.some(row => row.id === current))
  return fromIndex(groups, start)
    .flatMap(group => fromIndex(group, group.findIndex(row => row.id === current)))
    .filter(row => row.enabled)
}

// 只向原站点、原模型恢复专有的工具调用 ID 和推理签名。切站时使用通用消息。
export function dispatchOptions(options, row) {
  const messages = options.messages.map(message => {
    const source = message.source
    if (source?.provider !== PROVIDER || !source.replayState) return message
    const { target, model, native } = source.replayState.response
    if (target !== row.provider || model !== row.model) return message
    return { ...message, source: { ...source, provider: target, model,
      replayState: { ...source.replayState, response: native } } }
  })
  const requested = row.effort && row.effort !== 'auto' ? row.effort : options.reasoningEffort
  const reasoningEffort = requested === 'off' && !row.info?.reasoning ? undefined : requested
  // 原模型的 DSH 参数可能已更新，只复用保存的站点值或参考规格。
  const nativeAuto = row.imported && !row.separate && row.outputMode !== 'dsh'
  const reference = row.spec?.sources?.output === '参考' ? row.spec.output : undefined
  const output = row.output ?? (nativeAuto ? row.remote?.output ?? reference : undefined) ?? row.info?.defaultMaxTokens ?? row.dshOutput
  const cap = output && Math.min(output, row.info?.context?.contextWindow ?? output)
  const maxTokens = cap && options.maxTokens ? Math.min(cap, options.maxTokens) : cap ?? options.maxTokens
  return { ...options, messages, provider: row.provider, model: row.model, reasoningEffort, maxTokens }
}

function wrapReplay(chunk, row) {
  if (!chunk.replayState) return chunk
  return { ...chunk, replayState: { ...chunk.replayState,
    response: { target: row.provider, model: row.model, native: chunk.replayState.response } } }
}

export function createRotation(ctx, state, stream = (_, options) => ctx.llm.stream(options)) {
  async function* rotate(options, queue) {
    const { signal } = options
    // 会话标题等辅助请求不影响主对话的当前站点。
    const background = !!options.purpose
    const errors = []
    if (!queue.length) {
      yield failed('API_SWITCH_EMPTY', '请在「设置 → API 自动轮换」添加并启用中转站。')
      return
    }

    // DSH 会把图片投影为文字占位符。必须在转交给下一个适配器之前排除纯文本模型。
    if (options.messages.some(m => Array.isArray(m.content) && m.content.some(block => block.type === 'image'))) {
      queue = queue.filter(row => row.info?.inputModalities?.includes('image'))
      if (!queue.length) {
        yield failed('API_SWITCH_NO_IMAGE', '当前没有支持图片输入的可用模型，请检查模型参数。')
        return
      }
    }
    if (options.reasoningEffort) {
      queue = queue.filter(row => (row.effort && row.effort !== 'auto') ||
        (row.info?.reasoning?.efforts.some(e => e.id === options.reasoningEffort) ?? options.reasoningEffort === 'off'))
      if (!queue.length) {
        yield failed('API_SWITCH_NO_EFFORT', '没有模型同时支持当前输入和所选思考强度，请更换档位。')
        return
      }
    }
    for (let index = 0; index < queue.length; index++) {
      const row = queue[index]
      signal?.throwIfAborted()
      let output = false
      let failure
      let usage
      try {
        for await (const chunk of stream(row, dispatchOptions(options, row))) {
          signal?.throwIfAborted()
          if (chunk.type === 'usage') {
            usage = chunk
            continue
          }
          if (chunk.type !== 'finish') {
            output = true
            yield chunk
            continue
          }
          if (chunk.reason.kind === 'aborted') {
            yield chunk
            return
          }
          if (chunk.reason.kind === 'error') {
            failure = chunk.reason.failure
            break
          }
          if (!output && chunk.reason.kind === 'stop') break
          // 正常完成后清除这把密钥上次的错误，下一次从它开始新一轮。
          if (!background) state.success(row)
          if (usage) yield usage
          yield wrapReplay(chunk, row)
          return
        }
      } catch (error) {
        signal?.throwIfAborted()
        failure = error.failure ?? { code: error.code ?? 'TRANSPORT', message: error.message }
      }
      signal?.throwIfAborted()
      failure ??= { code: output ? 'STREAM_CLOSED' : 'EMPTY_RESPONSE' }
      const label = failureLabel(failure)
      // 上下文压缩与图片卸载由 DSH 处理。用户停止、内容拒绝也不触发轮换。
      if (['CONTEXT_WINDOW_EXCEEDED', 'IMAGE_OFFLOAD_REQUIRED', 'CONTENT_REFUSED', 'ABORTED'].includes(failure.code)
          || label === '上下文超限') {
        yield { type: 'finish', reason: { kind: failure.code === 'ABORTED' ? 'aborted' : 'error', failure } }
        return
      }
      // 响应已开始时不再自动重试，避免跨站重新计费。下一次请求由用户发起。
      if (output) {
        const end = failed('API_SWITCH_INTERRUPTED', interruptedMessage)
        if (!background) end.reason.failure.requestId = await state.interrupted(row, failure)
        yield end
        return
      }
      // 直连超时不代表同站代理也不可达。代理异常逐把尝试，服务端故障仍跳过整站。
      const failedIndex = index
      if (['请求超时', '连接失败', '服务异常'].includes(label)) {
        const site = siteKey(row)
        while (index + 1 < queue.length && siteKey(queue[index + 1]) === site) {
          if (label !== '服务异常' && queue[index + 1].proxy?.mode !== row.proxy?.mode) break
          index++
        }
      }
      const detail = index === failedIndex ? label : label + '，跳过同站 ' + (index - failedIndex) + ' 项'
      if (!background) await state.failure(row, failure, queue[index + 1], detail)
      errors.push(row.name + '（' + detail + '）')
    }
    yield failed('API_SWITCH_EXHAUSTED', '本轮全部失败，已停止。' + errors.join(' → '))
  }

  async function resolve(rows, signal) {
    const queue = await Promise.all(rows.map(async row => {
      let info
      try { info = await ctx.llm.resolveModelInfo(row.provider, row.model, signal) }
      catch { /* 解析失败的条目仍可参与普通文字轮换，由实际请求报告错误。 */ }
      return { ...row, info }
    }))
    signal?.throwIfAborted()
    return queue
  }

  function describe(rows) {
    const models = rows.map(row => row.info).filter(Boolean)
    const info = { ...identity }
    // 对话菜单展示可用能力的并集。实际输出上限按每一把密钥计算，不用短输出限制整组。
    const windows = models.map(m => m.context?.contextWindow).filter(Boolean)
    if (windows.length) info.context = { contextWindow: Math.max(...windows) }
    info.inputModalities = models.some(m => m.inputModalities?.includes('image')) ? ['text', 'image'] : ['text']
    const efforts = new Map()
    for (const model of models) {
      for (const effort of model.reasoning?.efforts ?? []) efforts.set(effort.id, effort)
    }
    if (efforts.size) info.reasoning = { efforts: [...efforts.values()] }
    return info
  }

  const candidates = () => ordered(state.rows, state.current)
  return {
    providerInfo: () => ({ id: PROVIDER, name: 'API 自动轮换' }),
    providerRetryPolicy: () => noRetry,
    imageRequestPricing: () => undefined,
    imageRequestTarget: (_, __, image) => ({ width: image.width, height: image.height, maxImageBytes: image.bytes, imageTargetBytes: image.bytes }),
    listModels: async () => {
      const rows = candidates()
      return rows.length ? [describe(await resolve(rows))] : []
    },
    resolveModel: async (_, __, signal) => describe(await resolve(candidates(), signal)),
    async prepareCall(_, __, signal) {
      const rows = await resolve(candidates(), signal)
      return { model: describe(rows), stream: options => rotate(options, rows) }
    },
    async *stream(options) { yield* rotate(options, await resolve(candidates(), options.signal)) },
  }
}
