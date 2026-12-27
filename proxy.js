import { AsyncLocalStorage } from 'node:async_hooks'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

// 和 DSH 使用同一份 undici，兼容本地目录安装及打包后的桌面端。
function hostNetwork() {
  const paths = [dirname(process.argv[1] || process.execPath)]
  if (process.resourcesPath) paths.push(join(process.resourcesPath, 'app/dsh'))
  if (process.env.DSH_PACKAGES) paths.push(process.env.DSH_PACKAGES)
  const entry = createRequire(import.meta.url).resolve('@deepseek-ai/dsh-http-proxy', { paths })
  return createRequire(entry)('undici')
}

function proxyError(message, status) {
  const error = new Error(message)
  error.failure = { code: 'PROXY', message, status }
  return error
}

// 不把代理返回的原始错误、鉴权头或密码带进对话和日志。
function describeError(error) {
  if (error?.failure?.code === 'PROXY') return error
  // CONNECT 失败时，Node fetch 会在外层再包一层 Request was cancelled。
  const message = [error, error?.cause, error?.cause?.cause].map(e => [e?.status, e?.code, e?.message].join(' ')).join(' ')
  if (/407|proxy authentication/i.test(message)) return proxyError('代理认证失败，请检查用户名和密码。', 407)
  if (/timeout|timed out/i.test(message)) return proxyError('通过代理连接超时，请检查代理及站点是否可达。')
  if (/certificate|CERT_|TLS|SSL/i.test(message)) return proxyError('代理或站点的 TLS 连接失败，请检查协议和证书。')
  return proxyError('无法通过代理连接站点，请检查代理地址、端口和认证信息。')
}

async function proxyFetch(url, options) {
  try {
    const response = await fetch(url, options)
    if (response.status === 407) throw new Error('HTTP 407')
    return response
  } catch (error) {
    // 未开放的余额接口可能重定向到登录页，此时仍应尝试兼容接口。
    if (/redirect/i.test(error.cause?.message)) throw error
    throw describeError(error)
  }
}

export function createNetwork(ctx) {
  const scope = new AsyncLocalStorage()
  let network, original, router

  // DSH 的模型接口内部调用 fetch，不接受单次请求的 dispatcher。
  // 只给当前异步调用链选路；DSH 其他请求原样交回宿主，绝不切换进程环境变量。
  function install() {
    try {
      network ??= hostNetwork()
      if (network.getGlobalDispatcher() === router) return
      original = network.getGlobalDispatcher()
      router = original.compose(next => (options, handler) => {
        const agent = scope.getStore()
        return agent ? agent.dispatch(options, handler) : next(options, handler)
      })
      network.setGlobalDispatcher(router)
    } catch {
      throw proxyError('无法加载 DSH 的网络组件，已停止请求。请检查 DSH 版本。')
    }
  }

  function dispose() {
    if (router && network.getGlobalDispatcher() === router) network.setGlobalDispatcher(original)
  }

  async function open(proxy, password) {
    if (proxy.ref) {
      try { password = (await ctx.credentials.resolve(proxy.ref))?.value } catch { password = undefined }
      if (!password) throw proxyError('无法读取代理密码，请重新保存代理设置。')
    }
    install()
    if (proxy.mode === 'direct') return new network.Agent()
    const token = proxy.username ? 'Basic ' + Buffer.from(proxy.username + ':' + (password || '')).toString('base64') : undefined
    return new network.ProxyAgent({ uri: proxy.url, token, connectTimeout: 8000, allowH2: false })
  }

  async function run(proxy, task, password) {
    if (!proxy) return task(fetch)
    const agent = await open(proxy, password)
    try { return await scope.run(agent, task, proxy.mode === 'custom' ? proxyFetch : fetch) }
    finally { void agent.close() }
  }

  async function* stream(row, options) {
    if (!row.proxy) return yield* ctx.llm.stream(options)
    const agent = await open(row.proxy)
    const custom = row.proxy.mode === 'custom'
    let iterator
    try {
      // 异步生成器直到 next() 才真正发请求。每次迭代都绑定同一代理，避免并发串线。
      iterator = scope.run(agent, () => ctx.llm.stream(options)[Symbol.asyncIterator]())
      while (true) {
        const { done, value } = await scope.run(agent, () => iterator.next())
        if (done) return
        const failure = value.type === 'finish' && value.reason.failure
        if (custom && failure && isProxyFailure(failure)) throw describeError(failure)
        yield value
      }
    } catch (error) {
      if (custom && isProxyFailure(error.failure ?? error)) throw describeError(error.failure ?? error)
      throw error
    } finally {
      try { await iterator?.return?.() } finally { void agent.close() }
    }
  }

  // 只访问所选站点的根路径，不带模型密钥，不跟随重定向，不调用第三方 IP 查询服务。
  async function check(proxy, password, origin) {
    const started = Date.now()
    try {
      const response = await run(proxy, request => request(origin, {
        method: 'HEAD', signal: AbortSignal.timeout(8000), redirect: 'manual',
      }), password)
      if (response.status >= 500) throw proxyError('通过代理访问站点返回 HTTP ' + response.status + '，请检查代理和站点。')
      return '连接成功 · HTTP ' + response.status + ' · ' + (Date.now() - started) + ' ms'
    } catch (error) {
      throw describeError(error)
    }
  }

  return { run, stream, check, dispose }
}

function isProxyFailure(error) {
  if (error.status && error.status !== 407) return false
  return error.status === 407 || ['HTTP_407', 'TRANSPORT', 'TIMEOUT', 'STREAM_CLOSED'].includes(error.code) ||
    /proxy|407|fetch failed|connection error|socket|ECONN|ENOTFOUND|timed? ?out/i.test(error.message)
}
