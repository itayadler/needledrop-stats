// Reads one YouTube upload and decides whether it is a scored album review.
const clean = s => (s ?? '').replace(/[\u200b\u200e\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim()
const field = (text, re) => clean(text.match(re)?.[1]).replace(/[\s,;.]+$/, '')

// "More metal reviews: https://www.youtube.com/playlist?list=..."
const PLAYLIST_GENRES = {
  PLP4CSgl7K7ormBIO138tYonB949PHnNcP: 'rap',
  PLP4CSgl7K7oqibt_5oDPppWxQ0iaxyyeq: 'pop',
  'PLP4CSgl7K7ori6-Iz-AWcX561iWCfapt_': 'rock',
  PLP4CSgl7K7orAG2zKtoJKnTt_bAnLwTXo: 'metal',
  PLP4CSgl7K7ormX2pL9h0inES2Ub630NoL: 'electronic',
}

export function score(text) {
  // The score starts a line of its own. Albums he loved have a link after it:
  // "8/10 https://www.theneedledrop.com/loved-list/2021"
  const lines = text.split('\n').map(clean).filter(l => /\/\s*10(?!\d|\/)/.test(l.replace(/https?:\S+/g, '')))
  const last = lines.at(-1)
  if (!last) return { value: null, raw: '' }
  const n = last.replace(/\s*https?:\S+$/, '').replace(/\s+\.$/, '').match(/^(\d{1,2}(?:\.\d+)?)\s*\/\s*10$/)
  return n && +n[1] <= 10 ? { value: +n[1], raw: last } : { value: null, raw: last }
}

export function details(text) {
  for (const l of text.split('\n')) {
    const p = l.split(' / ').map(clean)
    if (p.length < 4 || /https?:/.test(l)) continue
    const y = p.findIndex((x, i) => i && /^(19|20)\d\d(, ?(19|20)\d\d)*$/.test(x))
    if (y < 1) continue
    const rest = p.slice(1).filter((_, i) => i !== y - 1)
    return { label: rest[0], styles: rest.slice(1).join(', ').replace(/[\s,]+$/, '') }
  }
  return { label: '', styles: '' }
}

// Read by hand: titles or scores that are clear to a person but not to the rules
const BY_HAND = {
  QmTEuVJVO9M: { score: 6 }, // "BOTH: 6/10"
  '7bLkSQ_QANw': { score: 0 }, // "A BIG FAT 0/10"
  eeOeLqIVpVY: { artist: 'Jack White', album: 'No Name', score: 9 }, // titled "NO REVIEW"
  b7QY9qCWdhU: { artist: 'Drake', album: 'For All the Dogs Scary Hours Edition', score: 5 },
  zY2qvVVZkTY: { artist: 'J. Cole', album: 'Might Delete Later', score: 3 },
  cOiKcvBMVTY: { artist: 'SPELLLING' },
  jgaMZaGzpOw: { artist: 'The Garden', album: 'Bootleg' },
}
const KIND = /\s*\(?(?:\bDOUBLE\s+)?\b(?:ALBUM|EP|MIXTAPE|SOUNDTRACK|COMPILATION)\s+REVIEW\b.*$/i

export function parse({ id, title, description, publishedAt }) {
  const text = description ?? '', hand = BY_HAND[id]
  const name = clean(title.replace(KIND, ''))
  if (!hand && !KIND.test(title)) {
    const s = score(text), kind = s.value !== null && details(text).label ? 'flag' : 'skip'
    return { kind, reason: 'not titled as a review: ' + s.raw, id, name }
  }
  if (/^Review by\b/mi.test(text)) return { kind: 'skip', reason: 'guest review', name }
  const s = score(text), value = hand?.score ?? s.value
  if (value === null) return { kind: 'flag', reason: s.raw ? `unusual score: ${s.raw}` : 'no score', id, name }
  const cut = name.search(/\s+[-–—]\s+|(?<=\S)-\s+/)
  const artist = cut < 0 ? '' : clean(name.slice(0, cut))
  const album = cut < 0 ? name : clean(name.slice(cut).replace(/^\s*[-–—]\s*/, ''))
  const list = text.match(/^More [^\n]*?reviews?:\s*\S*list=([\w-]+)/mi)?.[1]
  return {
    kind: 'review', id, artist, album, genre: PLAYLIST_GENRES[list] ?? '',
    date: publishedAt.slice(0, 10), ...details(text),
    fav: field(text, /^FAV(?:ORITE)? TRACKS?:\s*(.+)$/mi),
    least: field(text, /^LEAST FAV(?:ORITE)? TRACKS?:\s*(.+)$/mi), ...hand, score: value,
  }
}
