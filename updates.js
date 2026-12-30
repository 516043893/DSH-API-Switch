import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { InputError } from './transfer.js'
import { createInstaller } from './installer.js'

// 版本属于已加载的模块，热重载时不能从刚被替换的磁盘文件推断运行版本。
export const current = '1.8.0'
const repo = '516043893/DSH-API-Switch'
const releases = 'https://github.com/' + repo + '/releases'
const stable = /^v?(\d+\.\d+\.\d+)$/

// 仓库只发布三段式正式版本，逐段比较，避免把 1.10 判为比 1.7 更旧。
function newer(version) {
  const local = current.split('.').map(Number)
  const remote = version.split('.').map(Number)
  const index = remote.findIndex((part, i) => part !== local[i])
  return index !== -1 && remote[index] > local[index]
}

async function latestRelease(signal) {
  // 不走任何中转站的连接配置，不向 GitHub 携带模型凭据。
  const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'DSH-API-Switch' },
    redirect: 'error', signal,
  })
  if (!response.ok) throw new InputError('检查更新失败，GitHub 返回 HTTP ' + response.status + '，请稍后重试。')
  const release = await response.json()
  const tag = release.tag_name
  const version = stable.exec(tag)?.[1]
  if (!version || release.draft || release.prerelease) throw new InputError('未找到有效的正式发布版本。')
  const file = 'dsh-api-switch-v' + version + '.zip'
  const asset = release.assets?.find(asset => asset.name === file && asset.state === 'uploaded')
  return { tag, hasZip: !!asset, digest: asset?.digest, size: asset?.size,
    notes: String(release.body ?? '').trim().slice(0, 6000), checked: Date.now() }
}

export function createUpdates(file, ctx, root = import.meta.dirname) {
  let state = { auto: true }
  try {
    const cached = JSON.parse(readFileSync(file, 'utf8'))
    state = { ...cached, auto: cached.auto !== false }
  } catch { /* 首次使用或缓存损坏时重新检查，不能影响模型加载。 */ }
  let pending
  let timer
  const controller = new AbortController()
  const installer = createInstaller(ctx, root, current, repo, controller.signal)

  function save(next) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 })
    renameSync(file + '.tmp', file)
    state = next
  }
  function snapshot() {
    const { auto, ignored, tag, hasZip, checked, notes } = state
    const latest = stable.exec(tag)?.[1]
    const available = !!latest && newer(latest)
    const job = installer.status()
    const install = job?.busy || job?.phase === 'restart' || job?.version === latest ? job : undefined
    // 只指向本仓库的正式发布页和对应 ZIP，不采用响应正文中的跳转地址。
    return { current, latest, auto, checked, notes, available, ignored,
      install, method: available ? installer.method(state) : undefined,
      notify: available && latest !== ignored && !install?.busy && install?.phase !== 'restart',
      details: latest ? releases + '/tag/' + tag : releases,
      download: available && hasZip ? releases + '/download/' + tag + '/dsh-api-switch-v' + latest + '.zip' : undefined }
  }
  function install(version) {
    const info = snapshot()
    if (!info.method || version !== info.latest) throw new InputError('请重新检查更新，或从发布页手动安装。')
    const digest = state.digest
    installer.start(version, info.method, async () => {
      const release = await latestRelease(AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]))
      if (stable.exec(release.tag)?.[1] !== version || installer.method(release) !== info.method ||
          (info.method === 'link' && digest !== release.digest)) {
        throw new InputError('正式版或安装包已变化，请重新检查更新。')
      }
      return { ...release, url: releases + '/download/' + release.tag + '/dsh-api-switch-v' + version + '.zip' }
    })
  }
  function check() {
    // 启动检查与多个设置窗口共用当前请求。手动检查不受自动检查开关限制。
    if (!pending) {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
      pending = latestRelease(signal).then(result => {
        if (controller.signal.aborted) return
        const next = { ...state, ...result }
        try { save(next) } catch { state = next }
      }).catch(error => {
        if (error instanceof InputError) throw error
        throw new InputError('暂时无法连接 GitHub，请检查网络后重试。')
      }).finally(() => { pending = undefined })
    }
    return pending
  }
  function schedule() {
    clearInterval(timer)
    if (!state.auto) return
    const background = () => check().catch(() => {}) // 后台失败保留上次结果，不向会话报错。
    background()
    timer = setInterval(background, 24 * 60 * 60 * 1000)
    timer.unref()
  }
  function configure({ auto, ignored }) {
    const next = { ...state }
    if (typeof auto === 'boolean') next.auto = auto
    if (ignored === null || ignored === snapshot().latest) next.ignored = ignored
    const changed = next.auto !== state.auto
    try { save(next) } catch { throw new InputError('无法保存更新设置，请检查 DSH 配置目录的写入权限。') }
    if (changed) schedule()
  }
  return { snapshot, check, configure, install, beginRequest: installer.beginRequest, start() {
    schedule()
    return () => { clearInterval(timer); controller.abort() }
  } }
}
