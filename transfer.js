import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto'
import { promisify } from 'node:util'

export class InputError extends Error {}
export function requireValue(ok, message) {
  if (!ok) throw new InputError(message)
}

const derive = promisify(scrypt)
const fileType = 'dsh-api-switch'
const header = { format: fileType, version: 1 }

// 版本 1 固定参数，不采用导入文件提供的计算成本。密码和明文凭据不进入导出响应。
function backupKey(password, salt) {
  return derive(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
}

async function seal(data, password) {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', await backupKey(password, salt), iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()])
  return { ...header, encrypted: true, salt: salt.toString('base64'), iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'), data: body.toString('base64') }
}

async function openBackup(file, password) {
  requireValue(password, '请填写备份密码。')
  try {
    const salt = Buffer.from(file.salt, 'base64')
    const iv = Buffer.from(file.iv, 'base64')
    const tag = Buffer.from(file.tag, 'base64')
    if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16) throw new Error()
    const cipher = createDecipheriv('aes-256-gcm', await backupKey(password, salt), iv, { authTagLength: 16 })
    cipher.setAuthTag(tag)
    return JSON.parse(Buffer.concat([cipher.update(file.data, 'base64'), cipher.final()]).toString('utf8'))
  } catch {
    throw new InputError('备份密码错误或文件已损坏。')
  }
}

export async function exportConfig(config, input, getKey) {
  const encrypted = input.mode === 'backup'
  requireValue(encrypted || input.mode === 'template', '请选择导出方式。')
  if (encrypted) requireValue(input.password?.trim(), '请设置备份密码。')
  const ids = input.ids && new Set(input.ids)
  const selected = config.rows.filter(r => (!ids || ids.has(r.id)) && (!input.group || input.group === r.group))
  const groups = config.groups.filter(g => (!input.group || g.id === input.group) &&
    (!ids || selected.some(r => r.group === g.id)))
  requireValue(groups.length, '请选择要导出的分组或密钥。')
  const rows = []
  // 只复制可移植字段。DSH 提供商始终按名称重新关联，不读取其原始密钥。
  for (const row of selected) {
    const group = groups.find(g => g.id === row.group)
    const { name, model, balance, enabled, context, output, contextMode, outputMode, effort, image, remote } = row
    const item = { group: group.name, current: group.current === row.id, name, model, enabled, balance,
      contextMode, context, outputMode, output, image, effort, remote }
    if (row.imported) item.provider = row.provider
    else {
      item.baseURL = row.baseURL
      item.api = row.api
      item.key = encrypted ? await getKey(row) : ''
    }
    if (row.proxy) {
      const { mode, url, username, ref } = row.proxy
      item.proxy = { mode, url, username }
      if (ref) item.proxy.password = encrypted ? await getKey(row, ref) : ''
    }
    rows.push(item)
  }
  const data = { ...header, groups: groups.map(g => g.name),
    activeGroup: groups.find(g => g.id === config.activeGroup)?.name, rows }
  return { count: rows.length, content: JSON.stringify(encrypted ? await seal(data, input.password) : data, null, 2) }
}

const columns = {
  name: 'name', 名称: 'name', 备注: 'name', url: 'baseURL', baseurl: 'baseURL', 基础地址: 'baseURL', 基础url: 'baseURL',
  api: 'api', 协议: 'api', api协议: 'api', key: 'key', apikey: 'key', 密钥: 'key',
  model: 'model', 模型: 'model', 模型id: 'model', group: 'group', 分组: 'group',
  provider: 'provider', 提供商: 'provider', enabled: 'enabled', 启用: 'enabled',
  context: 'context', 上下文长度: 'context', output: 'output', 最大输出token: 'output',
  image: 'image', 图片输入: 'image', effort: 'effort', 思考强度: 'effort', balance: 'balance', 余额查询: 'balance',
  proxy: 'proxyURL', 代理: 'proxyURL', proxyurl: 'proxyURL', proxyusername: 'proxyUsername', proxypassword: 'proxyPassword',
}

function csvRows(text) {
  // 逐字符保留引号里的逗号、换行和成对双引号，兼容 Excel 的 UTF-8 CSV。
  const table = []
  let row = [], field = '', quoted = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && (c === ',' || c === '\n' || c === '\r')) {
      row.push(field.trim())
      field = ''
      if (c !== ',') {
        if (row.some(Boolean)) table.push(row)
        row = []
      }
    } else field += c
  }
  requireValue(!quoted, 'CSV 有未闭合的双引号。')
  const names = (table.shift() ?? []).map(s => columns[s.toLowerCase().replace(/[\s_-]/g, '')])
  requireValue(names.includes('model') && (names.includes('key') || names.includes('provider')), 'CSV 需要模型、API Key 或提供商列，请参考示例。')
  return table.map(values => {
    if (values.length > names.length) return null
    const input = Object.fromEntries(names.flatMap((name, i) => name && values[i] ? [[name, values[i]]] : []))
    if (input.proxyURL) input.proxy = input.proxyURL === 'direct' ? { mode: 'direct' } :
      { mode: 'custom', url: input.proxyURL, username: input.proxyUsername, password: input.proxyPassword }
    return input
  })
}

export function importFlag(value, fallback) {
  if (value == null || value === '') return fallback
  if (/^(true|1|是|启用|支持)$/i.test(value)) return true
  if (/^(false|0|否|停用|不支持)$/i.test(value)) return false
  throw new InputError('请用 true 或 false 填写开关。')
}

export async function readConfig({ format, content, password, defaults = {} }) {
  const text = content?.trim()
  requireValue(text, '请先选择文件或填写要导入的内容。')
  if (format === 'keys') {
    const keys = text.split(/\r?\n/).map(key => key.trim()).filter(Boolean)
    const name = defaults.name?.trim() || URL.parse(defaults.baseURL)?.host || 'API'
    return { rows: keys.map((key, i) => ({ ...defaults, provider: undefined, group: undefined, key,
      name: name + ' ' + (i + 1) })) }
  }
  if (format === 'csv') return { rows: csvRows(text) }
  requireValue(format === 'json', '请选择 JSON、CSV 或批量粘贴。')
  let data
  try { data = JSON.parse(text) } catch { throw new InputError('JSON 格式有误，请检查文件。') }
  if (Array.isArray(data)) return { rows: data }
  requireValue(data && (!data.format || (data.format === fileType && data.version === 1)), '不支持该备份格式或版本。')
  if (data.encrypted) data = await openBackup(data, password)
  requireValue(Array.isArray(data.rows), 'JSON 中未找到 API 条目。')
  return data
}
