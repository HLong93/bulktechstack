import { inspect, normalize } from './dns.mjs'

const messages = {
  ok: 'Exact host only. Provider matches are DNS clues, not proof of use.',
  nxdomain: 'Hostname not found. Check the address before retrying.',
  partial: 'Partial results. Some questions failed; try again.',
  error: 'DNS lookup failed. Check your connection and retry.',
}
const fields = [['MX', 'mx', 'mail'], ['SPF', 'spf'], ['DMARC', 'dmarc'], ['NS', 'ns', 'dns'], ['CDN', 'cname', 'cdn']]

function render(doc, list, row) {
  for (const [label, key, provider] of fields) {
    const term = doc.createElement('dt')
    term.textContent = label
    const value = doc.createElement('dd')
    const error = row.errors.find(code => code.startsWith(key + ':'))
    if (error) {
      value.className = 'error'
      value.textContent = 'Unavailable · ' + error.split(':')[1]
    } else if (!row[key].length) {
      value.className = 'empty'
      value.textContent = key === 'cname' ? 'No CNAME evidence' : 'Not found'
    } else {
      if (provider && row[provider].length) {
        const vendor = doc.createElement('strong')
        vendor.textContent = row[provider].join(', ')
        value.append(vendor)
      }
      value.append(row[key].join('\n'))
    }
    list.append(term, value)
  }
}

export async function mount(doc, tabs, lookup = inspect) {
  const button = doc.querySelector('button')
  const status = doc.querySelector('[role=status]')
  const list = doc.querySelector('dl')
  let domain
  try {
    const [tab] = await tabs.query({ active: true, currentWindow: true })
    const url = new URL(tab.url)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported tab')
    domain = normalize(url.hostname)
  } catch {
    status.textContent = 'Open a public HTTP or HTTPS website to check its DNS.'
    return
  }
  doc.querySelector('h1').textContent = domain
  status.textContent = 'Exact host only. No lookup yet.'
  button.disabled = false
  button.addEventListener('click', async () => {
    button.disabled = true
    list.replaceChildren()
    status.dataset.state = 'pending'
    status.textContent = 'Checking MX, SPF, DMARC, NS and CNAME…'
    try {
      const row = await lookup(domain)
      status.dataset.state = row.status
      status.textContent = messages[row.status]
      if (row.status !== 'nxdomain') render(doc, list, row)
    } catch {
      status.dataset.state = 'error'
      status.textContent = messages.error
    } finally {
      button.textContent = 'Check again'
      button.disabled = false
    }
  })
}
