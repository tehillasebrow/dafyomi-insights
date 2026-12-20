// lib/visitorStats.js
// Builds the admin's Visitors numbers and Activity log from site_events.
// Counting happens here rather than in the site_stats() database function so robot
// visits (see robots.js) can be left out, for past days too, without a database change.
import 'server-only'
import { getSupabaseAdmin } from '@/app/lib/supabaseAdmin'
import { markRobots } from '@/app/lib/robots'

const ZONE = 'America/New_York'
const PAGE = 1000            // Supabase returns at most 1,000 rows per request
const MAX_ROWS = 60000       // a safety cap; 90 days is a few thousand rows today
const STAT_TYPES = ['page_view', 'search', 'comment', 'subscribe']
// No user_agent here: robots that say so are never logged, and it's the biggest column
const STAT_COLUMNS = 'id, created_at, type, visitor_id, path, query, referrer, ip, country, city, details'
const READER_TYPES = new Set(['page_view', 'search', 'search_click'])

export const EVENT_KINDS = {
    reading: ['page_view'],
    searches: ['search', 'search_click'],
    comments: ['comment', 'comment_deleted'],
    email: ['subscribe', 'unsubscribe', 'newsletter_approved', 'newsletter_sent', 'newsletter_skipped'],
    admin: ['article_created', 'story_created', 'daily_created', 'admin_login', 'admin_login_failed', 'admin_logout', 'comment_deleted'],
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const hourFormat = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', hourCycle: 'h23' })

// "2026-12-20" for a moment, in New York time
export const nyDay = (date) => dayFormat.format(new Date(date))

// Midnight in New York, `daysAgo` days back, as a real moment in time
function nyMidnight(daysAgo) {
    const day = nyDay(Date.now() - daysAgo * 86400000)
    const utcMidnight = new Date(`${day}T00:00:00Z`)
    const offsetHours = (24 - Number(hourFormat.format(utcMidnight))) % 24
    return new Date(utcMidnight.getTime() + offsetHours * 3600000)
}

async function fetchSince(since) {
    const rows = []
    let lastId = 0
    while (rows.length < MAX_ROWS) {
        const { data, error } = await getSupabaseAdmin()
            .from('site_events')
            .select(STAT_COLUMNS)
            .gte('created_at', since.toISOString())
            .in('type', STAT_TYPES)
            .eq('is_admin', false)
            .gt('id', lastId)
            .order('id', { ascending: true })
            .limit(PAGE)
        if (error) throw new Error(error.message)
        rows.push(...data)
        if (data.length < PAGE) break
        lastId = data[data.length - 1].id
    }
    return rows
}

function hostOf(url) {
    try { return new URL(url).hostname.toLowerCase().replace(/^www\./, '') } catch { return null }
}

// Adds one to a tally that also remembers how many different people it covers
function tally(map, key, who) {
    let entry = map.get(key)
    if (!entry) map.set(key, (entry = { count: 0, people: new Set() }))
    entry.count++
    entry.people.add(who)
}

const top = (map, n) => [...map.entries()]
    .map(([label, { count, people }]) => ({ label, count, people: people.size }))
    .sort((a, b) => b.people - a.people || b.count - a.count)
    .slice(0, n)

// `days` = 1 means today (since midnight in New York)
export async function visitorStats(days = 7, { showRobots = false } = {}) {
    days = Math.min(Math.max(1, Number(days) || 7), 365)
    const since = nyMidnight(days - 1)
    const events = markRobots(await fetchSince(since))

    const people = new Set()
    const robots = new Set()
    const robotReasons = new Map()
    const byDay = new Map()
    const pages = new Map()
    const searches = new Map()
    const referrers = new Map()
    const countries = new Map()
    let views = 0, robotViews = 0, searchCount = 0, comments = 0, signups = 0

    // Over a month, the chart goes by week (starting Sunday) so it stays short
    const weekly = days > 31
    const bucket = (day) => {
        if (!weekly) return day
        const d = new Date(`${day}T12:00:00Z`)
        d.setUTCDate(d.getUTCDate() - d.getUTCDay())
        return d.toISOString().slice(0, 10)
    }
    for (let i = 0; i < days; i++) {
        const key = bucket(nyDay(Date.now() - (days - 1 - i) * 86400000))
        if (!byDay.has(key)) byDay.set(key, { count: 0, people: new Set() })
    }

    for (const e of events) {
        const who = e.visitor_id || `ip:${e.ip}`
        if (e.type === 'page_view' && e.robot) {
            robotViews++
            robots.add(who)
            tally(robotReasons, e.robot, who)
            if (!showRobots) continue
        } else if (e.robot && !showRobots && READER_TYPES.has(e.type)) continue

        if (e.type === 'comment') { comments++; continue }
        if (e.type === 'subscribe') { signups++; continue }
        if (e.type === 'search') {
            searchCount++
            if (e.query) tally(searches, e.query.trim().toLowerCase(), who)
            continue
        }
        // page_view
        views++
        people.add(who)
        tally(byDay, bucket(nyDay(e.created_at)), who)
        tally(pages, (e.path || '/').split('?')[0], who)
        tally(countries, e.country || '', who)
        const host = hostOf(e.referrer)
        if (host) tally(referrers, host, who)
    }

    return {
        days,
        since: since.toISOString(),
        views,
        people: people.size,
        searches: searchCount,
        comments,
        signups,
        robots: { views: robotViews, visitors: robots.size, reasons: top(robotReasons, 6), shown: showRobots },
        weekly,
        byDay: [...byDay.entries()].map(([day, { count, people }]) => ({ day, count, people: people.size })),
        pages: top(pages, 15),
        searchTerms: top(searches, 12),
        referrers: top(referrers, 12),
        countries: top(countries, 12),
    }
}

// The activity log, newest first. `before` is the time of the last row already shown.
export async function siteEvents({ kind = '', visitorId = '', before = null, showRobots = false, limit = 100 } = {}) {
    const types = EVENT_KINDS[kind] || null
    limit = Math.min(Math.max(1, Number(limit) || 100), 300)
    const batch = 250
    const shown = []
    let cursor = before
    let more = true

    for (let round = 0; round < 8 && shown.length < limit && more; round++) {
        let q = getSupabaseAdmin()
            .from('site_events')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(batch)
        if (types) q = q.in('type', types)
        if (visitorId) q = q.eq('visitor_id', visitorId)
        if (cursor) q = q.lt('created_at', cursor)

        const { data, error } = await q
        if (error) throw new Error(error.message)
        more = data.length === batch
        if (data.length) cursor = data[data.length - 1].created_at

        for (const e of markRobots(data)) {
            if (e.robot && !showRobots && !visitorId && READER_TYPES.has(e.type) && !e.is_admin) continue
            shown.push(e)
            if (shown.length >= limit) {
                // stop at this row, so "Show older" carries on from exactly here
                cursor = e.created_at
                more = true
                break
            }
        }
    }

    return { events: shown, nextBefore: more ? cursor : null }
}
