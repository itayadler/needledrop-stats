const $ = s => document.querySelector(s)
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props)
  n.append(...kids.filter(k => k != null))
  return n
}
const INK = '#000', RED = '#c8102e', FADED = '#ddd268'
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const cap = s => s[0].toUpperCase() + s.slice(1)
const num = n => n.toLocaleString('en')
const mean = a => a.reduce((x, y) => x + y, 0) / a.length
// The video descriptions shout everything in capitals
const calm = s => s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(/"“-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s
const byline = r => r.artist || 'Various artists'

let all = [], shown = [], limit = 20, open = null, run = []
const by = new Map(), tiers = []
const state = { q: '', genre: '', year: '', score: '', sort: 'high' }

const gap = r => r.pf === null ? null : r.score - r.pf
const newest = (a, b) => b.i - a.i
const gapSort = dir => (a, b) => (a.pf === null) - (b.pf === null) || dir * (gap(b) - gap(a)) || newest(a, b)
const sorts = {
  high: (a, b) => b.score - a.score || newest(a, b), low: (a, b) => a.score - b.score || newest(a, b),
  new: newest, old: (a, b) => a.i - b.i, fan: gapSort(1), foe: gapSort(-1),
  az: (a, b) => a.artist.localeCompare(b.artist, 'en') || a.i - b.i,
}

/* ---------- filters ---------- */
function apply(keepLimit) {
  const words = fold(state.q).split(/\s+/).filter(Boolean)
  for (const r of all) {
    r.base = (!state.genre || (state.genre === 'none' ? !r.genre : r.genre === state.genre)) && (!state.year || r.year === state.year) && words.every(w => r.text.includes(w))
    r.on = r.base && (state.score === '' || r.tier === +state.score)
  }
  shown = all.filter(r => r.on).sort(sorts[state.sort])
  if (!keepLimit) limit = 20
  const p = new URLSearchParams()
  for (const k in state) if (state[k] !== '' && !(k === 'sort' && state[k] === 'high')) p.set(k, state[k])
  try { history.replaceState(null, '', (p.size ? '?' + p : location.pathname) + location.hash) } catch {}
  $('#q').value !== state.q && ($('#q').value = state.q)
  for (const k of ['genre', 'year', 'sort']) $('#' + k).value = state[k]
  document.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', state[b.dataset.k] === b.dataset.v))
  $('#clear').hidden = !(state.q || state.genre || state.year || state.score !== '')
  drawShelf(); drawRows()
}
const set = (k, v) => { state[k] = v; apply() }
function toggle(k, v, scroll) {
  set(k, state[k] === v ? '' : v)
  if (scroll) $('#shelf').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })
}
const chooser = (k, v, props, ...kids) => {
  const b = el('button', { type: 'button', ...props }, ...kids)
  b.dataset.k = k; b.dataset.v = v
  return b
}

/* ---------- shelf ---------- */
function buildShelf() {
  for (let s = 10; s >= 0; s--) {
    const items = all.filter(r => r.tier === s)
    const label = chooser('score', String(s), { textContent: s, ariaLabel: `Only show albums scored ${s}`, onclick: () => toggle('score', String(s)) })
    const canvas = el('canvas'); canvas.setAttribute('aria-hidden', 'true')
    const out = el('output')
    const t = { s, items, canvas, out, hot: null }
    const at = e => {
      const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top
      const line = Math.min(t.lines - 1, Math.max(0, Math.floor(y / t.rowH)))
      const i = line * t.per + Math.min(t.per - 1, Math.max(0, Math.floor(x / t.pitch)))
      // nearest spine that passes the filters, so thin spines stay easy to hit
      for (let d = 0; d < (e.pointerType === 'touch' ? 9 : 4); d++) for (const j of [i - d, i + d]) if (items[j]?.on) return items[j]
      return null
    }
    canvas.onpointermove = e => { if (e.pointerType === 'touch') return; const r = at(e); if (r !== t.hot) { t.hot = r; paint(t) } tip(r, e) }
    canvas.onpointerleave = () => { t.hot = null; paint(t); tip() }
    canvas.onclick = e => { const r = at(e); if (r) show(r, items.filter(x => x.on)) }
    tiers.push(t)
    $('#shelf').append(el('div', { className: 'tier' }, label, canvas, out))
  }
}
function paint(t) {
  const small = innerWidth <= 700, w = t.canvas.clientWidth, dpr = devicePixelRatio || 1
  if (!w) return
  const pitch = small ? 4 : 6, h = small ? 15 : 27, lift = small ? 2 : 6
  t.per = Math.floor(w / pitch); t.pitch = w / t.per; t.rowH = h + lift
  t.lines = Math.max(1, Math.ceil(t.items.length / t.per))
  const H = t.lines * t.rowH
  if (t.canvas.width !== Math.round(w * dpr) || t.canvas.height !== Math.round(H * dpr)) {
    t.canvas.width = Math.round(w * dpr); t.canvas.height = Math.round(H * dpr); t.canvas.style.height = H + 'px'
  }
  const c = t.canvas.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, H)
  t.items.forEach((r, i) => {
    const x = (i % t.per) * t.pitch, y = Math.floor(i / t.per) * t.rowH + lift
    const hot = r === t.hot || r === open
    c.fillStyle = hot ? RED : r.on ? INK : FADED
    const x0 = Math.round(x * dpr) / dpr, x1 = Math.round((x + t.pitch) * dpr) / dpr - (small ? 1 : 1.5)
    c.fillRect(x0, hot ? y - lift : y, x1 - x0, h)
  })
}
function drawShelf() {
  for (const t of tiers) { t.out.textContent = num(t.items.filter(r => r.base).length); paint(t) }
}
function tip(r, e) {
  const n = $('#tip')
  n.hidden = !r
  if (!r) return
  n.replaceChildren(el('b', { textContent: r.album }), byline(r), r.pf !== null && e.gaps ? el('div', { textContent: `Fantano ${r.score}, Pitchfork ${r.pf}` }) : null ?? '')
  const b = n.getBoundingClientRect()
  n.style.left = Math.max(8, Math.min(e.pageX + 14, document.documentElement.clientWidth - b.width - 8)) + 'px'
  n.style.top = e.pageY - b.height - 14 + 'px'
}

/* ---------- list ---------- */
function drawRows() {
  const n = shown.length
  $('#count').textContent = n === 1 ? '1 album' : `${num(n)} albums`
  $('#rows').replaceChildren(...shown.slice(0, limit).map(r => {
    const b = el('button', { type: 'button', onclick: () => show(r, shown) },
      el('span', { className: 'sc', textContent: r.score === r.tier ? r.score : r.score.toFixed(1) }),
      el('span', { className: 'al', textContent: r.album }),
      el('span', { className: 'ar', textContent: byline(r) }),
      el('span', { className: 'gn dim', textContent: r.genre ? cap(r.genre) : '' }),
      el('span', { className: 'yr dim', textContent: r.year }),
      el('span', { className: 'pf dim', textContent: r.pf === null ? '' : `Pitchfork ${r.pf}` }))
    return el('li', {}, b)
  }))
  if (!n) $('#rows').append(el('li', { className: 'none', textContent: 'No albums match. Try fewer words, or clear the filters.' }))
  $('#more').hidden = n <= limit
}

/* ---------- sleeve ---------- */
function show(r, list) {
  run = list ?? run; open = r
  tip(); tiers.forEach(t => { t.hot = null; paint(t) })
  const i = run.indexOf(r)
  $('#prev').disabled = i <= 0; $('#next').disabled = i < 0 || i >= run.length - 1
  const q = encodeURIComponent(`${r.artist} ${r.album}`)
  const watch = el('button', { type: 'button', className: 'main', textContent: 'Play the review' })
  const acts = el('div', { className: 'acts' }, watch, el('a', { href: `https://open.spotify.com/search/${q}`, target: '_blank', rel: 'noopener', textContent: 'Find it on Spotify' }))
  watch.onclick = () => {
    acts.before(el('iframe', { className: 'video', src: `https://www.youtube-nocookie.com/embed/${r.id}?autoplay=1`, title: `Review of ${r.album}`, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerPolicy: 'strict-origin-when-cross-origin' }))
    watch.replaceWith(el('a', { className: 'main', href: `https://www.youtube.com/watch?v=${r.id}`, target: '_blank', rel: 'noopener', textContent: 'Open on YouTube' }))
  }
  const facts = [
    ['Favourite tracks', calm(r.fav)], ['Least favourite', calm(r.least)],
    ['Pitchfork gave it', r.pf === null ? '' : String(r.pf)],
    ['Style', r.styles.toLowerCase()], ['Label', calm(r.label)],
    ['Reviewed', new Date(r.date + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })],
  ].filter(f => f[1])
  const others = all.filter(x => x.artist === r.artist).length
  const by = r.artist && others > 1
    ? el('button', { type: 'button', textContent: r.artist, title: `See all ${others} reviews`, onclick: () => { $('#sleeve').close(); Object.assign(state, { q: r.artist, genre: '', year: '', score: '', sort: 'new' }); apply(); $('#count').scrollIntoView() } })
    : byline(r)
  const img = el('img', { src: r.img ? 'https://i.scdn.co/image/' + r.img : `https://i.ytimg.com/vi/${r.id}/mqdefault.jpg`, alt: '', width: 128, height: 128, onerror() { this.remove() } })
  $('#sleeve-body').replaceChildren(
    el('div', { className: 'big' }, el('strong', { textContent: r.score, className: r.score === r.tier ? '' : 'long', ariaLabel: `Score ${r.score} out of 10` }), img),
    el('h2', { id: 's-album', textContent: r.album }), el('p', { className: 'by' }, by), acts,
    el('dl', {}, ...facts.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])))
  const d = $('#sleeve')
  if (!d.open) d.showModal()
  d.scrollTop = 0
  try { history.replaceState(null, '', '#' + r.id) } catch {}
}
function step(n) { const r = run[run.indexOf(open) + n]; if (r) show(r) }

/* ---------- studies ---------- */
const dots = []
function drawScatter(hot) {
  const cv = $('#scatter'), w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1
  if (!w) return
  cv.width = w * dpr; cv.height = h * dpr
  const c = cv.getContext('2d'); c.scale(dpr, dpr)
  const L = 30, B = 44, T = 22, x = v => L + v / 10 * (w - L - 8), y = v => T + (10 - v) / 10 * (h - B - T)
  c.font = '13px Archivo, sans-serif'; c.fillStyle = '#4d4920'
  c.textAlign = 'center'; for (let i = 0; i <= 10; i += 2) c.fillText(i, x(i), h - B + 24)
  c.textAlign = 'right'; for (let i = 0; i <= 10; i += 2) c.fillText(i, L - 12, y(i) + 4)
  c.textAlign = 'right'; c.fillText('Pitchfork', w - 8, h - 3); c.textAlign = 'left'; c.fillText('Fantano', 0, 12)
  c.strokeStyle = RED; c.lineWidth = 2; c.beginPath(); c.moveTo(x(0), y(0)); c.lineTo(x(10), y(10)); c.stroke()
  const s = w < 480 ? 3 : 4, step = (h - B - T) / 10
  c.fillStyle = 'rgb(0 0 0/.62)'
  for (const d of dots) {
    d.x = x(d.r.pf); d.y = y(d.r.score) + d.j * step * .62
    if (d !== hot) c.fillRect(d.x - s / 2, d.y - s, s, s * 2)
  }
  if (hot) { c.fillStyle = RED; c.fillRect(hot.x - 4, hot.y - 8, 8, 16) }
}
function studies() {
  const both = all.filter(r => r.pf !== null), higher = both.filter(r => r.pf > r.score).length
  $('#pf-text').textContent = `Both scored ${num(both.length)} of these albums. Pitchfork went higher on ${num(higher)} of them, and gave ${mean(both.map(r => r.pf - r.score)).toFixed(1)} points more on average.`
  // spread albums that share a score so they don't hide each other
  both.forEach((r, i) => dots.push({ r, j: (i * .618034) % 1 - .5 }))
  const near = e => {
    const b = $('#scatter').getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top
    let best = null, d = 22 ** 2
    for (const p of dots) { const q = (p.x - x) ** 2 + (p.y - y) ** 2; if (q < d) { d = q; best = p } }
    return best
  }
  let last = null
  const sc = $('#scatter')
  sc.onpointermove = e => { if (e.pointerType === 'touch') return; const p = near(e); if (p !== last) { last = p; drawScatter(p) } tip(p?.r, { pageX: e.pageX, pageY: e.pageY, gaps: true }) }
  sc.onpointerleave = () => { last = null; drawScatter(); tip() }
  sc.onclick = e => { const p = near(e); if (p) show(p.r, [p.r]) }
  drawScatter()
  for (const k of ['fan', 'foe']) {
    const list = both.slice().sort(sorts[k]).slice(0, 6)
    $('#' + k).append(...list.map(r => el('li', {}, el('button', { type: 'button', onclick: () => show(r, list) },
      el('span', {}, el('b', { textContent: r.album }), byline(r)),
      el('span', {}, el('b', { textContent: `Fantano ${r.score === r.tier ? r.score : r.score.toFixed(1)}` }), `Pitchfork ${r.pf}`)))))
  }

  const genres = [...Map.groupBy(all.filter(r => r.genre), r => r.genre)].filter(g => g[1].length > 20).map(([g, l]) => ({ g, l, m: mean(l.map(r => r.score)) })).sort((a, b) => a.m - b.m)
  const share = (l, s) => l.filter(r => r.tier === s).length / l.length
  const top = Math.max(...genres.flatMap(g => [...Array(11).keys()].map(s => share(g.l, s))))
  $('#genres').append(...genres.map(({ g, l, m }) => chooser('genre', g, { onclick: () => toggle('genre', g, true) },
    el('span', { className: 'gname' }, cap(g), el('small', { textContent: `${num(l.length)} albums` }), el('b', { textContent: m.toFixed(1) })),
    el('span', { className: 'bars' }, ...[...Array(11).keys()].map(s => { const i = el('i', { title: `${Math.round(share(l, s) * 100)}% scored ${s}` }); i.style.height = share(l, s) / top * 100 + '%'; return i })),
    el('span', { className: 'tick' }, ...[...Array(11).keys()].map(s => el('span', { textContent: s }))))))

  const artists = [...Map.groupBy(all.filter(r => r.artist), r => fold(r.artist))].map(([, l]) => ({ n: l.at(-1).artist, l, m: mean(l.map(r => r.score)) })).filter(a => a.l.length >= 5).sort((a, b) => b.m - a.m || b.l.length - a.l.length)
  $('#artist-text').textContent = `${artists.length} artists have five or more reviews here. Each square is one album, oldest review first, and darker means a higher score.`
  const rows = l => l.map(a => el('li', {}, el('button', { type: 'button', ariaLabel: `${a.n}: ${a.l.map(r => r.score).join(', ')}`, onclick: () => show(a.l[0], a.l) }, a.n,
    el('span', {}, ...a.l.map(r => { const i = el('i', { textContent: r.tier, className: r.score > 5 ? 'd' : '' }); const t = r.score / 10; i.style.background = `rgb(0 0 0/${(t > .5 ? .62 + (t - .5) * .76 : t * .5).toFixed(2)})`; return i })))))
  $('#best').append(...rows(artists.slice(0, 8))); $('#worst').append(...rows(artists.slice(-8).reverse()))

  $('#years').append(...[...Map.groupBy(all, r => r.year)].map(([y, l]) => {
    const m = mean(l.map(r => r.score)), i = el('i'); i.style.height = m * 10 + '%'
    return chooser('year', y, { ariaLabel: `${y}: average ${m.toFixed(1)} from ${l.length} reviews`, onclick: () => toggle('year', y, true) }, el('b', { textContent: m.toFixed(1) }), i, el('small', {}, el('span', { textContent: y.slice(0, 2) }), y.slice(2)))
  }))
}

/* ---------- start ---------- */
Map.groupBy ??= (l, f) => { const m = new Map(); for (const x of l) { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]) } return m }

// The Worker adds new reviews every day. If it can't be reached, use the copy published with the site.
async function load() {
  const get = async (url, options) => {
    const res = await fetch(url, options)
    if (!res.ok) throw new Error(res.status)
    const data = await res.json()
    if (!(data.rows?.length > 2000)) throw new Error('Too few reviews')
    return data
  }
  try { return await get('https://needledrop.itayadler.workers.dev/reviews.json', { signal: AbortSignal.timeout(8000) }) } catch { return get('reviews.json') }
}

async function start() {
  const { cols, rows } = await load()
  all = rows.map((v, i) => {
    const r = Object.fromEntries(cols.map((c, j) => [c, v[j]]))
    return Object.assign(r, { i, tier: Math.round(r.score), year: r.date.slice(0, 4), text: fold([r.artist, r.album, r.label, r.styles].join(' ')) })
  })
  all.forEach(r => by.set(r.id, r))
  $('#latest').textContent = `Latest review: ${new Date(all.at(-1).date + 'T12:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`
  const opt = (v, t) => el('option', { value: v, textContent: t })
  $('#genre').append(opt('', 'All genres'), ...[...new Set(all.map(r => r.genre))].filter(Boolean).sort().map(g => opt(g, cap(g))), opt('none', 'No genre'))
  $('#year').append(opt('', 'All years'), ...[...new Set(all.map(r => r.year))].reverse().map(y => opt(y, y)))
  for (const [k, v] of new URLSearchParams(location.search)) if (k in state && (k !== 'sort' || sorts[v])) state[k] = v
  $('#q').oninput = e => set('q', e.target.value)
  $('#tools').onsubmit = e => { e.preventDefault(); $('#q').blur() }
  for (const k of ['genre', 'year', 'sort']) $('#' + k).onchange = e => set(k, e.target.value)
  $('#clear').onclick = () => { Object.assign(state, { q: '', genre: '', year: '', score: '' }); apply() }
  $('#more').onclick = () => { limit += 40; drawRows() }
  $('#pick').onclick = () => {
    const pool = shown.filter(r => r.score >= 8), from = pool.length ? pool : shown
    if (from.length) show(from[Math.floor(Math.random() * from.length)], from)
  }
  $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1); $('#close').onclick = () => $('#sleeve').close()
  $('#sleeve').onclick = e => { if (e.target === $('#sleeve')) $('#sleeve').close() }
  $('#sleeve').onkeydown = e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1) }
  $('#sleeve').onclose = () => { open = null; $('#sleeve-body').replaceChildren(); try { history.replaceState(null, '', location.pathname + location.search) } catch {} ; apply(true) }
  buildShelf(); studies(); apply()
  let w = innerWidth
  addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; drawShelf(); drawScatter() } })
  document.fonts?.ready.then(() => drawScatter())
  const linked = by.get(location.hash.slice(1))
  if (linked) show(linked, all.filter(r => r.tier === linked.tier))
}
start().catch(e => { console.error(e); $('#count').textContent = "The reviews didn't load. Refresh the page to try again." })
