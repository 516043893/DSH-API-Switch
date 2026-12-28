import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const contents = '/Applications/DeepSeek Harness.app/Contents'
const archive = join(contents, 'Resources/app.asar')
const args = ['--test', ...process.argv.slice(2)]
let runtime = process.execPath

// DSH 0.4 把宿主包放进 ASAR。用应用自带的 Node 读取，旧版和自定义目录沿用普通 Node。
if (!process.env.DSH_PACKAGES && existsSync(archive)) {
  runtime = join(contents, 'MacOS/DeepSeek Harness')
  process.env.ELECTRON_RUN_AS_NODE = '1'
  process.env.DSH_PACKAGES = join(archive, 'dsh/node_modules/@deepseek-ai')
  args.unshift('--expose-internals')
}

const result = spawnSync(runtime, args, { stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
