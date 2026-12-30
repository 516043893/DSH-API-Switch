// 只保留可用于 DSH 的模型参数，避免把站点响应、鉴权信息或任意字段写入配置。
export const levels = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

function capacity(...values) {
  return values.map(Number).find(n => Number.isSafeInteger(n) && n > 0)
}

export function modelSpec(item = {}) {
  const context = capacity(item.contextWindow, item.context_window, item.context_length, item.max_context_length,
    item.context?.contextWindow, item.context, item.max_input_tokens, item.inputTokenLimit, item.limit?.context)
  const output = capacity(item.maxOutputTokens, item.max_output_tokens, item.maxTokens, item.max_tokens,
    item.max_completion_tokens, item.outputTokenLimit, item.limit?.output, item.top_provider?.max_completion_tokens,
    item.defaultMaxTokens, item.output)
  const input = item.input_modalities ?? item.inputModalities ?? item.architecture?.input_modalities ?? item.input
  const vision = item.image ?? item.supports_vision ?? item.vision ?? item.capabilities?.vision
  const image = Array.isArray(input) ? input.some(x => String(x).toLowerCase() === 'image')
    : typeof vision === 'boolean' ? vision : undefined
  return Object.fromEntries(Object.entries({ context, output, image }).filter(([, value]) => value !== undefined))
}

// DSH 的离线目录只按完整模型 ID 匹配。不要把供应商规格当成中转站实际开放的额度。
async function referenceCatalog(llm) {
  const providers = new Set(['openai', 'anthropic', 'google', 'deepseek', 'mistral', 'xai'])
  const entries = llm.listConfigurableProviders().filter(e => providers.has(e.provider) && !e.declared)
  const result = new Map()
  for (const { provider, settingsNs } of entries) {
    try {
      for (const item of await llm.discoverModels(settingsNs, { provider })) {
        const spec = modelSpec(item)
        result.set(provider + '\0' + item.id, spec)
        if (!result.has(item.id)) result.set(item.id, spec)
      }
    } catch { /* 旧版宿主不一定提供内置规格。 */ }
  }
  return result
}

export function modelInspector(llm) {
  let references
  return async (provider, model, remote) => {
    const spec = { sources: {} }
    function fill(source, fields) {
      for (const [key, value] of Object.entries(fields)) {
        if (spec[key] !== undefined) continue
        spec[key] = value
        spec.sources[key] = source
      }
    }
    fill('站点', modelSpec(remote))
    let native
    if (provider) {
      try { native = await llm.resolveModelInfo(provider, model) }
      catch { /* 远端目录中的新模型尚未在 DSH 注册。 */ }
      if (native) fill('DSH', modelSpec(native))
    }
    references ??= referenceCatalog(llm)
    const catalog = await references
    const installed = provider && catalog.get(provider + '\0' + model)
    const reference = installed ?? catalog.get(model)
    if (reference) fill('参考', reference)
    return { spec, native, installed }
  }
}

// 手动添加的模型也由 DSH 的 pi-ai 适配器注册。先读当前宿主的配置定义，
// 没有公开设置服务的宿主才使用已验证的 DSH 适配器默认值。
export function hostLimits(schema) {
  const refs = schema?.refs ?? {}
  const providers = refs[refs[schema?.uid]?.dict?.providers]
  const fields = refs[providers?.inner]?.dict ?? {}
  return {
    context: capacity(refs[fields.defaultContextWindow]?.meta?.default) ?? 1000000,
    output: capacity(refs[fields.defaultMaxTokens]?.meta?.default) ?? 128000,
  }
}

// DSH 原始容量独立于远端目录。覆盖图片或思考能力产生独立路由时也要保留这组值。
export function dshLimits(row, config, defaults, native) {
  const model = config?.models?.find(m => m.id === row.model) ?? config?.modelOverrides?.[row.model]
  const base = row.catalogLimits
  return {
    context: capacity(model?.contextWindow, native?.context?.contextWindow, base?.context, config?.defaultContextWindow, defaults.context),
    output: capacity(model?.maxTokens, native?.defaultMaxTokens, base?.output, config?.defaultMaxTokens, defaults.output),
  }
}

export function modelEntry(row, original, dsh) {
  const { image, spec = {} } = row
  const automatic = key => row[key + 'Mode'] === 'dsh' ? dsh[key] : spec[key] ?? dsh[key]
  const window = row.context ?? automatic('context')
  const limit = row.output ?? Math.min(automatic('output'), window)
  // DSH 在发出请求前会校验档位。完整注册七档，同时保留原提供商的协议映射。
  const reasoningEfforts = Object.fromEntries(levels.map(id =>
    [id, original?.reasoningEfforts?.[id] ?? (id === 'off' ? null : id)]))
  return { id: row.model, contextWindow: window, maxTokens: limit,
    input: (image ?? spec.image) ? ['text', 'image'] : ['text'], reasoningEfforts,
    ...(original?.compat && { compat: original.compat }) }
}
