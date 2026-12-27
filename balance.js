const number = value => (typeof value === 'number' || (typeof value === 'string' && value.trim())) && Number.isFinite(+value)
  ? +value : undefined
const amount = value => value.toLocaleString('zh-CN', { maximumFractionDigits: 6 })

export function parseToken(result, settings) {
  const data = result?.data ?? result
  const account = number(data?.user_quota?.total_available)
  const token = number(data?.total_available)
  // 仅使用该站公布的单位和汇率，未开放站点设置时保留原始点数。
  function format(points) {
    const scale = number(settings?.quota_per_unit)
    const rate = number(settings?.usd_exchange_rate)
    if (scale > 0 && settings.quota_display_type === 'USD') return '$' + amount(points / scale)
    if (scale > 0 && settings.quota_display_type === 'CNY' && rate > 0) return '¥' + amount(points / scale * rate)
    return amount(points) + ' 点'
  }
  const parts = []
  if (account !== undefined) parts.push('账户 ' + format(account))
  if (data?.unlimited_quota === true) parts.push('令牌不限额')
  else if (token !== undefined) parts.push('令牌 ' + format(token))
  return parts.join(' · ')
}

export function parseBilling(subscription, usage) {
  const limit = number(subscription?.hard_limit_usd)
  const used = number(usage?.total_usage)
  if (limit === 100000000) return '令牌不限额'
  if (limit === undefined || used === undefined) return ''
  // One API 的 usage 以百分之一站点单位返回，部分站沿用 usd 字段但实际用人民币或点数。
  return amount(limit - used / 100) + '（站点单位）'
}

export function parseDeepSeek(result) {
  if (!Array.isArray(result?.balance_infos)) return ''
  return result.balance_infos.flatMap(item => {
    const value = number(item.total_balance)
    return value === undefined ? [] : [amount(value) + ' ' + String(item.currency ?? '')]
  }).join(' · ')
}

// 耗尽状态根据原始数值判断，避免把四舍五入后显示为 0 的小额余额当成已用完。
export async function queryBalance(baseURL, key, type, fetcher = fetch, prices = new Map()) {
  const unknown = { amount: '未知', depleted: false }
  if (!baseURL || !key || type === 'off') return unknown
  const base = new URL(baseURL)
  const root = base.origin + base.pathname.replace(/\/+$/, '').replace(/\/(v1(beta)?|anthropic)$/i, '')
  const signal = AbortSignal.timeout(8000)
  // 只请求当前站的固定路径，不随重定向携带密钥。
  async function get(path, auth = true) {
    try {
      const response = await fetcher(root + path, {
        headers: auth ? { Authorization: 'Bearer ' + key, Accept: 'application/json' } : { Accept: 'application/json' },
        redirect: 'error', signal,
      })
      if (!response.ok) return
      const body = await response.json()
      if (!body?.error && body?.success !== false) return body
    } catch (error) {
      // 代理不可达时换接口也无法连通。计价信息为可选项，失败时仍显示原始点数。
      if (auth && error.failure?.code === 'PROXY') throw error
      // 部分站点会给未开放的接口返回 HTML，继续尝试兼容接口。
    }
  }

  if (type === 'deepseek' || (type === 'auto' && base.hostname === 'api.deepseek.com')) {
    const body = await get('/user/balance')
    const amount = parseDeepSeek(body)
    return amount ? { amount, depleted: body.balance_infos.every(item => number(item.total_balance) <= 0) } : unknown
  }
  if (type !== 'one') {
    const token = await get('/api/usage/token/')
    if (parseToken(token)) {
      // 只复用同批次的公开计价信息，每把密钥各自查询余额。
      if (!prices.has(root)) prices.set(root, get('/api/status', false))
      const data = token.data ?? token
      const depleted = number(data.user_quota?.total_available) <= 0 ||
        (data.unlimited_quota !== true && number(data.total_available) <= 0)
      return { amount: parseToken(token, (await prices.get(root))?.data), depleted }
    }
  }
  const subscription = await get('/dashboard/billing/subscription')
  if (number(subscription?.hard_limit_usd) !== undefined) {
    const usage = await get('/dashboard/billing/usage')
    const amount = parseBilling(subscription, usage)
    const limit = number(subscription.hard_limit_usd)
    return amount ? { amount, depleted: limit !== 100000000 && limit <= number(usage?.total_usage) / 100 } : unknown
  }
  return unknown
}
