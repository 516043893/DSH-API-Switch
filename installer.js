import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { Script } from 'node:vm'
import { InputError, requireValue } from './transfer.js'

const name = '@local/dsh-api-switch'
const maxSize = 16 * 1024 * 1024
const manifest = root => JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
// HMR 会销毁发起更新的插件实例。同一配置的新实例继续展示这次操作的结果。
const jobs = globalThis[Symbol.for(name + '/updates')] ??= new Map()

function sourceOf(profile, root, repo) {
  if (!profile?.dir) return
  try {
    const spec = manifest(profile.dir).dependencies?.[name]
    if (!spec || existsSync(join(root, '.git')) ||
      realpathSync(join(profile.dir, 'node_modules', name)) !== root) return
    if (spec.startsWith('link:')) {
      const target = spec.slice(5).replace(/^~(?=[\\/])/, homedir())
      if (realpathSync(resolve(profile.dir, target)) === root && !root.split(/[\\/]/).includes('node_modules')) return { method: 'link' }
    }
    const [origin, ref] = spec.split('#')
    const address = origin.replace(/^git\+/, '').replace(/\.git$/, '').toLowerCase()
    if (['https://github.com/', 'github:', 'git@github.com:', 'ssh://git@github.com/'].some(prefix =>
      address === prefix + repo.toLowerCase()) && /^(v?\d+\.\d+\.\d+|[a-f0-9]{40})$/.test(ref)) return { method: 'git', spec }
  } catch { /* 未知来源不修改，保留手动下载。 */ }
}

async function download(release, signal) {
  const response = await fetch(release.url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]), credentials: 'omit',
  })
  requireValue(response.ok, '下载失败，GitHub 返回 HTTP ' + response.status + '。')
  const parts = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    requireValue(size <= release.size, '安装包大小不符，已取消更新。')
    parts.push(chunk)
  }
  const bytes = Buffer.concat(parts)
  requireValue(size === release.size && 'sha256:' + createHash('sha256').update(bytes).digest('hex') === release.digest,
    '安装包 SHA-256 校验失败，已取消更新。')
  return bytes
}

// 使用 DSH 随附的 ZIP 组件，只解压本仓库发布包的单一根目录。
function unpack(bytes, profile, version) {
  const host = createRequire(profile.installAnchor)
  let zip
  try { zip = host('fflate') }
  catch { zip = createRequire(host.resolve('@deepseek-ai/dsh-session-log-export'))('fflate') }
  let total = 0
  const prefix = 'dsh-api-switch/'
  const files = zip.unzipSync(bytes, { filter(entry) {
    const path = entry.name.slice(prefix.length)
    total += entry.originalSize
    requireValue(entry.name.startsWith(prefix) && total <= maxSize * 3 &&
      !path.split('/').some(part => part && !/^[\w-][\w.-]*$/.test(part)), '安装包路径或大小异常。')
    return !entry.name.endsWith('/')
  } })
  const pkg = JSON.parse(Buffer.from(files[prefix + 'package.json']).toString())
  requireValue(pkg.name === name && pkg.version === version && pkg.dsh?.bundle?.patch === './cordis.patch.yml' &&
    ['index.js', 'client.js', 'updates.js', 'installer.js', 'balance.js', 'rotation.js', 'models.js', 'proxy.js',
      'transfer.js', 'cordis.patch.yml', 'locale/zh.json', 'locale/en.json', 'icon.svg'].every(file => files[prefix + file]?.length),
    '安装包内容、名称或版本不符。')
  const { evaluatePluginCompatibility } = host('@deepseek-ai/dsh-app-boot')
  requireValue(!evaluatePluginCompatibility(pkg), '新版插件与当前 DSH 不兼容，请先升级 DSH。')
  const client = Buffer.from(files[prefix + 'client.js']).toString()
  new Script(client)
  requireValue(client.includes("const clientVersion = '" + version + "'"), '安装包的界面版本不匹配。')
  return Object.entries(files).map(([path, data]) => [path.slice(prefix.length), data])
}

export function createInstaller(ctx, root, current, repo, signal) {
  const profile = ctx?.get('profileContext')
  const source = sourceOf(profile, root, repo)
  const status = () => jobs.get(profile?.dir)
  const running = () => ctx.get('apiSwitch')?.version
  let requests = 0, idle
  function beginRequest() {
    requireValue(!['applying', 'restoring'].includes(status()?.phase), '插件正在更新，请稍后重试。')
    requests++
    return () => { if (--requests === 0) idle?.() }
  }
  function method(release) {
    if (source?.method === 'link' && release.hasZip && /^sha256:[a-f0-9]{64}$/.test(release.digest) &&
      Number.isSafeInteger(release.size) && release.size > 0 && release.size <= maxSize && profile.installAnchor) return 'link'
    if (source?.method === 'git' && ctx.get('pluginManager')?.installBundle) return 'git'
  }
  function start(version, kind, lookup) {
    requireValue(!status()?.busy && status()?.phase !== 'restart', '已有更新正在进行或等待重启。')
    const set = (phase, message, busy = false) => jobs.set(profile.dir, { phase, message, busy, version })
    const progress = (phase, message) => set(phase, message, true)
    progress('download', kind === 'git' ? '正在确认正式版提交…' : '正在下载并校验安装包…')

    async function waitForIdle() {
      while (requests) {
        progress('waiting', '有模型请求正在执行，结束后自动更新。')
        await new Promise(resolve => { idle = resolve })
        idle = undefined
      }
      signal.throwIfAborted()
      const active = sourceOf(profile, root, repo)
      const pkg = manifest(root)
      requireValue(active?.method === kind && active.spec === source.spec && pkg.name === name && pkg.version === current,
        '插件安装位置或版本已变化，请重启 DSH 后重试。')
    }
    function activated(result) {
      if (result?.application === 'failed' || result?.application === 'cancelled') return false
      if (result?.restartReason || result?.pending?.length || result?.application === 'restart-required') {
        set('restart', '已安装 v' + version + '。请在任务结束后完全退出并重新打开 DSH。')
      } else if (running() === version) {
        set('done', '已更新至 v' + version + '，无需重启 DSH。')
      } else return false
      return true
    }
    function restored(ok) {
      if (ok && running() === current) set('rollback', '新版本未能启动，已回滚至 v' + current + '。')
      else set('failed', '无法确认旧版本已恢复，请重启 DSH 并检查插件。')
    }
    async function linked(release) {
      const bytes = await download(release, signal)
      const files = unpack(bytes, profile, version)
      const dir = mkdtempSync(join(dirname(root), '.dsh-api-switch-' + current + '-'))
      const next = join(dir, 'next'), backup = join(dir, 'previous')
      try {
        for (const [path, data] of files) {
          const file = join(next, path)
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(file, data)
        }
        // 先等空闲再排队。进入 DSH 的排他区后再次检查，避免占用宿主锁等待长对话。
        const hmr = ctx.get('hmr')
        const hot = hmr?.runExclusive && hmr?.reconcileProfile
        const reload = () => hmr.reconcileProfile(['dsh-api-switch'])
        const replace = async () => {
          if (requests) return false
          signal.throwIfAborted()
          progress('applying', '正在备份并加载新版本…')
          renameSync(root, backup)
          try {
            renameSync(next, root)
            if (activated(hot ? await reload() : { restartReason: 'no-hmr' })) return true
          } catch { /* 恢复文件后再次调用官方 HMR，重新注册旧适配器和设置页。 */ }
          progress('restoring', '正在恢复原版本…')
          if (existsSync(root)) renameSync(root, next)
          renameSync(backup, root)
          try {
            const result = hot && await reload()
            restored(!result?.restartReason && !result?.pending?.length)
          } catch { restored(false) }
          return true
        }
        do { await waitForIdle() } while (!(await (hot ? hmr.runExclusive(replace) : replace())))
      } finally {
        // 成功时保留原目录作为备份。任何异常都不能删除尚未还原的备份。
        if (!existsSync(backup)) rmSync(dir, { force: true, recursive: true })
      }
    }
    async function git(release) {
      const manager = ctx.get('pluginManager')
      const response = await fetch('https://api.github.com/repos/' + repo + '/commits/' + release.tag, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), redirect: 'error',
      })
      const sha = response.ok && (await response.json()).sha
      requireValue(/^[a-f0-9]{40}$/.test(sha), '无法确认正式版提交，请稍后重试。')
      const install = (spec, version) => manager.installBundle(spec, { expected: { name, version }, saveExact: true })
      await waitForIdle()
      progress('applying', 'DSH 正在安装并加载 Git 正式版…')
      // Git 依赖由 DSH 管理，不能覆盖 pnpm 中的包或在外层重复获取 HMR 锁。
      const result = await install('https://github.com/' + repo + '.git#' + sha, version).catch(() => ({ application: 'failed' }))
      if (activated(result)) return
      if (!result.changed && sourceOf(profile, root, repo)?.spec === source.spec && running() === current) {
        throw new InputError('DSH 安装失败，请检查 Git 连接和宿主版本。')
      }
      progress('restoring', 'DSH 正在恢复原版本…')
      const restore = await install(source.spec, current)
      restored(restore.application === 'applied')
    }
    // 先让 RPC 返回，避免卸载旧实例时打断发起更新的请求。
    setImmediate(async () => {
      try {
        const release = await lookup()
        if (kind === 'link') await linked(release)
        else await git(release)
      } catch (error) {
        set('failed', error instanceof InputError ? error.message : status()?.phase === 'restoring' ?
          '回滚失败，请使用原版本备份重新安装。' : '更新失败，请检查网络、安装包和目录权限。')
      }
    })
  }
  return { method, start, status, beginRequest }
}
