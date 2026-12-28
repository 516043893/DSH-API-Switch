import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import * as plugin from '../index.js'
import { MODEL, PROVIDER } from '../rotation.js'

const packages = process.env.DSH_PACKAGES ||
  '/Applications/DeepSeek Harness.app/Contents/Resources/app/dsh/node_modules/@deepseek-ai'
const load = name => import(pathToFileURL(join(packages, name, 'lib', 'index.js')))

const hostOptions = { skip: !existsSync(join(packages, 'dsh-llm', 'lib', 'index.js')) && '请设置 DSH_PACKAGES 指向 @deepseek-ai 目录' }

test('DSH 插件管理器无需版本豁免即可接受两个已验证的宿主版本', hostOptions, async () => {
  const { evaluatePluginCompatibility } = await load('dsh-app-boot')
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  for (const version of ['0.3.0-rc.4', '0.4.0-rc.1']) {
    assert.equal(evaluatePluginCompatibility(manifest, {}, version), undefined, version)
  }
})

async function host(t) {
  const [{ Context }, { default: Registry }, { default: Gateway }, { default: Llm }, pi] =
    await Promise.all(['cordis', 'dsh-typert-registry', 'dsh-api-gateway', 'dsh-llm', 'dsh-llm-pi-ai'].map(load))
  const ctx = new Context()
  const home = mkdtempSync(join(tmpdir(), 'api-switch-'))
  const keys = new Map([['NATIVE_KEY', 'demo-original']])
  ctx.provide('credentials', {
    resolve: async key => ({ value: keys.get(key) }),
    describe: async () => ({ masked: 'sk-sample••••••••1234' }),
    set: async (key, value) => keys.set(key, value),
    unset: async key => keys.delete(key),
  })
  ctx.provide('profileContext', { home, name: 'test' })
  ctx.provide('remoteAccess', {})
  const handles = []
  t.after(async () => { for (const item of handles.reverse()) await item.dispose() })
  for (const component of [Registry, Gateway, Llm, pi, plugin]) {
    const handle = ctx.plugin(component, {})
    handles.push(handle)
    await handle
  }
  const rpc = (action, args = {}) => ctx.typertGateway.invoke({
    namespace: 'apiSwitch', method: 'manage', args: { request: { ...args, action } },
    peer: { principal: { kind: 'owner' }, signal: new AbortController().signal },
  })
  return { ctx, home, keys, rpc }
}

test('本机 DSH 宿主、RPC、真实协议序列化与模拟站点联调', hostOptions, async t => {
  const { ctx, home, keys, rpc } = await host(t)
  const endpoint = {
    name: 'A', api: 'openai-completions', baseURL: 'https://a.test/v1', model: 'model-a', key: 'demo-manual',
  }
  const result = await rpc('save', endpoint)
  assert.ok(result.rows, result.error)
  const first = result.rows[0]
  assert.equal(first.keyMask, '••••1234')
  assert.equal(JSON.stringify(result).includes(endpoint.key), false)
  assert.equal(readFileSync(join(home, 'api-switch/test.json'), 'utf8').includes(endpoint.key), false)
  const migrated = await rpc('save', { ...first, baseURL: 'https://other.test/v1' })
  assert.match(migrated.error, /重新填写/)

  const native = { apiKeyEnv: 'NATIVE_KEY', baseURL: 'https://b.test/v1', api: 'openai-completions', models: [{ id: 'model-b' }] }
  ctx.piAiProviders.register('relay-b', native)
  const { catalog } = await rpc('catalog')
  assert.deepEqual(catalog.map(c => c.provider), ['relay-b'])
  const imported = await rpc('save', { name: 'B', provider: 'relay-b', model: catalog[0].models[0], imported: true })
  assert.equal(imported.rows.length, 2)
  assert.deepEqual((await rpc('models', { id: imported.rows[1].id })).models, ['model-b'])
  const second = imported.rows[1]
  const hits = []
  let rejectAll = false
  let recovered = false
  let interrupt = false
  t.mock.method(globalThis, 'fetch', async (target, init) => {
    const url = new URL(target.url ?? target)
    const params = JSON.parse(init?.body ?? await target.text())
    const key = new Headers(init?.headers ?? target.headers).get('authorization')
    hits.push([url.host, params.model, key])
    if (rejectAll || (url.hostname === 'a.test' && !recovered)) {
      return Response.json({ error: { message: 'insufficient balance 余额不足，需充值 ' + key } }, { status: 402 })
    }
    const frames = [{ delta: { role: 'assistant', content: 'OK' }, finish_reason: null }, { delta: {}, finish_reason: 'stop' }]
    const sse = frames.map(frame => 'data: ' + JSON.stringify({
      id: 'fake', object: 'chat.completion.chunk', model: 'model-b', created: 1700000000, choices: [{ index: 0, ...frame }],
    }) + '\n\n').join('') + 'data: [DONE]\n\n'
    if (interrupt) {
      // 发出第一段文字后断开，经过 DSH 的真实流式解析器。
      const partial = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sse.slice(0, sse.indexOf('\n\n') + 2)))
          setTimeout(() => controller.error(new Error('模拟断流')), 15)
        },
      })
      return new Response(partial, { headers: { 'content-type': 'text/event-stream' } })
    }
    return new Response(sse, { headers: { 'content-type': 'text/event-stream' } })
  })
  const send = async () => {
    const signal = new AbortController().signal
    const call = await ctx.llm.prepareCall({ provider: PROVIDER, model: MODEL }, signal)
    assert.equal(call.retryPolicy.maxRetries, 0)
    return Array.fromAsync(call.stream({ ...call.config, signal, messages: [{ role: 'user', content: [{ type: 'text', text: 'OK' }] }] }))
  }
  assert.equal((await send()).at(-1).reason.kind, 'stop')
  assert.deepEqual(hits, [['a.test', 'model-a', 'Bearer demo-manual'], ['b.test', 'model-b', 'Bearer demo-original']])
  const rotated = await rpc('get')
  assert.equal(rotated.current, second.id)
  assert.equal(rotated.status[first.id].issue.http, 402)
  assert.match(rotated.status[first.id].issue.message, /余额不足，需充值/)
  assert.doesNotMatch(JSON.stringify(rotated), /demo-manual/)
  rejectAll = true
  keys.set('NATIVE_KEY', 'demo-rotated')
  const failure = (await send()).at(-1).reason.failure
  assert.equal(failure.code, 'API_SWITCH_EXHAUSTED')
  assert.deepEqual(hits.slice(2), [['b.test', 'model-b', 'Bearer demo-rotated'], ['a.test', 'model-a', 'Bearer demo-manual']])
  const tested = await rpc('test', { id: first.id })
  assert.equal(tested.current, second.id)
  assert.equal(tested.status[first.id].issue.message, rotated.status[first.id].issue.message)
  assert.equal(tested.status[second.id].issue.http, 402)
  assert.doesNotMatch(JSON.stringify([failure, tested]), /demo-manual|demo-rotated/)
  rejectAll = false
  recovered = true
  const passed = await rpc('test', { id: first.id })
  assert.equal(passed.status[first.id].issue, undefined)
  assert.equal(passed.current, second.id)
  assert.equal((await send()).at(-1).reason.kind, 'stop')
  assert.equal((await rpc('get')).status[second.id].issue, undefined)
  assert.equal((await rpc('move', { id: second.id, direction: -1 })).rows[0].id, second.id)
  assert.equal((await rpc('toggle', { id: second.id })).current, first.id)
  const third = (await rpc('save', { ...endpoint, name: 'A2', baseURL: 'https://a.test/v1/' })).rows.at(-1)
  assert.equal(third.site, first.site)
  const reordered = await rpc('move', { scope: 'site', id: first.id, position: 1 })
  assert.deepEqual(reordered.rows.map(r => r.name), ['A', 'A2', 'B'])
  const local = await rpc('move', { scope: 'key', id: third.id, position: 1 })
  assert.deepEqual(local.rows.map(r => r.name), ['A2', 'A', 'B'])
  const ids = [first.id, third.id]
  assert.equal((await rpc('disable', { ids })).current, null)
  assert.equal((await rpc('enable', { ids })).current, third.id)
  const after = await rpc('delete', { ids: [third.id, second.id] })
  assert.equal(after.current, first.id)
  assert.equal(after.rows.length, 1)
  interrupt = true
  const interrupted = (await send()).at(-1).reason.failure
  assert.equal(interrupted.code, 'API_SWITCH_INTERRUPTED')
  assert.ok(interrupted.requestId)
  const { requestId } = interrupted
  const paused = await rpc('get')
  assert.equal(paused.current, first.id)
  assert.equal(paused.status[first.id].result, '断流')
  assert.match((await rpc('switch', { requestId })).error, /没有其他/)
  const backup = (await rpc('save', { ...endpoint, name: '备用', baseURL: 'https://backup.test/v1' })).rows.at(-1)
  const prior = hits.length
  assert.match((await rpc('switch', { requestId })).notice, /已切换至 备用/)
  assert.match((await rpc('switch', { requestId })).error, /已失效/)
  assert.equal((await rpc('get')).current, backup.id)
  assert.equal(hits.length, prior)
  interrupt = false
  assert.equal((await send()).at(-1).reason.kind, 'stop')
  assert.equal(hits.at(-1)[0], 'backup.test')
  await rpc('delete', { id: backup.id })
  await rpc('delete', { id: first.id })
  assert.deepEqual([...keys.keys()], ['NATIVE_KEY'])
  assert.deepEqual(await ctx.llm.listModels(PROVIDER), [])
})

test('代理凭据与批量管理，改地址不继承密码，清除代理不改 API Key', hostOptions, async t => {
  const { home, rpc, keys } = await host(t)
  const input = { name: '主密钥', api: 'openai-completions', baseURL: 'https://relay.test/v1', model: 'mock', key: 'demo-only' }
  const a = (await rpc('save', input)).rows[0]
  const b = (await rpc('save', { ...input, name: '备用' })).rows[1]
  const ids = [a.id, b.id]
  const proxy = { mode: 'custom', url: 'http://127.0.0.1:8888', username: 'demo', password: 'test-password' }
  for (const url of ['socks5://localhost:7890', 'http://user:pass@localhost:7890', 'http://host/path']) {
    assert.match((await rpc('setProxy', { ids, proxy: { ...proxy, url } })).error, /代理地址/)
  }
  const edited = await rpc('setProxy', { ids, proxy })
  assert.ok(edited.rows.every(row => row.proxy.hasPassword))
  assert.equal(edited.current, a.id)
  assert.doesNotMatch(JSON.stringify(edited), /test-password|DSH_API_PROXY_/)
  assert.doesNotMatch(readFileSync(join(home, 'api-switch/test.json'), 'utf8'), /test-password/)
  const secrets = () => [...keys.keys()].filter(k => k.startsWith('DSH_API_PROXY_'))
  assert.equal(secrets().length, 1)
  const kept = await rpc('save', { ...edited.rows[0], name: '重命名' })
  assert.ok(kept.rows[0].proxy.hasPassword)
  const changed = await rpc('save', { ...kept.rows[0], proxy: { ...kept.rows[0].proxy, url: 'https://localhost:8443' } })
  assert.equal(changed.rows[0].proxy.hasPassword, false)
  assert.ok(changed.rows[1].proxy.hasPassword)
  await rpc('delete', { id: b.id })
  assert.equal(secrets().length, 0)
  await rpc('setProxy', { ids: [a.id], proxy })
  const clear = await rpc('setProxy', { ids: [a.id], proxy: { mode: 'default' } })
  assert.equal(clear.rows[0].proxy.mode, 'default')
  assert.equal(secrets().length, 0)
  assert.ok([...keys.values()].includes('demo-only'))
})

test('本地代理实测，验证代理不带密钥，同站故障换密钥，并发余额与外部请求独立', hostOptions, async t => {
  const previous = process.env.DSH_PACKAGES
  process.env.DSH_PACKAGES = packages
  t.after(() => { if (previous) process.env.DSH_PACKAGES = previous; else delete process.env.DSH_PACKAGES })
  const { ctx, rpc } = await host(t)
  const hits = []
  let interrupt = false
  let reject = true
  async function server(name) {
    const service = createServer((req, res) => {
      req.resume()
      hits.push([name, req.method, req.headers.authorization, req.headers['proxy-authorization']])
      if (name === 'reject' && reject) return res.writeHead(407).end()
      if (req.method === 'HEAD') return res.writeHead(200).end()
      if (req.url.endsWith('/models')) {
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ data: [{ id: name }] }))
      }
      if (req.method === 'GET') {
        res.setHeader('Content-Type', 'application/json')
        return res.end(JSON.stringify({ data: { total_available: name === 'proxy' ? 50 : 5 } }))
      }
      res.setHeader('Content-Type', 'text/event-stream')
      for (const frame of [{ delta: { role: 'assistant', content: 'OK' }, finish_reason: null }, { delta: {}, finish_reason: 'stop' }]) {
        res.write('data: ' + JSON.stringify({ id: 'fake', object: 'chat.completion.chunk', model: 'model-a',
          created: 1700000000, choices: [{ index: 0, ...frame }] }) + '\n\n')
        if (interrupt) return setTimeout(() => res.destroy(), 50)
      }
      res.end('data: [DONE]\n\n')
    })
    if (name === 'reject') service.on('connect', (req, socket) => {
      hits.push([name, req.method, req.headers.authorization, req.headers['proxy-authorization']])
      socket.end('HTTP/1.1 407 Proxy Authentication Required\r\nContent-Length: 0\r\n\r\n')
    })
    service.listen(0, '127.0.0.1')
    await once(service, 'listening')
    t.after(() => { service.close(); service.closeAllConnections() })
    return 'http://127.0.0.1:' + service.address().port
  }
  const baseURL = await server('direct')
  const proxy = { mode: 'custom', url: await server('proxy'), username: 'demo', password: 'test-password' }
  const rejected = { mode: 'custom', url: await server('reject') }
  const auth = 'Basic ' + Buffer.from('demo:test-password').toString('base64')
  const ping = await rpc('testProxy', { baseURL, proxy })
  assert.match(ping.notice, /连接成功/, JSON.stringify(ping))
  assert.deepEqual(hits.pop(), ['proxy', 'HEAD', undefined, auth])
  const tunnel = await rpc('testProxy', { baseURL: baseURL.replace('http:', 'https:'), proxy: rejected })
  assert.match(tunnel.error, /代理认证失败/)
  assert.deepEqual(hits.pop(), ['reject', 'CONNECT', undefined, undefined])
  const input = { api: 'openai-completions', model: 'model-a', baseURL, balance: 'new' }
  const a = (await rpc('save', { ...input, name: 'A', key: 'fake-a', proxy: rejected })).rows[0]
  const b = (await rpc('save', { ...input, name: 'B', key: 'fake-b', proxy })).rows[1]
  const c = (await rpc('save', { ...input, name: 'C', key: 'fake-c', proxy: { mode: 'direct' } })).rows[2]
  const queried = await rpc('models', b)
  assert.deepEqual(queried.models, ['proxy'], queried.error)
  assert.deepEqual(hits.pop(), ['proxy', 'GET', 'Bearer fake-b', auth])
  assert.deepEqual((await rpc('models', { ...b, proxy: { mode: 'direct' } })).models, ['direct'])
  assert.deepEqual(hits.pop(), ['direct', 'GET', 'Bearer fake-b', undefined])
  assert.match((await rpc('models', a)).error, /代理认证失败/)
  assert.deepEqual(hits.splice(0), [['reject', 'GET', 'Bearer fake-a', undefined]])
  const unavailable = await rpc('refresh', { ids: [a.id] })
  assert.equal(unavailable.status[a.id].result, '代理异常')
  assert.equal(unavailable.status[a.id].issue.http, 407)
  assert.match(unavailable.status[a.id].issue.message, /代理认证失败/)
  assert.deepEqual(hits.splice(0), [['reject', 'GET', 'Bearer fake-a', undefined]])
  reject = false
  assert.equal((await rpc('refresh', { ids: [a.id] })).status[a.id].issue, undefined)
  reject = true
  hits.length = 0
  const signal = new AbortController().signal
  async function send() {
    const call = await ctx.llm.prepareCall({ provider: PROVIDER, model: MODEL }, signal)
    return Array.fromAsync(call.stream({ ...call.config, signal, messages: [{ role: 'user', content: [{ type: 'text', text: 'OK' }] }] }))
  }
  const chunks = await send()
  const snapshot = await rpc('get')
  assert.equal(chunks.at(-1).reason.kind, 'stop', JSON.stringify(snapshot.status))
  assert.equal(snapshot.status[a.id].result, '代理异常')
  assert.equal(snapshot.current, b.id)
  assert.deepEqual(hits.splice(0), [['reject', 'POST', 'Bearer fake-a', undefined], ['proxy', 'POST', 'Bearer fake-b', auth]])
  const [balances, testResult] = await Promise.all([rpc('refresh', { ids: [b.id, c.id] }), rpc('test', { id: b.id }), fetch(baseURL)])
  assert.equal(balances.status[b.id].amount, '令牌 50 点')
  assert.equal(balances.status[c.id].amount, '令牌 5 点')
  assert.equal(testResult.status[b.id].result, '测试通过')
  assert.ok(hits.some(h => h[0] === 'direct' && h[2] === 'Bearer fake-c'))
  assert.ok(hits.some(h => h[0] === 'proxy' && h[2] === 'Bearer fake-b'))
  for (const [name, , key, header] of hits) {
    assert.equal(header, name === 'proxy' ? auth : undefined)
    if (key) assert.equal(key, name === 'proxy' ? 'Bearer fake-b' : 'Bearer fake-c')
  }
  // 代理转发了第一段内容后断开，不能重放到下一把直连密钥。
  hits.length = 0
  interrupt = true
  const failure = (await send()).at(-1).reason.failure
  assert.equal(failure.code, 'API_SWITCH_INTERRUPTED')
  assert.equal((await rpc('get')).current, b.id)
  assert.equal((await rpc('get')).status[b.id].result, '断流')
  assert.deepEqual(hits, [['proxy', 'POST', 'Bearer fake-b', auth]])
  await rpc('switch', { requestId: failure.requestId })
  assert.equal((await rpc('get')).current, c.id)
  assert.equal(hits.length, 1)
})

test('获取模型使用当前站点的密钥，不写配置、不跨域复用，错误可读且不回显密钥', hostOptions, async t => {
  const { rpc, home } = await host(t)
  const baseURL = 'https://relay.test/gateway/v1/'
  const api = 'openai-completions'
  const draft = { baseURL, api, key: 'demo-credential' }
  const calls = []
  let response = () => Response.json({ data: [{ id: 'B' }, { id: 'A' }, { id: 'B' }, {}] })
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([String(url), new Headers(options.headers).get('authorization'), options.redirect])
    return response()
  })
  const result = await rpc('models', draft)
  assert.deepEqual(result.models, ['B', 'A'], result.error)
  assert.deepEqual((await rpc('get')).rows, [])
  const old = (await rpc('save', { ...draft, model: 'A', name: 'A' })).rows[0]
  const file = join(home, 'api-switch/test.json')
  const before = readFileSync(file, 'utf8')
  assert.deepEqual((await rpc('models', old)).models, ['B', 'A'])
  assert.deepEqual((await rpc('models', { ...old, key: 'replacement' })).models, ['B', 'A'])
  assert.match((await rpc('models', { ...old, baseURL: 'https://other.test/v1' })).error, /重新填写/)
  assert.match((await rpc('models', { api, baseURL })).error, /API Key/)
  assert.deepEqual(calls, ['demo-credential', 'demo-credential', 'replacement'].map(key =>
    ['https://relay.test/gateway/v1/models', 'Bearer ' + key, 'error']))
  response = () => Response.json({ error: { message: 'demo-credential' } }, { status: 401 })
  const denied = await rpc('models', old)
  assert.match(denied.error, /401/)
  assert.doesNotMatch(JSON.stringify(denied), /demo-credential/)
  response = () => Response.json({ data: [] })
  assert.match((await rpc('models', old)).error, /空|没有|未返回/)
  response = () => new Response('<html></html>')
  assert.match((await rpc('models', old)).error, /格式|JSON/)
  assert.equal(readFileSync(file, 'utf8'), before)
})

test('模型查询适配 OpenAI、Anthropic、Gemini 的路径、认证与分页', hostOptions, async t => {
  const { rpc } = await host(t)
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, search } = new URL(url)
    const headers = new Headers(options.headers)
    calls.push([pathname + search, headers.get('authorization'), headers.get('x-api-key'), headers.get('x-goog-api-key')])
    if (pathname === '/models') return new Response('', { status: 404 })
    if (pathname.startsWith('/v1beta/')) return Response.json(search
      ? { models: [{ name: 'models/gemini-two' }] }
      : { models: [{ name: 'models/gemini-one' }], nextPageToken: 'a+b' })
    return Response.json(search ? { data: [{ id: 'two' }] } : { data: [{ id: 'one' }], last_id: 'one', has_more: true })
  })
  for (const [api, path] of [['openai-responses', ''], ['anthropic-messages', '/anthropic'], ['google-generative-ai', '/v1beta']]) {
    const result = await rpc('models', { baseURL: 'https://relay.test' + path, api, key: 'demo' })
    assert.deepEqual(result.models, api === 'google-generative-ai' ? ['gemini-one', 'gemini-two'] : ['one', 'two'], result.error)
  }
  assert.deepEqual(calls, [
    ['/models', 'Bearer demo', null, null], ['/v1/models', 'Bearer demo', null, null],
    ['/v1/models?after=one', 'Bearer demo', null, null],
    ['/anthropic/v1/models', null, 'demo', null], ['/anthropic/v1/models?after_id=one', null, 'demo', null],
    ['/v1beta/models', null, null, 'demo'], ['/v1beta/models?pageToken=a%2Bb', null, null, 'demo'],
  ])
})
