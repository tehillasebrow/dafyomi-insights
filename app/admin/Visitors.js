'use client'

import { useEffect, useState } from 'react'
import { getVisitorStats } from './actions'
import { Choices, RefreshButton, RobotSwitch, Section } from './ui'
import { pageName, siteName, countryName, shortDay, monthDay, plural } from './labels'

const RANGES = [
    { value: 1, label: 'Today' },
    { value: 7, label: '7 days' },
    { value: 30, label: '30 days' },
    { value: 90, label: '90 days' },
]

function Tile({ value, label, lead }) {
    return (
        <div className={lead ? 'today-panel !gap-1 !p-4' : 'index-card p-4 grid gap-1'}>
            <div className="font-display text-[2.5rem] leading-none tabular-nums">{(value ?? 0).toLocaleString('en-US')}</div>
            <div className={lead ? 'font-semibold text-ui' : 'text-ui text-ink-soft'}>{label}</div>
        </div>
    )
}

// A ranked list; the highlighter behind each row shows its share of the top row
function TopList({ title, rows, name, href, empty, unit = 'person' }) {
    const max = Math.max(1, ...(rows || []).map(r => r.people))
    return (
        <Section title={title} className="index-card p-4 md:p-5">
            {!rows?.length
                ? <p className="note">{empty}</p>
                : (
                    <ol className="grid gap-1">
                        {rows.map(r => {
                            const label = name ? name(r.label) : r.label
                            const link = href?.(r.label)
                            return (
                                <li key={r.label} className="bar-row" style={{ '--len': `${(r.people / max) * 100}%` }}>
                                    <span className="truncate" title={r.label}>
                                        {link ? <a href={link} target="_blank" rel="noreferrer">{label}</a> : label}
                                    </span>
                                    <span className="tabular-nums text-ink-soft whitespace-nowrap" title={`${plural(r.count, 'time')}`}>{plural(r.people, unit, unit === 'person' ? 'people' : undefined)}</span>
                                </li>
                            )
                        })}
                    </ol>
                )}
        </Section>
    )
}

export default function Visitors({ onShowVisitorLog }) {
    const [days, setDays] = useState(7)
    const [showRobots, setShowRobots] = useState(false)
    const [stats, setStats] = useState(null)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)
    const [reload, setReload] = useState(0)

    useEffect(() => {
        let cancelled = false
        getVisitorStats(days, showRobots).then(r => {
            if (cancelled) return
            setError(r.error || '')
            if (r.stats) setStats(r.stats)
            setLoading(false)
        })
        return () => { cancelled = true }
    }, [days, showRobots, reload])

    const change = (fn) => (v) => { setLoading(true); fn(v) }
    const maxDay = Math.max(1, ...(stats?.byDay || []).map(d => d.count))
    const robots = stats?.robots

    return (
        <div className="grid gap-8">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <Choices label="Time period" options={RANGES} value={days} onChange={change(setDays)} />
                <div className="flex flex-wrap items-center gap-4 sm:ml-auto">
                    <RobotSwitch checked={showRobots} onChange={change(setShowRobots)} />
                    <RefreshButton loading={loading} onClick={() => { setLoading(true); setReload(n => n + 1) }} />
                </div>
            </div>

            {error && <p role="alert" className="p-4 border-2 border-ink rounded-[4px] bg-paper-sunk">{error} Try Refresh in a minute.</p>}
            {!stats && !error && <p className="note">Counting visitors…</p>}

            {stats && (
                <div className={`grid gap-8 transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
                    <div className="grid gap-3">
                        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                            <Tile lead value={stats.people} label={stats.people === 1 ? 'person read the site' : 'people read the site'} />
                            <Tile value={stats.views} label="pages read" />
                            <Tile value={stats.searches} label={stats.searches === 1 ? 'search' : 'searches'} />
                            <Tile value={stats.comments} label={stats.comments === 1 ? 'comment' : 'comments'} />
                            <Tile value={stats.signups} label={stats.signups === 1 ? 'email sign-up' : 'email sign-ups'} />
                        </div>
                        {robots?.views > 0 && (
                            <details className="note">
                                <summary className="cursor-pointer min-h-[44px] flex items-center">
                                    {robots.shown
                                        ? <>These numbers include {plural(robots.views, 'page')} opened by {plural(robots.visitors, 'robot')}.</>
                                        : <>Not counted: {plural(robots.views, 'page')} opened by {plural(robots.visitors, 'robot')}. Why?</>}
                                </summary>
                                <div className="grid gap-2 pb-2 max-w-[68ch]">
                                    <p>Programs that copy websites open pages too. They aren&apos;t blocked, so Google and ChatGPT can still find the site; they are only left out of these numbers. How they were spotted:</p>
                                    <ul className="list-disc pl-6">
                                        {robots.reasons.map(r => <li key={r.label}>{r.label}: {plural(r.count, 'page')}</li>)}
                                    </ul>
                                    <p>To see them, tick <b>Count robots too</b>, or open the Activity log and tick it there.</p>
                                </div>
                            </details>
                        )}
                    </div>

                    <Section title={stats.weekly ? 'Readers each week' : 'Readers each day'}>
                        <ol className="grid gap-1.5">
                            {stats.byDay.map(d => (
                                <li key={d.day} className="grid grid-cols-[6.5rem_minmax(0,1fr)] sm:grid-cols-[8rem_minmax(0,1fr)] items-center gap-3">
                                    <span className="text-ui text-ink-soft whitespace-nowrap">{stats.weekly ? `Week of ${monthDay(d.day)}` : shortDay(d.day)}</span>
                                    <span className="bar-row !min-h-[36px]" style={{ '--len': `${(d.count / maxDay) * 100}%` }}>
                                        <span className="tabular-nums">{d.people ? plural(d.people, 'person', 'people') : <span className="text-ink-faint">No one</span>}</span>
                                        <span className="tabular-nums text-ink-soft">{d.count ? plural(d.count, 'page') : ''}</span>
                                    </span>
                                </li>
                            ))}
                        </ol>
                    </Section>

                    <div className="grid gap-5 lg:grid-cols-2">
                        <TopList title="Most-read pages" rows={stats.pages} name={pageName} href={p => p} empty="No pages read in this time." />
                        <TopList title="How people found the site" rows={stats.referrers} name={siteName} empty="Everyone typed the address or used a bookmark." />
                        <TopList title="What people searched for" rows={stats.searchTerms} empty="No one used the search box in this time." />
                        <TopList title="Countries" rows={stats.countries} name={countryName} empty="No visitors in this time." />
                    </div>

                    <p className="note">
                        A person is one browser: the same reader on a phone and a computer counts twice.
                        {' '}<button type="button" className="underline" onClick={onShowVisitorLog}>See each visit in the Activity log</button>.
                    </p>
                </div>
            )}
        </div>
    )
}
