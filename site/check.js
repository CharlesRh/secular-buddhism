// Compares the text of every built page with its Markdown, and checks that links within the site work.
const fs = require('fs'), path = require('path')
const root = path.join(__dirname, '..'), out = path.join(__dirname, '_site')
const problems = []
const squash = s => s.replace(/\s+/g, ' ').trim()
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

// Markdown to plain text, written separately from the site's own Markdown converter
function plain(text) {
  const code = []
  text = text.replace(/^```.*\n([\s\S]*?)^```\s*$/gm, (m, c) => `\u0001${code.push(c) - 1}\u0001`)
  const order = [], notes = {}
  text = text.replace(/^\[\^([^\]]+)\]:[ \t]*(.*(?:\n(?!\n|\[\^).+)*)/gm, (m, id, t) => { notes[id] = t; return '' })
  text = text.replace(/\[\^([^\]]+)\]/g, (m, id) => { if (!order.includes(id)) order.push(id); return order.indexOf(id) + 1 })
  for (const id in notes) if (!order.includes(id)) problems.push(`note [^${id}] is never referred to`)
  if (order.length) text += '\nNotes\n' + order.map(id => notes[id]).join('\n')
  return squash(text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\((?:[^()\s]|\([^)]*\))*\)/g, '$1')
    .replace(/^[ \t]*(>[ \t]*)+/gm, '').replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*(?:[-*+]|\d+\.)[ \t]+/gm, '')
    .replace(/\\$/gm, '').replace(/[*`]/g, '')
    .replace(/\u0001(\d+)\u0001/g, (m, i) => code[i]))
}
const visible = html => squash(decode(html
  .replace(/<a [^>]*class="footnote-backref"[\s\S]*?<\/a>/g, '')
  .replace(/<\/?(?:p|h\d|li|ul|ol|blockquote|section|pre|br|hgroup)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '')))

const files = fs.readdirSync(out, { recursive: true }).map(f => f.split(path.sep).join('/'))
const pages = files.filter(f => f.endsWith('.html'))
const html = Object.fromEntries(pages.map(f => [f, fs.readFileSync(path.join(out, f), 'utf8')]))
for (const f of pages) {
  const source = f === 'index.html' ? 'README.md' : f.replace(/\.html$/, '.md')
  let want = plain(fs.readFileSync(path.join(root, source), 'utf8').replace(/\r\n/g, '\n'))
  const h = html[f]
  let got = visible(h.match(/<hgroup>[\s\S]*?<\/hgroup>/)[0] + h.match(/<main>[\s\S]*<\/main>/)[0])
  if (source.startsWith('eightfold-path/')) {
    // The course name sits in the top bar, and the "Week N, Day N: Factor - Title" line is split in two
    const course = visible(h.match(/<nav class="bar"[^>]*>(<span [\s\S]*?<\/span>)/)[1])
    got = course + ' ' + got
    want = want.replace(/^(.*?Week \d, Day \d: .+?) - /, '$1 ')
  }
  if (want !== got) {
    let i = 0
    while (want[i] === got[i]) i++
    problems.push(`${source}: the page's text differs from the Markdown\n    Markdown: …${want.slice(Math.max(0, i - 40), i + 60)}\n    Page:     …${got.slice(Math.max(0, i - 40), i + 60)}`)
  }
  for (const [, url] of h.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^[a-z]+:/i.test(url)) continue
    const [p, hash] = decode(url).split('#')
    const to = p ? path.posix.join(path.posix.dirname(f), decodeURIComponent(p)) : f
    if (!files.includes(to)) problems.push(`${source}: broken link to ${url}`)
    else if (hash && !html[to].includes(`id="${decodeURIComponent(hash)}"`)) problems.push(`${source}: ${url} points to a section that doesn't exist`)
  }
}
// Search must hold the same text as the pages, and point to places that exist
const search = JSON.parse(fs.readFileSync(path.join(out, 'search.json'), 'utf8'))
for (const f of pages) {
  const entry = search.find(e => e.url === f)
  if (!entry) { problems.push(`${f} is missing from search`); continue }
  const main = visible(html[f].match(/<main>[\s\S]*<\/main>/)[0].replace(/<sup class="footnote-ref">.*?<\/sup>/g, ''))
  if (squash(entry.sections.map(s => s.heading + ' ' + s.text).join(' ')) !== main) problems.push(`${f}: search holds different text from the page`)
  for (const s of entry.sections) if (s.id && !html[f].includes(`id="${s.id}"`)) problems.push(`${f}: search points to a section that doesn't exist, ${s.id}`)
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1) }
console.log(`Checked ${pages.length} pages: text matches the Markdown, links work, and search covers every page`)
