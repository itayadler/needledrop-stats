import { WorkerEntrypoint } from 'cloudflare:workers'
import { parse } from './parse.js'
import { byTitle, bySearch } from './lookup.js'
import { genreFrom } from './genre.js'

const UPLOADS = 'UUt7fwAhXDy3oNFTAzF2o8Pw' // theneedledrop's uploads playlist
const COLS = ['id', 'artist', 'album', 'score', 'pf', 'genre', 'date', 'label', 'styles', 'fav', 'least', 'img', 'sp']
const OLD = '2022-06-16' // up to here names and genres come from the 2022 scrape

async function ask(env, path, params) {
  if (!env.YOUTUBE_API_KEY) throw new Error('YOUTUBE_API_KEY is not set')
  const url = `${env.YOUTUBE_API ?? 'https://www.googleapis.com'}/youtube/v3/${path}?${new URLSearchParams({ maxResults: '50', ...params })}`
  const res = await fetch(url, { headers: { 'x-goog-api-key': env.YOUTUBE_API_KEY } })
  if (!res.ok) throw new Error(`YouTube answered ${res.status}: ${(await res.text()).slice(0, 200)}`)
  return res.json()
}
const youtube = async (env, path, params) => (await ask(env, path, params)).items ?? []

// Lets the Hungry Worker read YouTube with this Worker's key, without ever seeing the key. Only reachable through a service binding
export class YouTube extends WorkerEntrypoint {
  list(path, params) {
    if (path !== 'playlistItems' && path !== 'videos') throw new Error('Not allowed')
    return ask(this.env, path, params)
  }
}
const latest = async env => (await youtube(env, 'playlistItems', { part: 'snippet,contentDetails', playlistId: UPLOADS }))
  .map(i => ({ id: i.contentDetails.videoId, title: i.snippet.title, description: i.snippet.description, publishedAt: i.contentDetails.videoPublishedAt ?? i.snippet.publishedAt }))
const byId = async (env, ids) => (await youtube(env, 'videos', { part: 'snippet', id: ids.join() }))
  .map(i => ({ id: i.id, title: i.snippet.title, description: i.snippet.description, publishedAt: i.snippet.publishedAt }))

// What YouTube says now, without losing what only the old data knew
function merge(old, r) {
  const genre = old?.genre || r.genre || genreFrom(r.styles)
  if (!old) return { ...r, genre }
  const out = { ...r, genre, date: old.date }
  for (const k of ['label', 'styles', 'fav', 'least']) out[k] ||= old[k]
  if (old.date <= OLD) { out.artist = old.artist; out.album = old.album }
  return out
}

async function save(env, videos, now) {
  const marks = videos.map(() => '?').join()
  const known = new Map((await env.DB.prepare(`select * from reviews where id in (${marks})`).bind(...videos.map(v => v.id)).all()).results.map(r => [r.id, r]))
  const seen = env.DB.prepare('update reviews set seen_at = ? where id = ?')
  const drop = env.DB.prepare('delete from flagged where id = ?')
  const flag = env.DB.prepare('insert into flagged values (?,?,?,?,?) on conflict(id) do update set name = excluded.name, reason = excluded.reason, seen_at = excluded.seen_at')
  const put = env.DB.prepare(`insert into reviews (id, artist, album, score, genre, date, label, styles, fav, least, seen_at) values (?,?,?,?,?,?,?,?,?,?,?)
    on conflict(id) do update set artist = excluded.artist, album = excluded.album, score = excluded.score, genre = excluded.genre, label = excluded.label,
    styles = excluded.styles, fav = excluded.fav, least = excluded.least, seen_at = excluded.seen_at`)
  const batch = [], n = { read: videos.length, added: 0, changed: 0, flagged: 0 }
  for (const v of videos) {
    const p = parse(v), old = known.get(v.id)
    if (p.kind === 'review') {
      const r = merge(old, p)
      if (!old) n.added++
      else if (['artist', 'album', 'score', 'genre', 'label', 'styles', 'fav', 'least'].some(k => old[k] !== r[k])) n.changed++
      batch.push(put.bind(r.id, r.artist, r.album, r.score, r.genre, r.date, r.label, r.styles, r.fav, r.least, now), drop.bind(r.id))
    } else if (old) batch.push(seen.bind(now, v.id))
    else if (p.kind === 'flag') { n.flagged++; batch.push(flag.bind(v.id, p.name, p.reason, v.publishedAt.slice(0, 10), now)) }
  }
  if (batch.length) await env.DB.batch(batch)
  return n
}

// Pitchfork often reviews an album later, and Wikipedia later still, so keep asking for 90 days, a few a day
const RECENT = "date > date('now', '-90 days') order by pf_checked limit 3"
const NEVER = `date > '${OLD}' and pf_checked is null order by date limit 5`
async function pitchfork(env, now, which = RECENT) {
  const { results } = await env.DB.prepare(`select id, artist, album from reviews where pf is null and gone = 0 and artist <> '' and ${which}`).all()
  if (!results.length) return { asked: 0, found: 0 }
  const found = await byTitle(results)
  for (const [i, a] of results.entries()) found[i] ??= await bySearch(a)
  const put = env.DB.prepare('update reviews set pf = ?, pf_checked = ? where id = ?')
  await env.DB.batch(results.map((a, i) => put.bind(found[i]?.pf ?? null, now, a.id)))
  return { asked: results.length, found: found.filter(f => f?.pf != null).length }
}

// The site reads one ready-made row, so a busy day costs next to nothing
const publish = env => env.DB.prepare(`insert into state select 'reviews', '{"cols":${JSON.stringify(COLS)},"rows":' || json_group_array(json_array(${COLS})) || '}'
  from (select * from reviews where gone = 0 order by date, id) where true on conflict(key) do update set value = excluded.value`).run()

async function daily(env, now) {
  const n = await save(env, await latest(env), now)
  // Reviews are saved by now, so trouble at Wikipedia shouldn't fail the run
  const scores = await pitchfork(env, now).then(p => `${p.found} of ${p.asked}`, e => `failed: ${e.message}`)
  await env.DB.prepare("delete from flagged where seen_at < date('now', '-28 days')").run()
  await publish(env)
  return { ...n, note: `pitchfork ${scores}` }
}

// YouTube's rules: refresh stored data within 30 days. The 50 longest unseen, four times a day, is everything in about two weeks
async function refresh(env, now) {
  const ids = (await env.DB.prepare('select id from reviews where gone = 0 order by seen_at limit 50').all()).results.map(r => r.id)
  const videos = await byId(env, ids), here = new Set(videos.map(v => v.id)), gone = ids.filter(id => !here.has(id))
  if (gone.length > 25) throw new Error(`${gone.length} of ${ids.length} videos missing, so nothing was changed`)
  const n = await save(env, videos, now)
  if (gone.length) await env.DB.batch(gone.map(id => env.DB.prepare('update reviews set gone = 1, seen_at = ? where id = ?').bind(now, id)))
  if (gone.length || n.changed) await publish(env)
  return { ...n, note: `refresh, ${gone.length} gone` }
}

async function logged(env, job) {
  const now = new Date().toISOString(), log = env.DB.prepare('insert into runs values (?,?,?,?,?,?,?)')
  try {
    const r = await job(env, now)
    await log.bind(now, 1, ...[r.read, r.added, r.changed, r.flagged, r.note].map(x => x ?? null)).run()
    return r
  } catch (e) {
    await log.bind(now, 0, null, null, null, null, String(e.message).slice(0, 300)).run()
    throw e
  }
}

// Only while the SETUP variable is set
const setup = {
  flagged: async (env, now) => {
    const ids = (await env.DB.prepare('select id from flagged where seen_at < ? order by seen_at limit 50').bind(env.SETUP).all()).results.map(r => r.id)
    return ids.length ? save(env, await byId(env, ids), now) : { read: 0 }
  },
  refresh, scores: (env, now) => pitchfork(env, now, NEVER), daily,
}

const json = (body, status = 200) => Response.json(body, { status, headers: { 'access-control-allow-origin': '*' } })

export default {
  scheduled: (event, env) => logged(env, event.cron === env.DAILY ? daily : refresh),
  async fetch(req, env) {
    const { pathname, searchParams } = new URL(req.url)
    if (pathname === '/reviews.json') {
      const body = await env.DB.prepare("select value from state where key = 'reviews'").first('value')
      return new Response(body, { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=3600' } })
    }
    if (pathname === '/status') return json((await env.DB.prepare('select * from runs order by at desc limit 10').all()).results)
    const job = env.SETUP && req.method === 'POST' && pathname === '/setup' && setup[searchParams.get('step')]
    if (job) try { return json(await logged(env, job)) } catch (e) { return json({ error: String(e.message).slice(0, 200) }, 502) }
    return json({ error: 'Not found' }, 404)
  },
}
