'use client'

import { useEffect, useState } from 'react'
import { getSiteEvents } from './actions'
import { Choices, RefreshButton, RobotSwitch } from './ui'
import { pageName, siteName, place, device, nyDay, dayHeading, timeOf, plural } from './labels'

const KINDS = [
    { value: '', label: 'Everything' },
    { value: 'reading', label: 'Pages read' },
    { value: 'searches', label: 'Searches' },
    { value: 'comments', label: 'Comments' },
    { value: 'email', label: 'Emails & sign-ups' },
    { value: 'admin', label: 'Admin actions' },
]

// The short word at the start of each line. `mark` puts it in yellow: things worth noticing.
export const VERBS = {
    page_view: ['Read'],
    search: ['Searched'],
    search_click: ['Opened'],
    comment: ['Comment', true],
    comment_deleted: ['Deleted'],
    article_created: ['Published'],
    story_created: ['Added story'],
    daily_created: ['Set daf'],
    admin_login: ['Logged in'],
    admin_login_failed: ['Wrong password', true],
    admin_logout: ['Logged out'],
    subscribe: ['Signed up', true],
    unsubscribe: ['Unsubscribed'],
    newsletter_approved: ['Approved email'],
    newsletter_sent: ['Email sent'],
    newsletter_skipped: ['Skipped email'],
}

const Page = ({ path }) => path ? <a href={path} target="_blank" rel="noreferrer">{pageName(path)}</a> : null
const quote = (text, max = 140) => {
    const s = String(text || '').replace(/\s+/g, ' ').trim()
    return `“${s.length > max ? `${s.slice(0, max)}…` : s}”`
}

export function What({ e }) {
    const d = e.details || {}
    switch (e.type) {
        case 'page_view':
            return <><Page path={e.path} />{e.referrer && <span className="text-ink-soft"> · came from {siteName(e.referrer)}</span>}</>
        case 'search':
            return <>{quote(e.query)} <span className="text-ink-soft">· {d.results ? plural(d.results, 'result') : 'nothing found'}</span></>
        case 'search_click':
            return <><Page path={e.path} /> <span className="text-ink-soft">after searching {quote(e.query)}</span></>
        case 'comment':
            return <><b>{d.author}</b> wrote {quote(d.content)}{e.path && <> on <Page path={e.path} /></>}</>
        case 'comment_deleted':
            return <>A comment by <b>{d.comment?.author_name || 'someone'}</b>: {quote(d.comment?.content)}</>
        case 'article_created':
            return <a href={e.path} target="_blank" rel="noreferrer">{d.title || pageName(e.path)}</a>
        case 'story_created':
            return <a href={e.path} target="_blank" rel="noreferrer">{d.title}</a>
        case 'daily_created':
            return <>{d.masechta} {d.daf} for {d.date}</>
        case 'admin_login_failed':
            return <>Someone typed a wrong admin password</>
        case 'subscribe':
            return <>A new reader joined the mailing list{d.source && <span className="text-ink-soft"> · from {d.source}</span>}</>
        case 'unsubscribe':
            return <>A reader left the mailing list</>
        case 'newsletter_sent':
            return <>Article email went out to {plural(d.recipients || 0, 'subscriber')}</>
        case 'newsletter_approved':
        case 'newsletter_skipped':
            return e.path ? <a href={e.path}>See the email</a> : null
        default:
            return e.path ? <Page path={e.path} /> : null
    }
}

function LogRow({ e, onVisitor, focused }) {
    const [verb, mark] = VERBS[e.type] || [e.type]
    const where = place(e)
    const what = device(e.user_agent)
    return (
        <li className={`log-row ${e.robot ? 'is-robot' : ''}`}>
            <span className="meta tabular-nums">{timeOf(e.created_at)}</span>
            <div className="min-w-0 break-words">
                <span className={`tag ${mark ? 'tag-mark' : ''}`}>{verb}</span>{' '}
                <What e={e} />
                {e.robot && <div className="text-[0.9375rem]"><span className="tag">Robot</span> {e.robot}</div>}
            </div>
            <div className="log-who text-[0.9375rem] text-ink-soft">
                {e.is_admin
                    ? <span>You</span>
                    : <>
                        {where && <span>{where}</span>}
                        {what && <span>{where && ' · '}{what}</span>}
                        {e.visitor_id && !focused && (
                            <div>
                                <button type="button" className="underline text-ink min-h-[32px]" onClick={() => onVisitor(e.visitor_id)}>
                                    Everything this visitor did
                                </button>
                            </div>
                        )}
                    </>}
            </div>
        </li>
    )
}

// "today", "yesterday" or "on Thursday, December 18"
function seenOn(value) {
    const h = dayHeading(nyDay(value))
    return h === 'Today' || h === 'Yesterday' ? h.toLowerCase() : `on ${h}`
}

function VisitorSummary({ events, onClear }) {
    const oldest = events[events.length - 1]
    const newest = events[0]
    const pages = events.filter(e => e.type === 'page_view').length
    const cameFrom = [...events].reverse().find(e => e.referrer)
    const robot = events.find(e => e.robot)?.robot
    return (
        <div className="today-panel md:grid-cols-[minmax(0,1fr)_auto] items-start">
            <div className="grid gap-1">
                <p className="font-display text-[1.5rem] leading-tight">One visitor{newest && place(newest) ? ` from ${place(newest)}` : ''}</p>
                {newest && (
                    <p>
                        {plural(pages, 'page')} read
                        {oldest && <> · first seen {seenOn(oldest.created_at)} at {timeOf(oldest.created_at)}</>}
                        {device(newest.user_agent) && <> · {device(newest.user_agent)}</>}
                        {cameFrom && <> · came from {siteName(cameFrom.referrer)}</>}
                    </p>
                )}
                {robot && <p><b>Looks like a robot:</b> {robot}</p>}
            </div>
            <button type="button" className="btn !min-h-[44px]" onClick={onClear}>Show everyone</button>
        </div>
    )
}

export default function ActivityLog() {
    const [kind, setKind] = useState('')
    const [visitorId, setVisitorId] = useState('')
    const [showRobots, setShowRobots] = useState(false)
    const [events, setEvents] = useState([])
    const [nextBefore, setNextBefore] = useState(null)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [reload, setReload] = useState(0)

    useEffect(() => {
        let cancelled = false
        getSiteEvents({ kind, visitorId, showRobots }).then(r => {
            if (cancelled) return
            setError(r.error || '')
            setEvents(r.events || [])
            setNextBefore(r.nextBefore || null)
            setLoading(false)
        })
        return () => { cancelled = true }
    }, [kind, visitorId, showRobots, reload])

    const change = (fn) => (v) => { setLoading(true); fn(v) }
    // Show the whole visit, whatever filter was on
    const pickVisitor = (id) => {
        setLoading(true)
        setKind('')
        setVisitorId(id)
        window.scrollTo({ top: 0 })
    }

    async function loadOlder() {
        setLoadingMore(true)
        const r = await getSiteEvents({ kind, visitorId, showRobots, before: nextBefore })
        setLoadingMore(false)
        if (r.error) return setError(r.error)
        setEvents(list => [...list, ...r.events])
        setNextBefore(r.nextBefore || null)
    }

    // Group the lines under a heading for each day
    const days = []
    for (const e of events) {
        const day = nyDay(e.created_at)
        if (days.at(-1)?.day !== day) days.push({ day, events: [] })
        days.at(-1).events.push(e)
    }

    return (
        <div className="grid gap-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <Choices label="Show" options={KINDS} value={kind} onChange={change(setKind)} />
                <div className="flex flex-wrap items-center gap-4 sm:ml-auto">
                    {!visitorId && <RobotSwitch checked={showRobots} onChange={change(setShowRobots)} />}
                    <RefreshButton loading={loading} onClick={() => { setLoading(true); setReload(n => n + 1) }} />
                </div>
            </div>

            {visitorId && !loading && <VisitorSummary events={events} onClear={() => change(setVisitorId)('')} />}

            {error && <p role="alert" className="p-4 border-2 border-ink rounded-[4px] bg-paper-sunk">{error} Try Refresh in a minute.</p>}

            <div className={`grid gap-8 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
                {!loading && !error && events.length === 0 && (
                    <p className="note">Nothing here yet. Try “Everything”, or tick “Count robots too”.</p>
                )}
                {days.map(({ day, events }) => (
                    <section key={day}>
                        <h2 className="sec-head !mb-1 text-[1.35rem] leading-tight">
                            <span className="hl">{dayHeading(day)}</span>
                            <span className="meta">{plural(events.length, 'entry', 'entries')}</span>
                        </h2>
                        <ol>
                            {events.map(e => <LogRow key={e.id} e={e} focused={Boolean(visitorId)} onVisitor={pickVisitor} />)}
                        </ol>
                    </section>
                ))}
                {nextBefore && !loading && (
                    <div>
                        <button type="button" className="btn-quiet" onClick={loadOlder} disabled={loadingMore}>
                            {loadingMore ? 'Loading…' : 'Show older'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}
