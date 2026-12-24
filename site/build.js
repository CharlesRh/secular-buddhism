// Builds the website into site/_site from the Markdown in this repository.
// The Markdown is the source of truth: to change the words on the site, edit the Markdown.
const fs = require('fs'), path = require('path')
const MarkdownIt = require('markdown-it'), footnotes = require('markdown-it-footnote')

const root = path.join(__dirname, '..'), out = path.join(__dirname, '_site')
const read = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n')
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const COURSE = 'The Eightfold Path: A Practical Guide'

// ---- Contents, taken from the README ----
const weeks = [], extras = []
for (const line of read('README.md').split('\n')) {
  let m
  if (m = line.match(/^(\d)\. \*\*(.+?)\*\*/)) weeks.push({ n: +m[1], name: m[2], days: [] })
  else if (m = line.match(/^- \[(.+?)\]\((eightfold-path\/(\d)-[^)]+\.md)\)/)) weeks[m[3] - 1].days.push({ title: m[1], file: m[2] })
  else if (m = line.match(/^- \[(.+?)\]\(([^)/:]+)\)/)) extras.push({ title: m[1], file: m[2] })
}
const lessons = weeks.flatMap(w => w.days.map((d, i) => ({ ...d, week: w, day: i + 1 })))
const onDisk = fs.readdirSync(path.join(root, 'eightfold-path'), { recursive: true })
  .filter(f => f.endsWith('.md')).map(f => 'eightfold-path/' + f.split(path.sep).join('/'))
for (const f of onDisk) if (!lessons.some(l => l.file === f)) throw Error(`${f} has no link in README.md, so readers could not find it`)

const pages = ['README.md', ...extras.map(e => e.file).filter(f => f.endsWith('.md')), ...lessons.map(l => l.file)]
const target = f => f === 'README.md' ? 'index.html' : f.replace(/\.md$/, '.html')
const link = (from, to) => path.posix.relative(path.posix.dirname(from), target(to)) || path.posix.basename(target(to))

// ---- Markdown ----
const md = new MarkdownIt({ html: false, linkify: true }).use(footnotes)
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false })
const R = md.renderer.rules
const ref = (t, sub) => `fnref${t.meta.id + 1}${sub ? '-' + sub : ''}`
R.footnote_ref = (t, i) => `<sup class="footnote-ref"><a href="#fn${t[i].meta.id + 1}" id="${ref(t[i], t[i].meta.subId)}">${t[i].meta.id + 1}</a></sup>`
R.footnote_block_open = () => '<section class="footnotes"><h2>Notes</h2><ol>\n'
R.footnote_open = (t, i) => `<li id="fn${t[i].meta.id + 1}">`
R.footnote_anchor = (t, i) => ` <a href="#${ref(t[i], t[i].meta.subId)}" class="footnote-backref" aria-label="Back to the text">↩\uFE0E</a>`
R.heading_open = (t, i, o, env) => {
  let id = t[i + 1].content.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')
  const n = env.ids[id] = (env.ids[id] ?? -1) + 1
  if (n) id += '-' + n
  return `<${tag(t[i], env)} id="${id}">`
}
R.heading_close = (t, i, o, env) => `</${tag(t[i], env)}>\n`
// Lessons jump from ## to ###; move their sections up a level so the outline has no gap
const tag = (t, env) => 'h' + (env.lesson ? Math.max(2, t.tag[1] - 1) : t.tag[1])
const link_open = (t, i, o, env, self) => {
  const href = t[i].attrGet('href')
  const m = !/^[a-z]+:|^#/i.test(href) && href.match(/^([^#]+\.md)(#.*)?$/)
  if (m) {
    const file = path.posix.join(path.posix.dirname(env.file), m[1])
    t[i].attrSet('href', link(env.file, file) + (m[2] || ''))
  }
  // Other websites and PDFs open in a new tab; pages of the course open in the same one
  if (/^https?:|\.pdf$/i.test(href)) { t[i].attrSet('target', '_blank'); t[i].attrSet('rel', 'noopener') }
  return self.renderToken(t, i, o)
}
R.link_open = link_open

// ---- Page parts ----
const at = (r, a) => `${(200 + r * Math.sin(a)).toFixed(1)} ${(200 - r * Math.cos(a)).toFixed(1)}`
const wheel = filled => {
  const q = Math.PI / 4
  const slices = Array.from({ length: filled }, (_, i) =>
    `<path class="on" stroke="none" d="M${at(38, i * q)}L${at(186, i * q)}A186 186 0 0 1 ${at(186, (i + 1) * q)}L${at(38, (i + 1) * q)}A38 38 0 0 0 ${at(38, i * q)}Z"/>`).join('')
  const spokes = Array.from({ length: 8 }, (_, i) => `M${at(38, i * q)}L${at(186, i * q)}`).join('')
  // The same outline goes over every slice, so shaded and empty ones are the same size
  return `<svg class="wheel" viewBox="0 0 400 400" aria-hidden="true">${slices}<g fill="none"><circle cx="200" cy="200" r="186"/><circle cx="200" cy="200" r="38"/><path d="${spokes}"/></g></svg>`
}
const groups = { 1: 'Wisdom', 3: 'Ethics', 6: 'Mental Training' }
const tree = from => {
  const a = (file, title) => `<a href="${link(from, file)}"${file === from ? ' aria-current="page"' : ''}>${esc(title)}</a>`
  return '<div class="tree">' + a('README.md', 'Home') + weeks.map(w => {
    const here = w.days.some(d => d.file === from)
    return (groups[w.n] ? `<p>${groups[w.n]}</p>` : '') +
      `<details${here ? ' class="now" open' : ''}><summary>${w.n}. ${esc(w.name)}</summary><ol>${w.days.map(d => `<li>${a(d.file, d.title)}</li>`).join('')}</ol></details>`
  }).join('') + '<p>Resources</p>' + extras.filter(e => e.file.endsWith('.md')).map(e => a(e.file, e.title)).join('') + '</div>'
}
const footer = file => {
  const i = lessons.findIndex(l => l.file === file), next = lessons[i + 1], prev = lessons[i - 1], here = lessons[i]
  const name = l => `Week ${l.week.n}, Day ${l.day}`
  if (!here && file !== 'README.md') return ''
  return '<footer class="end"><div><div>' +
    (next ? `<p>${here ? 'Next' : 'Start here'}: ${name(next)}</p><a href="${link(file, next.file)}"><strong>${esc(next.title)}</strong></a>` : `<a href="${link(file, 'README.md')}"><strong>Back to the beginning</strong></a>`) +
    (prev ? `<br><a class="prev" href="${link(file, prev.file)}">Previous: ${esc(prev.title)}</a>` : '') + '</div>' +
    (here ? `<ol>${here.week.days.map((d, k) => `<li${d.file === file ? ' aria-current="page"' : ''}><span>Day ${k + 1}</span><a href="${link(file, d.file)}">${esc(d.title)}</a></li>`).join('')}</ol>` : '') +
    '</div></footer>'
}
const boxes = { 'Practical Reflection': 'reflect', "Today's Practice": 'practice', "This Week's Practice": 'practice', 'Weekly Integration Practice': 'practice' }
const box = html => html.split(/(?=<h2|<section class="footnotes")/).map(part => {
  const h = part.match(/^<h2 id="[^"]*">(.*?)<\/h2>/)
  return h && boxes[h[1]] ? `<section class="${boxes[h[1]]}">\n${part}</section>\n` : part
}).join('')

// ---- Search: the text of each page, split at its headings ----
const index = []
const words = html => html
  .replace(/<sup class="footnote-ref">.*?<\/sup>|<a [^>]*class="footnote-backref".*?<\/a>/g, '')
  .replace(/<\/?(?:p|h\d|li|ul|ol|blockquote|section|pre|br)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const sections = html => html.split(/(?=<h\d id="|<section class="footnotes")/).map(part => {
  const h = part.match(/^(?:<section class="footnotes">)?<h\d(?: id="([^"]*)")?>(.*?)<\/h\d>/)
  return { id: h ? h[1] || 'fn1' : '', heading: h ? words(h[2]) : '', text: words(h ? part.slice(h[0].length) : part) }
}).filter(s => s.heading || s.text)

function page(file) {
  const lesson = lessons.find(l => l.file === file)
  let text = read(file), eyebrow = '', title
  if (lesson) {
    const m = text.match(/^\s*# (.+?)\s*\n+\s*## (Week (\d), Day (\d): .+?) - (.+?)\s*\n/)
    if (!m) throw Error(`${file} must open with "# ${COURSE}" and "## Week N, Day N: Right Factor - Title"`)
    if (m[1] !== COURSE) throw Error(`${file}: the first line should be "# ${COURSE}"`)
    if (+m[3] !== lesson.week.n || +m[4] !== lesson.day) throw Error(`${file} says ${m[2]}, but README.md lists it as Week ${lesson.week.n}, Day ${lesson.day}`)
    ;[, , eyebrow, , , title] = m
    text = text.slice(m[0].length)
  } else {
    const m = text.match(/^\s*# (.+?)\s*\n/)
    if (!m) throw Error(`${file} must open with a "# Title" line`)
    title = m[1]
    text = text.slice(m[0].length)
  }
  let body = md.render(text, { file, lesson, ids: {} })
  index.push({ url: target(file), label: words(md.renderInline(eyebrow)), title: words(md.renderInline(title)), sections: sections(body) })
  if (lesson) body = box(body)
  const up = '../'.repeat(file.split('/').length - 1)
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}${file === 'README.md' ? '' : ' | The Eightfold Path'}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" type="image/svg+xml" href="${up}icon.svg">
<link rel="stylesheet" href="${up}style.css"></head><body>
<header class="top">
<nav class="bar" aria-label="Course"><span class="course">${COURSE}</span><button class="find" type="button" aria-label="Search"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6"/><path d="m13 13 5 5"/></svg><span>Search</span></button><details><summary>Lessons</summary><div class="menu">${tree(file)}</div></details></nav>
<div class="hero">${wheel(lesson ? lesson.week.n : 0)}<hgroup>${eyebrow ? `<p>${md.renderInline(eyebrow)}</p>` : ''}<h1>${md.renderInline(title)}</h1></hgroup></div>
</header>
<div class="page"><nav class="side" aria-label="Lessons">${tree(file)}</nav>
<main>
${body}</main></div>
${footer(file)}
<script src="${up}search.js"></script>
</body></html>
`
}

// ---- Write everything ----
const write = (f, data) => { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data) }
fs.rmSync(out, { recursive: true, force: true })
for (const f of pages) write(target(f), page(f))
write('style.css', fs.readFileSync(path.join(__dirname, 'style.css')))
write('search.js', fs.readFileSync(path.join(__dirname, 'search.js')))
write('search.json', JSON.stringify(index))
write('icon.svg', wheel(8).replace('<svg class="wheel"', '<svg xmlns="http://www.w3.org/2000/svg" fill="#fff" stroke="#456b8c" stroke-width="24"').replace('<path', '<circle cx="200" cy="200" r="200" fill="#456b8c" stroke="none"/><path'))
fs.cpSync(path.join(root, 'eightfold-path/images'), path.join(out, 'eightfold-path/images'), { recursive: true, filter: f => !f.endsWith('.DS_Store') })
for (const f of fs.readdirSync(root)) if (f.endsWith('.pdf')) fs.copyFileSync(path.join(root, f), path.join(out, f))
const lora = path.dirname(require.resolve('@fontsource/lora/package.json'))
fs.mkdirSync(path.join(out, 'fonts'))
for (const set of ['latin', 'latin-ext']) for (const w of ['400-normal', '400-italic', '700-normal', '700-italic']) fs.copyFileSync(path.join(lora, `files/lora-${set}-${w}.woff2`), path.join(out, `fonts/lora-${set}-${w}.woff2`))
fs.copyFileSync(path.join(lora, 'LICENSE'), path.join(out, 'fonts/LICENSE.txt'))
console.log(`Built ${pages.length} pages`)
