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

  // ---- Did you mean ----
  // Every word and every pair of neighboring words in the course, collected the first time they are needed
  const ALONE = /[a-z0-9]+(?:'[a-z0-9]+)*/g
  let known
  const learn = () => {
    known = { words: new Map(), pairs: new Set(), text: ' ' }
    for (const p of pages) for (const s of [{ text: p.title, folded: p.folded }, ...p.sections]) {
      let last
      const folded = s.folded.replace(/\S*(?:https?:|www\.)\S*/g, m => ' '.repeat(m.length))
      for (const { 0: w, index } of folded.replace(/'s(?![a-z0-9])/g, '  ').matchAll(ALONE)) {
        const entry = known.words.get(w) || known.words.set(w, { n: 0, as: {} }).get(w), as = s.text.slice(index, index + w.length)
        entry.n++
        entry.as[as] = (entry.as[as] || 0) + 1
        if (last) known.pairs.add(last + ' ' + w)
        known.text += (last = w) + ' '
      }
      known.text += '| '
    }
  }
  // How many letters must be added, dropped, changed or swapped to turn a into b
  const distance = (a, b) => {
    const d = [Array.from({ length: b.length + 1 }, (_, j) => j)]
    for (let i = 1; i <= a.length; i++) {
      d[i] = [i]
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]))
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
    return d[a.length][b.length]
  }
  const suggest = (query, found) => {
    if (!known) learn()
    const typed = fold(query).replace(/'s(?![a-z0-9])/g, '').match(ALONE)
    if (!typed) return
    if (typed.length > 6 || typed.every(w => known.words.has(w)) || known.text.includes(' ' + typed.join(' '))) return
    const near = typed.map(w => {
      const most = w.length < 4 ? 1 : w.length < 9 ? 2 : 3
      const list = known.words.has(w) ? [{ w, far: 0 }] : []
      for (const [k] of known.words) {
        if (k === w || Math.abs(k.length - w.length) > most) continue
        const far = distance(w, k)
        if (far <= most) list.push({ w: k, far })
      }
      return list.sort((a, b) => a.far - b.far || known.words.get(b.w).n - known.words.get(a.w).n)
    })
    // First choice: words that stand next to each other in the course, such as a name
    let chains = near[0].map(c => ({ words: [c.w], far: c.far }))
    for (const next of near.slice(1)) chains = chains.flatMap(c => next.filter(n => known.pairs.has(c.words.at(-1) + ' ' + n.w)).map(n => ({ words: [...c.words, n.w], far: c.far + n.far })))
    if (typed.length > 1) {
      const best = chains.filter(c => known.text.includes(` ${c.words.join(' ')} `)).sort((a, b) => a.far - b.far)[0]
      if (best) {
        const together = new RegExp(START + best.words.join(GAP) + END)
        for (const p of pages) for (const s of p.sections) {
          const m = s.folded.match(together)
          if (m) return query.match(/["“”]/) ? `"${s.text.substr(m.index, m[0].length)}"` : s.text.substr(m.index, m[0].length)
        }
      }
    }
    if (found) return
    // Otherwise the closest word for each one that isn't in the course
    const words = typed.map((w, i) => known.words.has(w) ? w : near[i].find(c => c.far <= w.length / 3)?.w)
    if (words.every(Boolean) && find(parse(words.join(' '))).length) return words.map(w => Object.entries(known.words.get(w).as).sort((a, b) => b[1] - a[1])[0][0]).join(' ')
  }

  // ---- The words you searched for, marked on the page you open ----
  let clear = () => {}
  const mark = query => {
    clear()
    const main = document.querySelector('main'), nodes = []
    let text = ''
    const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const node = walk.currentNode
      if (node.parentElement.closest('.footnote-ref,.footnote-backref')) continue
      nodes.push({ node, from: text.length })
      text += node.data
    }
    const { terms } = parse(query), marks = []
    if (!terms.length) return
    const hits = [...fold(text).matchAll(new RegExp(`(?:${terms.join('|')})[a-z0-9]*`, 'g'))].map(m => [m.index, m.index + m[0].length])
    // From the end back, so earlier positions stay right. One match can run across bold or italic text.
    for (const { node, from } of nodes.reverse()) for (const [a, b] of hits.filter(([a, b]) => b > from && a < from + node.length).reverse()) {
      const range = document.createRange()
      range.setStart(node, Math.max(a - from, 0))
      range.setEnd(node, Math.min(b - from, node.length))
      const m = el('mark', { className: 'hit' })
      range.surroundContents(m)
      marks.unshift(m)
    }
    if (!marks.length) return
    // Stay at the top of the section if a marked word is in view there; otherwise go to the first one
    const start = document.getElementById(decodeURIComponent(location.hash.slice(1)))
    const first = start && marks.find(m => start.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING) || marks[0]
    const go = () => {
      const { top, bottom } = first.getBoundingClientRect()
      if (top < 0 || bottom > innerHeight * .85) first.scrollIntoView({ block: 'center' })
    }
    if (document.readyState === 'complete') go()
    else addEventListener('load', () => document.fonts.ready.then(go), { once: true })
    const remove = () => {
      clear()
      for (const m of marks) { const p = m.parentNode; if (p) { m.replaceWith(...m.childNodes); p.normalize() } }
    }
    const fade = setTimeout(() => { for (const m of marks) m.classList.add('fade') }, 5000)
    const end = setTimeout(remove, 6200)
    const key = e => { if (e.key === 'Escape') remove() }
    clear = () => {
      clear = () => {}
      clearTimeout(fade); clearTimeout(end)
      document.removeEventListener('click', remove); document.removeEventListener('keydown', key)
    }
    // Not until the click that brought the reader here is over
    setTimeout(() => { document.addEventListener('click', remove); document.addEventListener('keydown', key) })
  }
  // The search is handed to the next page and used once, so reloading shows the page clean
  const arrive = () => {
    try {
      const query = sessionStorage.getItem('search')
      sessionStorage.removeItem('search')
      if (query) mark(query)
    } catch {}
  }
  arrive()

  const show = () => {
    if (!pages) return
    list.replaceChildren()
    status.textContent = ''
    box.scrollTop = 0
    if (!/[a-z0-9]{2}/.test(fold(input.value))) return
    const wanted = parse(input.value), found = find(wanted)
    const better = suggest(input.value, found.length)
    status.append(found.length ? `${found.length} ${found.length === 1 ? 'page' : 'pages'}` : better ? 'Nothing found' : 'Nothing found. Try fewer words or a shorter one.')
    if (better) {
      const use = el('button', { type: 'button', textContent: better })
      use.addEventListener('click', () => { input.value = better; show(); input.focus() })
      status.append('. Did you mean ', use, '?')
    }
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
  box.addEventListener('click', e => {
    const a = e.target.closest('a')
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      try { sessionStorage.setItem('search', input.value) } catch {}
      if (a.pathname === location.pathname) setTimeout(arrive)
    }
    if (a || e.target === box) box.close()
  })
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
