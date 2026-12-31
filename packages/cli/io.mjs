import { extname } from 'node:path'
import { normalize } from './dns.mjs'

// Parse whole records so a quoted newline or comma in a non-domain column
// cannot shift a different field into the list of names sent to Google.
function csvRows(text) {
  const rows = []
  let row = [], cell = '', quoted = false, closed = false
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? '\n'
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (text[i + 1] === '"') { cell += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (ch === ',' || ch === '\n' || ch === '\r') {
      row.push(cell)
      cell = ''
      closed = false
      if (ch !== ',') {
        if (row.length > 1 || row[0].trim()) rows.push(row)
        row = []
        if (ch === '\r' && text[i + 1] === '\n') i++
      }
    } else if (closed || (ch === '"' && cell)) throw new Error('Malformed CSV quotes.')
    else if (ch === '"') quoted = true
    else cell += ch
  }
  if (quoted) throw new Error('Unterminated CSV field.')
  return rows
}

export function domains(text, extension) {
  text = text.replace(/^\uFEFF/, '')
  const rows = extension === '.csv' ? csvRows(text) : text.split(/\r\n?|\n/).map(line => [line])
  let index = 0, start = 0
  if (extension === '.csv' && rows.length) {
    const header = rows[0].map(cell => cell.trim().toLowerCase())
    if (header.includes('domain')) {
      index = header.indexOf('domain')
      if (header.lastIndexOf('domain') !== index) throw new Error('Duplicate domain column.')
      start = 1
    } else if (header.length > 1) throw new Error('Multi-column CSV requires a domain header.')
  }
  const unique = new Set()
  for (let i = start; i < rows.length; i++) {
    if (rows[i].length !== rows[0].length) throw new Error(`Wrong column count at row ${i + 1}.`)
    if (extension === '.txt' && !rows[i][0].trim()) continue
    try { unique.add(normalize(rows[i][index])) } catch { throw new Error(`Invalid hostname at row ${i + 1}.`) }
    if (unique.size > 250) throw new Error('Limit: 250 unique domains.')
  }
  if (!unique.size) throw new Error('No domains found.')
  return [...unique]
}

const columns = ['domain','status','mx','ns','cname','spf','dmarc','mail','dns','cdn','errors']
function csvCell(value) {
  let text = Array.isArray(value) ? value.join(' | ') : value
  if (/^\s*[=+@-]|^[\r\n\t]/.test(text)) text = "'" + text
  return `"${text.replaceAll('"', '""')}"`
}

export function formatCsv(rows) {
  const lines = rows.map(row => columns.map(key => csvCell(row[key])).join(','))
  return [columns.join(','), ...lines, ''].join('\r\n')
}

const usage = 'Usage: bulktechstack-cli <list.txt|list.csv> [--format csv|json]'
export async function run(args, read, lookup) {
  if (args.length === 1 && args[0] === '--help') return { code: 0, output: usage + '\nQueries Google Public DNS for each hostname. CSV is the default.\n' }
  let file, format
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--format' && !format) {
      format = args[++i]
      if (!['csv', 'json'].includes(format)) throw new Error(usage)
    } else if (!file && !args[i].startsWith('-')) file = args[i]
    else throw new Error(usage)
  }
  const extension = extname(file ?? '').toLowerCase()
  if (!['.txt', '.csv'].includes(extension)) throw new Error(usage)
  const names = domains(await read(file), extension)
  const rows = []
  for (const name of names) rows.push(await lookup(name))
  const output = format === 'json' ? JSON.stringify(rows, null, 2) + '\n' : formatCsv(rows)
  return { code: rows.some(row => row.errors.length) ? 2 : 0, output }
}
