import { parse } from './parse.js'
import { byTitle, bySearch } from './lookup.js'
import { genreFrom } from './genre.js'

const UPLOADS = 'UUt7fwAhXDy3oNFTAzF2o8Pw' // theneedledrop's uploads playlist
const COLS = ['id', 'artist', 'album', 'score', 'pf', 'genre', 'date', 'label', 'styles', 'fav', 'least', 'img', 'sp']

export async function uploads(env, pageToken) {
  if (!env.YOUTUBE_API_KEY) throw new Error('YOUTUBE_API_KEY is not set')
  const u = new URL((env.YOUTUBE_API ?? 'https://www.googleapis.com') + '/youtube/v3/playlistItems')
  u.search = new URLSearchParams({ part: 'snippet,contentDetails', playlistId: UPLOADS, maxResults: '50', ...(pageToken && { pageToken }) })
  const res = await fetch(u, { headers: { 'x-goog-api-key': env.YOUTUBE_API_KEY } })
  if (!res.ok) throw new Error(`YouTube answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const body = await res.json()
  return {
    next: body.nextPageToken,
    videos: body.items.map(i => ({ id: i.contentDetails.videoId, title: i.snippet.title, description: i.snippet.description, publishedAt: i.contentDetails.videoPublishedAt ?? i.snippet.publishedAt })),
  }
}

export async function save(env, videos, now = new Date().toISOString()) {
  const parsed = videos.map(v => ({ v, p: parse(v) }))
  const reviews = parsed.filter(x => x.p.kind === 'review').map(x => x.p), flags = parsed.filter(x => x.p.kind === 'flag')
  const marks = videos.map(() => '?').join()
  const known = new Map((await env.DB.prepare(`select * from reviews where id in (${marks})`).bind(...videos.map(v => v.id)).all()).results.map(r => [r.id, r]))
  const fresh = reviews.filter(r => !known.has(r.id))
  // Genre stays as it was on reviews that already have one from Pitchfork
  const watched = ['artist', 'album', 'score', 'label', 'styles', 'fav', 'least']
  const edited = reviews.filter(r => known.has(r.id) && watched.some(k => known.get(r.id)[k] !== r[k]))
  const put = env.DB.prepare(`insert into reviews (id, artist, album, score, genre, date, label, styles, fav, least, seen_at) values (?,?,?,?,?,?,?,?,?,?,?)
    on conflict(id) do update set artist=excluded.artist, album=excluded.album, score=excluded.score, label=excluded.label, styles=excluded.styles,
    fav=excluded.fav, least=excluded.least, genre=iif(reviews.genre='', excluded.genre, reviews.genre), seen_at=excluded.seen_at`)
  const flag = env.DB.prepare('insert into flagged values (?,?,?,?,?) on conflict(id) do update set name=excluded.name, reason=excluded.reason, seen_at=excluded.seen_at')
  const batch = [
    ...reviews.map(r => put.bind(r.id, r.artist, r.album, r.score, r.genre || genreFrom(r.styles), r.date, r.label, r.styles, r.fav, r.least, now)),
    ...flags.map(({ v, p }) => flag.bind(v.id, p.name, p.reason, v.publishedAt.slice(0, 10), now)),
  ]
  if (batch.length) await env.DB.batch(batch)
  return { read: videos.length, added: fresh.length, changed: edited.length, flagged: flags.length }
}

// First run only: start from the reviews already on the site. SQLite reads the JSON, so the Worker doesn't have to.
async function seed(env) {
  if (await env.DB.prepare('select 1 from reviews limit 1').first()) return 0
  const res = await fetch(env.SEED_URL)
  if (!res.ok) throw new Error(`Seed file answered ${res.status}`)
  const at = i => `coalesce(value->>${i}, '')`
  const r = await env.DB.prepare(`insert into reviews (id, artist, album, score, pf, genre, date, label, styles, fav, least, img, sp, seen_at)
    select value->>0, ${at(1)}, ${at(2)}, value->>3, value->>4, ${at(5)}, value->>6, ${[7, 8, 9, 10, 11, 12].map(at)}, datetime('now') from json_each(?, '$.rows')`).bind(await res.text()).run()
  return r.meta.changes
}

async function daily(env) {
  const at = new Date().toISOString(), log = env.DB.prepare('insert into runs values (?,?,?,?,?,?,?)')
  try {
    const seeded = await seed(env)
    const { videos } = await uploads(env)
    const r = await save(env, videos, at)
    // Reviews are saved by now, so trouble at Wikipedia shouldn't fail the run
    const scores = await pitchfork(env, at).then(p => `${p.found} of ${p.asked}`, e => `failed: ${e.message}`)
    await log.bind(at, 1, r.read, r.added, r.changed, r.flagged, `${seeded ? `seeded ${seeded}, ` : ''}pitchfork ${scores}`).run()
    return { seeded, ...r, pitchfork: scores }
  } catch (e) {
    await log.bind(at, 0, null, null, null, null, String(e.message).slice(0, 300)).run()
    throw e
  }
}

// Pitchfork often reviews an album later, and Wikipedia later still, so keep asking for 90 days, a few a day
const RECENT = "pf is null and artist <> '' and date > date('now', '-90 days') order by pf_checked limit 3"
const NEVER = "pf is null and artist <> '' and date > '2022-06-16' and pf_checked is null order by date limit 5"
async function pitchfork(env, now, which = RECENT) {
  const { results } = await env.DB.prepare(`select id, artist, album, styles from reviews where ${which}`).all()
  if (!results.length) return { asked: 0, found: 0 }
  const found = await byTitle(results)
  for (const [i, a] of results.entries()) found[i] ??= await bySearch(a)
  const put = env.DB.prepare("update reviews set pf = ?, pf_checked = ?, genre = iif(genre = '', ?, genre) where id = ?")
  await env.DB.batch(results.map((a, i) => put.bind(found[i]?.pf ?? null, now, genreFrom(a.styles), a.id)))
  return { asked: results.length, found: found.filter(f => f?.pf != null).length }
}

// One-time catch-up: each call reads one older page of uploads, back to where the old data ends
const OLD_DATA_ENDS = '2022-06-16'
async function backfill(env) {
  const at = await env.DB.prepare("select value from state where key = 'backfill'").first('value')
  if (at === 'done') return { done: true }
  const { next, videos } = await uploads(env, at ?? undefined)
  const newer = videos.filter(v => v.publishedAt.slice(0, 10) > OLD_DATA_ENDS)
  const r = newer.length ? await save(env, newer) : {}
  const done = !next || newer.length < videos.length
  await env.DB.prepare("insert into state values ('backfill', ?) on conflict(key) do update set value = excluded.value").bind(done ? 'done' : next).run()
  const gaps = newer.filter(v => { const p = parse(v); return p.kind === 'review' && !p.label }).map(v => [v.id, v.title, v.description.slice(-350)])
  return { done, until: videos.at(-1)?.publishedAt.slice(0, 10), ...r, gaps }
}

const json = (body, status = 200) => Response.json(body, { status })

export default {
  scheduled: (_, env) => daily(env),
  async fetch(req, env) {
    const { pathname } = new URL(req.url)
    if (pathname === '/reviews.json') {
      const { rows } = await env.DB.prepare(`select json_group_array(json_array(${COLS})) as rows from (select * from reviews order by date, id)`).first()
      return new Response(`{"cols":${JSON.stringify(COLS)},"rows":${rows}}`, { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' } })
    }
    // Anyone may ask for a run, so good runs are at least five minutes apart, and failed ones ten seconds
    if (pathname === '/run' && req.method === 'POST') {
      const recent = await env.DB.prepare("select at from runs where at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', iif(ok, '-5 minutes', '-10 seconds')) limit 1").first()
      if (recent) return json({ error: `Already ran at ${recent.at}` }, 429)
      try { return json(await daily(env)) } catch (e) { return json({ error: 'The run failed. See the runs table.' }, 502) }
    }
    if (pathname === '/backfill' && req.method === 'POST') {
      try { return json(await backfill(env)) } catch (e) { return json({ error: String(e.message).slice(0, 200) }, 502) }
    }
    if (pathname === '/scores' && req.method === 'POST') {
      try { return json(await pitchfork(env, new Date().toISOString(), NEVER)) } catch (e) { return json({ error: String(e.message).slice(0, 200) }, 502) }
    }
    return json({ error: 'Not found' }, 404)
  },
}
