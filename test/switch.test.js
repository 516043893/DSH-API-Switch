import assert from 'node:assert/strict'
import test from 'node:test'
import { createRotation, failureInfo, ordered } from '../rotation.js'
import { parseBilling, parseDeepSeek, parseToken, queryBalance } from '../balance.js'

const stop = { type: 'finish', reason: { kind: 'stop' } }
const delta = { type: 'text-delta', index: 0, text: 'OK' }
const fail = (code, status) => ({ type: 'finish', reason: { kind: 'error', failure: { code, status, message: 'test' } } })

test('错误详情提取 DSH 和中转站的错误正文，隐藏凭据、请求参数和额外字段', () => {
  const message = '令牌过期 raw-secret sk-provider-secret Bearer abc.def API_KEY=other https://relay.test/v1?key=query-secret'
  const issue = failureInfo({ code: 'HTTP_401', message: '401: ' + JSON.stringify({
    error: { message }, headers: { authorization: 'not-for-display' },
  }) }, 'raw-secret')
  assert.equal(issue.http, 401)
  assert.match(issue.message, /^令牌过期/)
  assert.doesNotMatch(JSON.stringify(issue), /secret|abc.def|other|not-for-display/)
  assert.ok(issue.time > 0)
  assert.equal(failureInfo({ message: '429: {"message":"请在 45 秒后重试"}' }).http, 429)
  assert.equal(failureInfo({ status: 429, message: '429: {"message":"请在 45 秒后重试"}' }).message, '请在 45 秒后重试')
})

test('无正文、HTML 错误和未返回的状态码使用真实可知的信息', () => {
  const issue = failureInfo({ code: 'TIMEOUT' })
  assert.match(issue.message, /超时/)
  assert.equal(issue.http, undefined)
  const page = failureInfo({ status: 503, message: '503: <html>private</html>' })
  assert.doesNotMatch(page.message, /html|private/)
  assert.match(page.message, /服务/)
  assert.match(failureInfo({ code: 'EMPTY_RESPONSE' }).message, /内容/)
})

function fixture() {
  const calls = []
  const rows = ['A', 'B', 'C'].map(id => ({ id, provider: id, name: id, model: 'model-' + id, enabled: true }))
  const streams = { A: [fail('QUOTA', 402)], B: [fail('RATE_LIMIT', 429)], C: [delta, stop] }
  const state = {
    current: 'A', rows,
    success(row) { this.current = row.id },
    failure() {},
    interrupted(row, failure) {
      this.current = row.id
      this.interruption = failure
      return 'test-interruption'
    },
  }
  const ctx = {
    llm: {
      async *stream({ provider, model }) {
        calls.push(provider)
        assert.equal(model, 'model-' + provider)
        yield* streams[provider]
      },
    },
  }
  const adapter = createRotation(ctx, state)
  const signal = new AbortController().signal
  return { calls, streams, state, signal, adapter, run: (options = {}) =>
    Array.fromAsync(adapter.stream({ signal, sessionId: 'session', messages: [], ...options })) }
}

test('成功后保留当前站，下一轮从该站开始并重新允许之前失败的站', async () => {
  const { calls, run, streams, state } = fixture()
  assert.deepEqual(await run(), [delta, stop])
  assert.deepEqual(calls, ['A', 'B', 'C'])
  assert.equal(state.current, 'C')
  await run()
  streams.C = [fail('TIMEOUT')]
  streams.A = [delta, stop]
  await run()
  assert.deepEqual(calls, ['A', 'B', 'C', 'C', 'C', 'A'])
  assert.equal(state.current, 'A')
})

test('一圈全部失败后停止，跳过禁用站，下一次手动请求可重新尝试', async () => {
  const { calls, run, state, adapter } = fixture()
  state.rows[2].enabled = false
  state.current = 'B'
  const [final] = await run()
  assert.equal(final.reason.failure.code, 'API_SWITCH_EXHAUSTED')
  assert.equal(adapter.providerRetryPolicy().maxRetries, 0)
  assert.deepEqual(calls, ['B', 'A'])
  await run()
  assert.deepEqual(calls, ['B', 'A', 'B', 'A'])
})

test('输出后断流或超时会立即停止，手动重试仍从原密钥开始', async () => {
  for (const code of ['TRANSPORT', 'TIMEOUT', 'SERVER', 'QUOTA']) {
    const { calls, streams, state, run } = fixture()
    streams.A = [delta, fail(code)]
    const [part, end] = await run()
    assert.equal(part, delta)
    assert.equal(end.reason.failure.code, 'API_SWITCH_INTERRUPTED')
    assert.equal(end.reason.failure.requestId, 'test-interruption')
    assert.equal(end.reason.failure.message, '当前中转站响应中断，为避免切换 API 导致缓存失效及额外费用，已停止自动轮换。请手动重试或切换中转站。')
    assert.equal(state.interruption.code, code)
    assert.deepEqual(calls, ['A'])
    streams.A = [delta, stop]
    assert.deepEqual(await run(), [delta, stop])
    assert.deepEqual(calls, ['A', 'A'])
  }
})

test('输出前额度不足仍自动切换，最后一把密钥输出后异常结束也属于断流', async () => {
  const { run, state, calls, streams } = fixture()
  streams.C = [delta]
  const end = (await run()).at(-1)
  assert.equal(end.reason.failure.code, 'API_SWITCH_INTERRUPTED')
  assert.equal(state.current, 'C')
  assert.deepEqual(calls, ['A', 'B', 'C'])
  streams.C = [delta, stop]
  await run()
  assert.deepEqual(calls, ['A', 'B', 'C', 'C'])
})

test('用户手动停止和后台断流不产生聊天切换操作', async () => {
  const { run, state, calls, streams } = fixture()
  const aborted = { type: 'finish', reason: { kind: 'aborted' } }
  streams.A = [delta, aborted]
  assert.deepEqual(await run(), [delta, aborted])
  streams.A = [delta, fail('TRANSPORT')]
  await run({ purpose: 'session-title' })
  assert.equal(state.interruption, undefined)
  assert.deepEqual(calls, ['A', 'A'])
})

test('取消和上下文压缩不换站', async () => {
  const { run, calls, streams } = fixture()
  streams.A = [fail('CONTEXT_WINDOW_EXCEEDED')]
  assert.equal((await run())[0].reason.failure.code, 'CONTEXT_WINDOW_EXCEEDED')
  await assert.rejects(run({ signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.deepEqual(calls, ['A'])
})

test('后台标题请求不改变聊天首选站', async () => {
  const { run, state } = fixture()
  await run({ purpose: 'session-title' })
  assert.equal(state.current, 'A')
})

test('空响应接着换站，工具调用正常返回', async () => {
  const { run, streams, calls } = fixture()
  streams.A = [stop]
  streams.B = [{ type: 'tool-call-delta', index: 0, name: 'tool', id: '1', argumentsDelta: '{}' },
    { type: 'finish', reason: { kind: 'tool-calls' } }]
  assert.deepEqual(await run(), streams.B)
  assert.deepEqual(calls, ['A', 'B'])
})

test('相同地址的密钥优先，忽略尾斜杠，站内从当前密钥循环', async () => {
  const { run, state, calls, streams } = fixture()
  state.rows[0].baseURL = 'https://API.test/v1/'
  state.rows[1].baseURL = 'https://api.test/v2'
  state.rows[2].baseURL = 'https://api.test/v1'
  await run()
  assert.deepEqual(calls, ['A', 'C'])
  streams.C = [fail('AUTH', 401)]
  streams.B = [delta, stop]
  await run()
  assert.deepEqual(calls.slice(2), ['C', 'A', 'B'])
  assert.equal(state.current, 'B')
})

test('限流尝试同站下一把密钥，连接、超时和服务器故障整站跳过，下一轮恢复', async () => {
  for (const [code, status] of [['TRANSPORT'], ['TIMEOUT'], ['SERVER', 503], ['HTTP_502', 502]]) {
    const { run, state, calls, streams } = fixture()
    state.rows[0].baseURL = state.rows[1].baseURL = 'https://a.test/v1'
    streams.A = [fail(code, status)]
    await run()
    assert.deepEqual(calls, ['A', 'C'])
    streams.C = [fail('QUOTA', 402)]
    streams.A = [fail('RATE_LIMIT', 429)]
    streams.B = [delta, stop]
    await run()
    assert.deepEqual(calls.slice(2), ['C', 'A', 'B'])
  }
})

test('同站直连失败后尝试自定义代理，代理失败后仍尝试下一把密钥', async () => {
  const { run, state, calls, streams } = fixture()
  for (const row of state.rows) row.baseURL = 'https://a.test/v1'
  state.rows[0].proxy = { mode: 'direct' }
  state.rows[1].proxy = { mode: 'custom', url: 'http://localhost:8080' }
  state.rows[2].proxy = { mode: 'custom', url: 'http://localhost:8081' }
  streams.A = [fail('TRANSPORT')]
  streams.B = [fail('PROXY')]
  assert.deepEqual(await run(), [delta, stop])
  assert.deepEqual(calls, ['A', 'B', 'C'])
  assert.equal(state.current, 'C')
})

test('手动切换按原有站内、跨站顺序选择下一把已启用密钥', () => {
  const { state } = fixture()
  const [a, b, c] = state.rows
  a.baseURL = c.baseURL = 'https://same.test'
  assert.equal(ordered(state.rows, a.id)[1], c)
  c.enabled = false
  assert.equal(ordered(state.rows, a.id)[1], b)
  b.enabled = false
  assert.equal(ordered(state.rows, a.id)[1], undefined)
})

test('New API 区分账户与令牌，支持站点汇率，未知币种保留点数', async () => {
  const token = { data: { total_available: 500000, user_quota: { total_available: 1500000 } } }
  assert.equal(parseToken(token), '账户 1,500,000 点 · 令牌 500,000 点')
  assert.equal(parseToken({ unlimited_quota: true }), '令牌不限额')
  const seen = []
  const actual = await queryBalance('https://example.test/gateway/v1/', 'demo', 'auto', async (url, options) => {
    seen.push([url, options.headers.Authorization, options.redirect])
    return Response.json(url.endsWith('status')
      ? { data: { quota_display_type: 'CNY', quota_per_unit: 500000, usd_exchange_rate: 7 } } : token)
  })
  assert.deepEqual(actual, { amount: '账户 ¥21 · 令牌 ¥7', depleted: false })
  assert.deepEqual(seen, [
    ['https://example.test/gateway/api/usage/token/', 'Bearer demo', 'error'],
    ['https://example.test/gateway/api/status', undefined, 'error'],
  ])
})

test('One API 兼容接口按百分之一单位计算用量，拒绝缺失数据', async () => {
  assert.equal(parseBilling({ hard_limit_usd: 25 }, {}), '')
  const result = await queryBalance('https://example.test/v1', 'demo', 'auto', async url => {
    if (url.endsWith('token/')) return new Response('not supported', { status: 404 })
    return Response.json(url.endsWith('subscription') ? { hard_limit_usd: 25 } : { total_usage: 133 })
  })
  assert.deepEqual(result, { amount: '23.67（站点单位）', depleted: false })
})

test('同站批量查余额不共享密钥或余额，只请求一次公共计价信息', async () => {
  const prices = new Map()
  let priceRequests = 0
  const fetcher = async (url, options) => {
    if (url.endsWith('/status')) {
      priceRequests++
      return Response.json({ data: { quota_display_type: 'USD', quota_per_unit: 100 } })
    }
    return Response.json({ data: { total_available: options.headers.Authorization === 'Bearer one' ? 100 : 300 } })
  }
  const amounts = await Promise.all(['one', 'two'].map(key => queryBalance('https://a.test/v1', key, 'auto', fetcher, prices)))
  assert.deepEqual(amounts.map(result => result.amount), ['令牌 $1', '令牌 $3'])
  assert.equal(priceRequests, 1)
})

test('DeepSeek 多币种、零余额和查询失败', async () => {
  assert.equal(parseDeepSeek({ balance_infos: [{ currency: 'CNY', total_balance: '0.00' }, { currency: 'USD', total_balance: '4' }] }), '0 CNY · 4 USD')
  assert.deepEqual(await queryBalance('https://api.deepseek.com/anthropic', 'demo', 'auto', async url => {
    if (url === 'https://api.deepseek.com/user/balance') return Response.json({ balance_infos: [{ currency: 'CNY', total_balance: '1.50' }] })
  }), { amount: '1.5 CNY', depleted: false })
  assert.deepEqual(await queryBalance('https://example.test/v1', 'demo', 'auto', async () => { throw Error('network') }),
    { amount: '未知', depleted: false })
})

test('额度耗尽筛选使用原始数值，区分无限令牌和已耗尽的共享账户', async () => {
  const empty = async data => (await queryBalance('https://example.test', 'demo', 'auto', async url =>
    Response.json({ data: url.endsWith('/status') ? { quota_display_type: 'USD', quota_per_unit: 5000000 } : data }))).depleted
  assert.equal(await empty({ total_available: 0 }), true)
  assert.equal(await empty({ total_available: 1 }), false)
  assert.equal(await empty({ total_available: 0, unlimited_quota: true }), false)
  assert.equal(await empty({ user_quota: { total_available: 0 }, unlimited_quota: true }), true)
})

test('混合轮换按请求筛选图片和思考档位，固定档位优先，不发送不兼容的请求', async () => {
  const calls = []
  const rows = ['text', 'vision', 'fixed'].map(id => ({ id, provider: id, name: id, model: id, enabled: true }))
  rows[2].effort = 'low'
  const state = { rows, current: 'text', success() {}, failure() {} }
  const adapter = createRotation({ llm: {
    async resolveModelInfo(provider) {
      return provider === 'text' ? { inputModalities: ['text'] } : {
        inputModalities: ['text', 'image'], defaultMaxTokens: 5000,
        reasoning: { efforts: [{ id: provider === 'fixed' ? 'low' : 'high', name: 'test' }] } }
    },
    async *stream(options) {
      calls.push([options.provider, options.reasoningEffort, options.maxTokens])
      yield* options.provider === 'vision' ? [fail('QUOTA', 402)] : [delta, stop]
    },
  } }, state)
  const image = [{ role: 'user', content: [{ type: 'image', ref: 'mock' }] }]
  const prepared = await adapter.prepareCall()
  assert.deepEqual(prepared.model.inputModalities, ['text', 'image'])
  assert.ok(prepared.model.reasoning.efforts.some(e => e.id === 'high'))
  assert.deepEqual(await Array.fromAsync(prepared.stream({ messages: image, reasoningEffort: 'high', maxTokens: 6000 })), [delta, stop])
  assert.deepEqual(calls, [['vision', 'high', 5000], ['fixed', 'low', 5000]])
  calls.length = 0
  rows[1].enabled = rows[2].enabled = false
  const noImage = await Array.fromAsync(adapter.stream({ messages: image }))
  assert.match(noImage[0].reason.failure.message, /图片/)
  assert.deepEqual(calls, [])
  rows[1].enabled = true
  await Array.fromAsync(adapter.stream({ messages: [], reasoningEffort: 'high' }))
  assert.deepEqual(calls.map(c => c[0]), ['vision'])
  rows[0].effort = 'off'
  await Array.fromAsync(adapter.stream({ messages: [], reasoningEffort: 'high' }))
  assert.equal(calls.at(-1)[0], 'text')
  assert.equal(calls.at(-1)[1], undefined)
})
