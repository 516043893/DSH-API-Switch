import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as plugin from '../index.js'
import { MODEL, PROVIDER } from '../rotation.js'

const packages = process.env.DSH_PACKAGES ||
  '/Applications/DeepSeek Harness.app/Contents/Resources/app/dsh/node_modules/@deepseek-ai'
const load = name => import(pathToFileURL(join(packages, name, 'lib', 'index.js')))

test('本机 DSH 宿主、RPC、真实协议序列化与模拟站点联调', {
  skip: !existsSync(join(packages, 'dsh-llm', 'lib', 'index.js')) && '请设置 DSH_PACKAGES 指向 @deepseek-ai 目录',
}, async t => {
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
