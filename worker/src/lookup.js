// Finds Pitchfork's score for an album in Wikipedia's ratings box.
const API = 'https://en.wikipedia.org/w/api.php'
export const plain = s => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\$/g, 's').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '')

// "J.I.D" is "JID", "P*ssy" is "Pussy"
const tight = s => plain(s).replace(/ /g, '')
const same = (ours, theirs) => tight(ours) !== '' && (tight(ours) === tight(theirs) ||
  (ours.includes('*') && new RegExp(`^${ours.split(/\*+/).map(tight).join('.{1,6}')}$`, 'u').test(tight(theirs))))
// Wikipedia minds capitals, and he often shouts or whispers a title
const cased = s => s.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/(?<=\S )(A|An|And|The|Of|In|On|For|To|At|By|With|Or|Is)(?= )/g, w => w.toLowerCase())

export function titles({ artist, album }) {
  const base = album.replace(/ EP$/i, '')
  if (/^self-titled$/i.test(base)) return [`${artist} (album)`, `${artist} (${artist} album)`, artist, `${artist} (EP)`]
  return [...new Set([base, cased(base)])].flatMap(b => [b, `${b} (album)`, `${b} (${artist} album)`, `${b} (mixtape)`, `${b} (EP)`])
}

// The page has to be an album page, with the right name and the right artist
export function read({ artist, album }, page) {
  const text = page.revisions?.[0]?.slots?.main?.content ?? ''
  if (!/\{\{\s*Infobox album/i.test(text)) return null
  const name = text.match(/^\s*\|\s*name\s*=\s*(.+)$/mi)?.[1] ?? ''
  const by = text.match(/^\s*\|\s*artist\s*=\s*([^\n]+(?:\n\s*\*[^\n]+)*)/mi)?.[1] ?? ''
  const want = /^self-titled$/i.test(album) ? artist : album.replace(/ EP$/i, '')
  if (![page.title.replace(/ \([^)]*\)$/, ''), name].some(t => same(want, t))) return null
  const shown = by.replace(/\[\[[^\]|]*\|/g, ' ').replace(/[[\]{}']/g, '')
  const who = [shown, ...shown.split(/\s(?:&|and|x|\+|with)\s|[,|*\n]/i)]
  const ours = [artist, artist.split(/ (?:&|and|x|\+|feat\.?|ft\.?|with) |, /i)[0]]
  if (!ours.some(o => who.some(w => same(o, w)) || ` ${plain(shown)} `.includes(` ${plain(o)} `))) return null
  const n = text.match(/\|\s*rev(\d+)\s*=[^\n|]*(?:\[\[[^\]\n]*\]\][^\n|]*)*Pitchfork/i)?.[1]
  const pf = n && text.match(new RegExp(`\\|\\s*rev${n}score\\s*=\\s*'*(\\d+(?:\\.\\d+)?)\\s*/\\s*10\\b`, 'i'))?.[1]
  return { page: page.title, pf: pf && +pf <= 10 ? +pf : null }
}

async function ask(params) {
  const res = await fetch(`${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', ...params })}`,
    { headers: { 'user-agent': 'needledrop-stats/1.0 (https://github.com/itayadler/needledrop-stats)' } })
  if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`)
  return res.json()
}

// Up to 5 albums at once: 10 possible titles each, and a request takes 50
export async function byTitle(albums) {
  const { query = {} } = await ask({ titles: [...new Set(albums.flatMap(titles))].slice(0, 50).join('|') })
  return albums.map(a => (query.pages ?? []).map(p => read(a, p)).filter(Boolean).sort((x, y) => (y.pf !== null) - (x.pf !== null))[0] ?? null)
}

export async function bySearch(a) {
  const { query = {} } = await ask({ generator: 'search', gsrsearch: `${a.artist} ${a.album} album`, gsrlimit: '5' })
  return (query.pages ?? []).map(p => read(a, p)).filter(Boolean).sort((x, y) => (y.pf !== null) - (x.pf !== null))[0] ?? null
}
