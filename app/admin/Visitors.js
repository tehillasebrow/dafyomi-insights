'use client'
// The Visitors tab, set as a newspaper front page: "The Reader Count". The headline
// is the day's story in one sentence; the numbers run as a ledger beside it, and
// the lists below as columns with dotted leaders.

import { useEffect, useState } from 'react'
import { getVisitorStats, getSiteEvents } from './actions'
import { Choices, RefreshButton, RobotSwitch } from './ui'
import { What, VERBS } from './ActivityLog'
import { pageName, siteName, countryName, shortDay, monthDay, timeOf, place, plural } from './labels'

const RANGES = [
    { value: 1, label: 'Today' },
    { value: 7, label: '7 days' },
    { value: 30, label: '30 days' },
    { value: 90, label: '90 days' },
]
const PERIOD = { 1: 'today', 7: 'in the last 7 days', 30: 'in the last 30 days', 90: 'in the last 90 days' }

const longDate = () => new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

// A column of the front page: a title over a double rule, then name ..... number rows
function Column({ title, rows, name, href, empty }) {
    return (
        <section className="count-col">
            <h2 className="count-col-title">{title}</h2>
            {!rows?.length
                ? <p className="note">{empty}</p>
                : (
                    <ol>
                        {rows.map(r => {
                            const label = name ? name(r.label) : r.label
                            const link = href?.(r.label)
                            return (
                                <li key={r.label} className="ledger-row">
                                    <span className="min-w-0 truncate" title={r.label}>{link ? <a href={link} target="_blank" rel="noreferrer">{label}</a> : label}</span>
                                    <span className="ledger-dots" aria-hidden />
                                    <b className="tabular-nums" title={`${plural(r.people, 'person', 'people')}, ${plural(r.count, 'time')}`}>{r.people}</b>
                                </li>
                            )
                        })}
                    </ol>
                )}
        </section>
    )
}

function LateNews({ events, onOpenLog }) {
    return (
        <section className="count-col">
            <h2 className="count-col-title">Late news</h2>
            {!events?.length && <p className="note">Nothing yet today.</p>}
            <ol className="grid gap-2.5">
                {events?.map(e => {
                    const [verb, mark] = VERBS[e.type] || [e.type]
                    const where = e.is_admin ? 'you' : place(e)
                    return (
                        <li key={e.id} className={mark ? 'bg-mark px-1.5 -mx-1.5' : ''}>
                            <b>{timeOf(e.created_at)}.</b> {verb}: <What e={e} />
                            {where && <span className="text-ink-soft"> · {where}</span>}
                        </li>
                    )
                })}
            </ol>
            <button type="button" className="underline font-semibold text-left min-h-[44px]" onClick={onOpenLog}>The full activity log</button>
        </section>
    )
}

// The day's story in one sentence, from the numbers
function Headline({ stats }) {
    const when = PERIOD[stats.days] || `in the last ${stats.days} days`
    if (!stats.people) return <><span className="hl">No one has read the site {when} yet.</span></>
    const top = stats.referrers[0]
    return (
        <>
            <span className="hl">{plural(stats.people, 'person', 'people')} read the site {when}.</span>{' '}
            {top ? `Most found it on ${siteName(top.label).replace(/ \(your emails\)$/, '')}.` : 'Most typed the address themselves.'}
        </>
    )
}

function Story({ stats }) {
    const top = stats.pages[0]
    const parts = [`Between them they read ${plural(stats.views, 'page')}.`]
    if (top) parts.push(`The most-read page was ${pageName(top.label)}.`)
    if (stats.signups) parts.push(`${plural(stats.signups, 'new reader')} joined the mailing list.`)
    if (stats.comments) parts.push(`${plural(stats.comments, 'comment was', 'comments were')} left.`)
    return <p className="text-lede max-w-[46ch]">{parts.join(' ')}</p>
}

function WeekChart({ stats }) {
    const max = Math.max(1, ...stats.byDay.map(d => d.people))
    const many = stats.byDay.length > 14
    return (
        <section className="count-chart-wrap">
            <h2 className="count-col-title !border-b-0">{stats.weekly ? 'Readers each week' : 'Readers each day'}</h2>
            <ol className="count-chart">
                {stats.byDay.map((d, i) => {
                    const isToday = !stats.weekly && i === stats.byDay.length - 1
                    const label = stats.weekly ? monthDay(d.day) : shortDay(d.day).split(' ')[0].replace('Sat', 'Shabbos')
                    const showLabel = !many || i % 5 === 0 || isToday
                    return (
                        <li key={d.day} className="count-bar" title={`${stats.weekly ? `Week of ${monthDay(d.day)}` : shortDay(d.day)}: ${plural(d.people, 'person', 'people')}, ${plural(d.count, 'page')}`}>
                            {!many && <b className="tabular-nums">{d.people}</b>}
                            <span className={isToday ? 'is-today' : ''} style={{ height: `${Math.max(1, (d.people / max) * 78)}%` }} />
                            <span className={`count-bar-label ${isToday ? 'font-bold' : ''}`}>{showLabel ? (isToday ? 'Today' : label) : ''}</span>
                        </li>
                    )
                })}
            </ol>
        </section>
    )
}

export default function Visitors({ onShowVisitorLog }) {
    const [days, setDays] = useState(1)
    const [showRobots, setShowRobots] = useState(false)
    const [stats, setStats] = useState(null)
    const [recent, setRecent] = useState(null)
    const [week, setWeek] = useState(null) // on the Today edition, the chart still shows the week
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)
    const [reload, setReload] = useState(0)

    useEffect(() => {
        let cancelled = false
        Promise.all([
            getVisitorStats(days, showRobots),
            getSiteEvents({ showRobots }),
            days === 1 ? getVisitorStats(7, showRobots) : null,
        ]).then(([s, e, w]) => {
            if (cancelled) return
            setError(s.error || e.error || '')
            if (s.stats) setStats(s.stats)
            setWeek(w?.stats || null)
            if (e.events) setRecent(e.events.filter(x => x.type !== 'admin_login' && x.type !== 'admin_logout').slice(0, 6))
            setLoading(false)
        })
        return () => { cancelled = true }
    }, [days, showRobots, reload])

    const change = (fn) => (v) => { setLoading(true); fn(v) }
    const robots = stats?.robots

    return (
        <div className="grid gap-6">
            <header className="count-head">
                <p className="meta">{longDate()}</p>
                <h1 className="count-title">The Reader Count</h1>
                <p className="meta md:text-right">Daf Yomi Insights<br />For your eyes only</p>
            </header>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <Choices label="Edition" options={RANGES} value={days} onChange={change(setDays)} />
                <div className="flex flex-wrap items-center gap-4 sm:ml-auto">
                    <RobotSwitch checked={showRobots} onChange={change(setShowRobots)} />
                    <RefreshButton loading={loading} onClick={() => { setLoading(true); setReload(n => n + 1) }} />
                </div>
            </div>

            {error && <p role="alert" className="p-4 border-2 border-ink rounded-[4px] bg-paper-sunk">{error} Try Refresh in a minute.</p>}
            {!stats && !error && <p className="note">Counting visitors…</p>}

            {stats && (
                <div className={`grid gap-8 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
                    <div className="count-lead">
                        <div className="grid gap-4 content-start">
                            <h2 className="count-headline"><Headline stats={stats} /></h2>
                            <Story stats={stats} />
                            {robots?.views > 0 && (
                                <details className="note italic">
                                    <summary className="cursor-pointer min-h-[44px] flex items-center">
                                        {robots.shown
                                            ? <>These numbers include {plural(robots.views, 'page')} opened by {plural(robots.visitors, 'robot')}.</>
                                            : <>Not in these numbers: {plural(robots.views, 'page')} opened by {plural(robots.visitors, 'robot')}. Why?</>}
                                    </summary>
                                    <div className="grid gap-2 pb-2 max-w-[62ch] not-italic">
                                        <p>Programs that copy websites open pages too. They aren&apos;t blocked, so Google and ChatGPT can still find the site; they are only left out of these numbers. How they were spotted:</p>
                                        <ul className="list-disc pl-6">
                                            {robots.reasons.map(r => <li key={r.label}>{r.label}: {plural(r.count, 'page')}</li>)}
                                        </ul>
                                        <p>To see them, tick <b>Count robots too</b>.</p>
                                    </div>
                                </details>
                            )}
                        </div>
                        <dl className="count-ledger">
                            {[['Pages read', stats.views], ['Searches', stats.searches], ['Comments', stats.comments], ['Email sign-ups', stats.signups]].map(([label, value]) => (
                                <div key={label}>
                                    <dt>{label}</dt>
                                    <dd className="font-display text-[2.5rem] leading-none tabular-nums">{(value ?? 0).toLocaleString('en-US')}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>

                    <div className="count-cols">
                        <Column title="Most read" rows={stats.pages} name={pageName} href={p => p} empty="No pages read in this time." />
                        <Column title="How they found us" rows={stats.referrers} name={siteName} empty="Everyone typed the address or used a bookmark." />
                        <LateNews events={recent} onOpenLog={onShowVisitorLog} />
                    </div>

                    <div className="count-cols">
                        <Column title="What they searched for" rows={stats.searchTerms} empty="No one used the search box in this time." />
                        <Column title="Where they live" rows={stats.countries} name={countryName} empty="No visitors in this time." />
                        <section className="count-col">
                            <h2 className="count-col-title">How it&apos;s counted</h2>
                            <p className="note">Numbers are people: one browser is one person, so the same reader on a phone and a computer counts twice. A page counts once it has been open for a second and a half.</p>
                        </section>
                    </div>

                    {(week || stats).byDay.length > 1 && <WeekChart stats={week || stats} />}
                </div>
            )}
        </div>
    )
}
