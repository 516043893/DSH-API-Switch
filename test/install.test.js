import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { createUpdates } from '../updates.js'
import { createRotation } from '../rotation.js'

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
const packages = process.env.DSH_PACKAGES || '/Applications/DeepSeek Harness.app/Contents/Resources/app/dsh/node_modules/@deepseek-ai'
const installAnchor = join(packages, 'dsh/package.json')
const host = { skip: !existsSync(installAnchor) && '请设置 DSH_PACKAGES 指向 @deepseek-ai 目录' }
const version = '1.10.0'
const repo = '516043893/DSH-API-Switch'
const zipUrl = 'https://github.com/' + repo + '/releases/download/v' + version + '/dsh-api-switch-v' + version + '.zip'

function setup(t, { files = {}, spec, manager, noHmr, reload } = {}) {
  const home = mkdtempSync(join(realpathSync(tmpdir()), 'switch-update-'))
  const root = join(home, 'plugin'), dir = join(home, 'profile')
  mkdirSync(root)
  mkdirSync(join(dir, 'node_modules/@local'), { recursive: true })
  symlinkSync(root, join(dir, 'node_modules', manifest.name), 'junction')
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { [manifest.name]: spec || 'link:../plugin' } }))
  writeFileSync(join(root, 'package.json'), JSON.stringify(manifest))
  writeFileSync(join(root, 'index.js'), 'original')
  const read = () => readFileSync(join(root, 'index.js'), 'utf8')
  const services = {
    profileContext: { home, dir, installAnchor }, apiSwitch: { version: manifest.version }, pluginManager: manager,
    hmr: !noHmr && {
      async runExclusive(fn) {
        assert.ok(!this.locked)
        this.locked = true
        try { return await fn() } finally { this.locked = false }
      },
      async reconcileProfile(ids) {
        assert.ok(this.locked)
        assert.deepEqual(ids, ['dsh-api-switch'])
        return reload?.(services, read()) ?? {}
      },
    },
  }
  const file = join(home, 'updates.json')
  writeFileSync(file, '{"auto":false}')
  const fresh = () => createUpdates(file, { get: name => services[name] }, root)
  const updates = fresh()
  const { zipSync } = createRequire(installAnchor)('fflate')
  const data = Object.fromEntries(['index.js', 'client.js', 'balance.js', 'models.js', 'rotation.js', 'proxy.js',
    'updates.js', 'installer.js', 'transfer.js', 'cordis.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json']
    .map(name => [name, Buffer.from('/* test */')]))
  const zip = Buffer.from(zipSync({ 'dsh-api-switch': { ...data,
    'index.js': Buffer.from('/* upgraded */'),
    'client.js': Buffer.from("const clientVersion = '" + version + "'"),
    'package.json': Buffer.from(JSON.stringify({ ...manifest, version })), ...files } }))
  const asset = { name: 'dsh-api-switch-v' + version + '.zip', state: 'uploaded', size: zip.length,
    digest: 'sha256:' + createHash('sha256').update(zip).digest('hex'), browser_download_url: 'https://other.test' }
  const release = { tag_name: 'v' + version, assets: [asset] }
  const requests = []
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(url)
    if (url === 'https://api.github.com/repos/' + repo + '/releases/latest') return Response.json(release)
    if (url === 'https://api.github.com/repos/' + repo + '/commits/v' + version) return Response.json({ sha: 'a'.repeat(40) })
    if (url === zipUrl) return new Response(zip)
    throw new Error('unexpected URL')
  })
  async function wait(phase) {
    for (let i = 0; i < 200; i++) {
      const job = updates.snapshot().install
      if (phase ? job?.phase === phase : job && !job.busy) return job
      await delay(5)
    }
    assert.fail(JSON.stringify(updates.snapshot()))
  }
  return { root, home, fresh, updates, read, wait, asset, release, services, requests, zip }
}

test('一键更新 · 绑定用户看到的版本，重新核对 GitHub 资产，热重载后检查运行版本', host, async t => {
  const { updates, root, fresh, read, requests, wait } = setup(t, { reload(s, content) {
    assert.equal(content, '/* upgraded */')
    s.apiSwitch = { version }
  } })
  await updates.check()
  assert.equal(updates.snapshot().method, 'link')
  assert.throws(() => updates.install('9.9.9'))
  updates.install(version)
  assert.throws(() => updates.install(version))
  assert.equal((await wait()).phase, 'done')
  assert.equal(fresh().snapshot().install.phase, 'done')
  assert.equal(requests.length, 3)
  assert.equal(requests.at(-1), zipUrl)
  assert.equal(read(), '/* upgraded */')
  assert.equal(JSON.parse(readFileSync(join(root, 'package.json'))).version, version)
})

test('一键更新 · 等待整轮流式请求结束，取消生成后也能继续更新', host, async t => {
  const { updates, wait, read } = setup(t, { noHmr: true })
  const adapter = createRotation({}, { rows: [], beginRequest: updates.beginRequest })
  const stream = adapter.stream({ messages: [] })
  await stream.next()
  await updates.check()
  updates.install(version)
  await wait('waiting')
  assert.equal(read(), 'original')
  await stream.return()
  assert.equal((await wait()).phase, 'restart')
  assert.equal(read(), '/* upgraded */')
  assert.throws(() => updates.install(version))
})

test('一键更新 · 激活失败或运行的仍是旧代码时回滚并再次调用官方 HMR', host, async t => {
  for (const mode of ['throw', 'stale']) {
    const loaded = []
    const { updates, wait, read } = setup(t, { reload(s, content) {
      loaded.push(content)
      if (content === 'original') s.apiSwitch = { version: manifest.version }
      else if (mode === 'throw') { s.apiSwitch = undefined; throw new Error('private error') }
    } })
    await updates.check()
    updates.install(version)
    const result = await wait()
    assert.equal(result.phase, 'rollback')
    assert.doesNotMatch(JSON.stringify(result), /private error/)
    assert.equal(read(), 'original')
    assert.deepEqual(loaded, ['/* upgraded */', 'original'])
  }
})

test('一键更新 · 宿主明确要求重启时保留已安装的新文件，不报热重载成功', host, async t => {
  const { updates, wait, read } = setup(t, { reload: () => ({ restartReason: 'module-comparison' }) })
  await updates.check()
  updates.install(version)
  assert.equal((await wait()).phase, 'restart')
  assert.equal(read(), '/* upgraded */')
})

test('一键更新 · 摘要、包名、版本、路径或前端语法异常均不替换旧目录', host, async t => {
  for (const files of [null, { 'package.json': Buffer.from('{}') },
    { 'package.json': Buffer.from(JSON.stringify(manifest)) }, { '../bad.js': Buffer.from('x') },
    { 'client.js': Buffer.from('function (') }]) {
    const { updates, wait, read, home, zip } = setup(t, { files })
    await updates.check()
    if (!files) zip[0] ^= 1
    updates.install(version)
    const result = await wait()
    assert.equal(result.phase, 'failed')
    if (!files) assert.match(result.message, /SHA-256/)
    assert.equal(read(), 'original')
    assert.ok(!existsSync(join(home, 'bad.js')))
  }
})

test('一键更新 · 发布版本变化时不擅自升级，开发目录保留手动下载', host, async t => {
  const { updates, wait, release, requests, root, read, fresh } = setup(t)
  await updates.check()
  release.tag_name = 'v9.0.1'
  updates.install(version)
  assert.equal((await wait()).phase, 'failed')
  assert.equal(requests.length, 2)
  mkdirSync(join(root, '.git'))
  assert.ok(!fresh().snapshot().method)
  assert.throws(() => fresh().install(version))
  assert.equal(fresh().snapshot().download, zipUrl)
  assert.equal(read(), 'original')
})

test('一键更新 · Git 安装交给 DSH 插件管理器，激活失败后重新安装先前来源', host, async t => {
  const spec = 'https://github.com/' + repo + '.git#v' + manifest.version
  const calls = []
  const manager = { async installBundle(source, options) {
    calls.push([source, options.expected])
    if (calls.length === 1) return { application: 'failed', stage: 'enable', changed: true }
    return { application: 'applied' }
  } }
  const { updates, wait, read } = setup(t, { spec, manager })
  await updates.check()
  assert.equal(updates.snapshot().method, 'git')
  updates.install(version)
  assert.equal((await wait()).phase, 'rollback')
  assert.deepEqual(calls, [
    ['https://github.com/' + repo + '.git#' + 'a'.repeat(40), { name: manifest.name, version }],
    [spec, { name: manifest.name, version: manifest.version }],
  ])
  assert.equal(read(), 'original')
})

test('安装包 · 设置页、宿主和包清单的版本保持一致', () => {
  const code = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.equal(code.match(/const clientVersion = '([\d.]+)'/)?.[1], manifest.version)
})

test('一键更新 · 先用 DSH 检查新版对宿主的要求，旧宿主不能装入不兼容的版本', host, async t => {
  const incompatible = { ...manifest, version, engines: { dsh: '>=999.0.0' } }
  const { updates, wait, read } = setup(t, { noHmr: true,
    files: { 'package.json': Buffer.from(JSON.stringify(incompatible)) } })
  await updates.check()
  updates.install(version)
  const result = await wait()
  assert.equal(result.phase, 'failed')
  assert.match(result.message, /不兼容/)
  assert.equal(read(), 'original')
})

test('一键更新 · 已展示的 ZIP 被替换时要求重新确认', host, async t => {
  const { updates, wait, requests, asset, read } = setup(t)
  await updates.check()
  asset.digest = 'sha256:' + '1'.repeat(64)
  updates.install(version)
  assert.equal((await wait()).phase, 'failed')
  assert.equal(requests.length, 2)
  assert.equal(read(), 'original')
})

test('一键更新 · Git 已固定提交时仍由 DSH 安装，目标启用后不重复安装', host, async t => {
  const spec = 'git+https://github.com/' + repo + '.git#' + 'e'.repeat(40)
  let count = 0
  const manager = { async installBundle() {
    count++
    services.apiSwitch = { version }
    return { application: 'applied', changed: true }
  } }
  const { updates, wait, services } = setup(t, { spec, manager })
  await updates.check()
  updates.install(version)
  assert.equal((await wait()).phase, 'done')
  assert.equal(count, 1)
})

test('一键更新 · 关闭插件后，尚在等待空闲的更新不得再覆盖文件', host, async t => {
  const { updates, wait, read } = setup(t)
  const stop = updates.start()
  const finish = updates.beginRequest()
  await updates.check()
  updates.install(version)
  await wait('waiting')
  stop()
  finish()
  assert.equal((await wait()).phase, 'failed')
  assert.equal(read(), 'original')
})
