// The search box. It looks through search.json, which build.js makes from the same pages.
{
  const script = document.currentScript
  const root = script.src.replace(/search\.js.*$/, '')
  // Plain lowercase letters, one for each original letter, so "Samma" finds "Sammā" and positions still line up
  const fold = s => s.replace(/[^\x00-\x7f]/g, c => c === '’' || c === '‘' ? "'" : c === '“' || c === '”' ? '"' : c.normalize('NFD')[0]).toLowerCase()
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }

  const input = el('input', { type: 'text', placeholder: 'Search the course', autocomplete: 'off', spellcheck: false, enterKeyHint: 'search' })
  input.setAttribute('aria-label', 'Search the course')
  const close = el('button', { type: 'button', textContent: 'Close' })
  const status = el('p'), list = el('ol')
  status.setAttribute('role', 'status')
  const box = el('dialog', { className: 'search' }, el('form', {}, input, close), status, list)
  box.setAttribute('aria-label', 'Search')
  document.body.append(box)

  let pages
  const load = async () => {
    const answer = await fetch(root + 'search.json')
    if (!answer.ok) throw Error(answer.status)
    pages = (await answer.json()).map(p => ({
      ...p, folded: fold(p.title), sections: p.sections.map(s => ({ ...s, folded: fold(s.text), head: fold(s.heading) }))
    }))
  }

  // What to look for. Words match from their beginning: "mind" finds "mindfulness" but not "remind".
  // Words in quotes match exactly, side by side: "john green" does not find "John Greenhouse".
  const WORD = /[a-z0-9]+(?:['-][a-z0-9]+)*/g
  const START = '(?<![a-z0-9])', END = '(?![a-z0-9])', GAP = '[^a-z0-9]+'
  // "loving-kindness" also finds "loving kindness" and "lovingkindness"
  const pattern = w => w.replace(/-/g, '[- ]?')
  const parse = query => {
    const terms = [], loose = []
    fold(query).split('"').forEach((part, i, all) => {
      const words = part.match(WORD) || []
      if (i % 2 === 0) loose.push(...words)
      // Until the closing quote is typed, the last word may be unfinished
      else if (words.length) terms.push(START + words.map(pattern).join(GAP) + (i < all.length - 1 ? END : ''))
    })
    for (const w of new Set(loose)) terms.push(START + pattern(w))
    return { terms, phrase: loose.length > 1 ? START + loose.map(pattern).join(GAP) : '' }
  }

  const find = ({ terms, phrase }) => {
    const tests = terms.map(t => new RegExp(t, 'g'))
    const whole = terms.map(t => new RegExp(t + END, 'g'))
    const together = phrase && new RegExp(phrase + END)
    const count = (s, t) => (s.match(t) || []).length
    const found = []
    for (const p of pages) {
      const seen = new Set()
      let best, total = 0
      for (const s of p.sections) {
        let hits = 0, kinds = 0
        tests.forEach((t, i) => {
          const n = count(s.folded, t), h = count(s.head, t)
          if (n || h) { seen.add(i); kinds++ }
          // The word itself counts for more than a longer word that begins with it
          hits += Math.min(n, 5) + 4 * h + (count(s.folded, whole[i]) ? 20 : 0)
        })
        const score = kinds * 100 + (together && together.test(s.folded) ? 60 : 0) + hits
        total += hits
        if (kinds && (!best || score > best.score)) best = { ...s, score }
      }
      const inTitle = tests.filter((t, i) => count(p.folded, t) && seen.add(i)).length
      if (seen.size < terms.length) continue
      const titled = inTitle === terms.length
      const s = best || { ...p.sections[0], score: 0 }
      // The home page lists every lesson, so it would match almost anything
      found.push({ page: p, section: s, id: titled ? '' : s.id, score: s.score + Math.min(total, 40) + (titled ? 200 : 0) - (p.url === 'index.html' ? 300 : 0) })
    }
    return found.sort((a, b) => b.score - a.score)
  }

  // The part of the text around the first match, with every match marked
  const excerpt = ({ text, folded }, { terms, phrase }) => {
    const any = new RegExp(`(?:${terms.join('|')})[a-z0-9]*`, 'g')
    const near = phrase ? folded.search(new RegExp(phrase + END)) : -1
    const first = Math.max(near >= 0 ? near : folded.search(any), 0)
    let from = first < 70 ? 0 : text.indexOf(' ', first - 60) + 1
    let to = from + 170 >= text.length ? text.length : text.lastIndexOf(' ', from + 170)
    const out = el('span', { className: 'text' }, from ? '… ' : '')
    let i = from
    for (const m of folded.matchAll(any)) {
      if (m.index < from || m.index + m[0].length > to) continue
      out.append(text.slice(i, m.index), el('mark', { textContent: text.slice(m.index, i = m.index + m[0].length) }))
    }
    out.append(text.slice(i, to), to < text.length ? ' …' : '')
    return out
  }

  const show = () => {
    if (!pages) return
    list.replaceChildren()
    status.textContent = ''
    box.scrollTop = 0
    if (!/[a-z0-9]{2}/.test(fold(input.value))) return
    const wanted = parse(input.value), found = find(wanted)
    status.textContent = found.length ? `${found.length} ${found.length === 1 ? 'page' : 'pages'}` : 'Nothing found. Try fewer words or a shorter one.'
    list.append(...found.map(({ page, section, id }) => el('li', {}, el('a', { href: root + page.url + (id ? '#' + id : '') },
      el('small', { textContent: page.label }), el('strong', { textContent: page.title }), excerpt(section, wanted)))))
  }

  const open = async () => {
    box.showModal()
    input.select()
    if (pages) return
    try { await load(); show() } catch { status.textContent = 'Search could not load. Check your connection and try again.' }
  }
  document.addEventListener('click', e => { if (e.target.closest('.find')) open() })
  input.addEventListener('input', show)
  close.addEventListener('click', () => box.close())
  // A click on the dimmed page around the box closes it, and so does choosing a result
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('a')) box.close() })
  box.querySelector('form').addEventListener('submit', e => {
    // Results appear while typing, so Return only has to stay put and, on a touch screen, put the keyboard away
    e.preventDefault()
    show()
    if (matchMedia('(pointer:coarse)').matches) input.blur()
  })
  // Listens on the whole page, because focus can leave the box after a click on plain text
  document.addEventListener('keydown', e => {
    if (!box.open) return
    if (e.key === 'Escape') { e.preventDefault(); box.close(); return }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const stops = [input, ...list.querySelectorAll('a')]
    const to = stops[stops.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)]
    if (to) { e.preventDefault(); to.focus() }
  }, true)
}
