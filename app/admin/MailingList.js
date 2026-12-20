'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { getNewsletterOverview } from '@/app/lib/newsletterActions'
import { articlePlace } from '@/app/lib/articles'
import { RefreshButton, Section } from './ui'

// [label, needs your attention]
const STATUS_LABELS = {
    pending: ['Needs your approval', true],
    approved: ['Approved, waiting to send'],
    sending: ['Sending'],
    sent: ['Sent'],
    skipped: ['Not emailed'],
}

const date = value => new Date(value).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' })

export default function MailingList() {
    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [reload, setReload] = useState(0)

    useEffect(() => {
        let cancelled = false
        getNewsletterOverview().then(result => {
            if (cancelled) return
            setData(result)
            setLoading(false)
        })
        return () => { cancelled = true }
    }, [reload])

    if (!data) return <p className="note">Loading the mailing list…</p>
    if (data.error) return <p role="alert" className="p-4 border-2 border-ink rounded-[4px] bg-paper-sunk">{data.error}</p>

    const waiting = data.sends.filter(s => s.status === 'pending').length

    return (
        <div className={`grid gap-8 max-w-4xl transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            <div className="flex flex-wrap items-stretch gap-3">
                <div className="today-panel !gap-1 !p-4 min-w-[11rem]">
                    <div className="font-display text-[2.5rem] leading-none tabular-nums">{data.subscribers.toLocaleString('en-US')}</div>
                    <div className="font-semibold text-ui">{data.subscribers === 1 ? 'subscriber' : 'subscribers'}</div>
                </div>
                {waiting > 0 && (
                    <div className="index-card p-4 grid gap-1 min-w-[11rem]">
                        <div className="font-display text-[2.5rem] leading-none tabular-nums">{waiting}</div>
                        <div className="text-ui text-ink-soft">{waiting === 1 ? 'email needs' : 'emails need'} your approval</div>
                    </div>
                )}
                <div className="ml-auto self-center">
                    <RefreshButton loading={loading} onClick={() => { setLoading(true); setReload(n => n + 1) }} />
                </div>
            </div>

            <Section title="Article emails">
                {data.sends.length === 0
                    ? <p className="note">None yet. When a new article is added, you&apos;ll get a preview email to approve.</p>
                    : (
                        <ol>
                            {data.sends.map(s => {
                                const [label, attention] = STATUS_LABELS[s.status] ?? [s.status]
                                return (
                                    <li key={s.id} className="log-row !grid-cols-[minmax(0,1fr)] md:!grid-cols-[13rem_minmax(0,1fr)_auto] items-baseline">
                                        <span><span className={`tag ${attention ? 'tag-mark' : ''}`}>{label}</span></span>
                                        <Link href={`/admin/newsletter/${s.id}`} className="font-semibold">
                                            {s.article ? `${s.article.title} (${articlePlace(s.article)})` : 'Deleted article'}
                                        </Link>
                                        <span className="meta whitespace-nowrap">
                                            {s.status === 'sent' ? `${date(s.sent_at)} · to ${s.recipient_count}` : date(s.created_at)}
                                        </span>
                                    </li>
                                )
                            })}
                        </ol>
                    )}
            </Section>

            <Section title="Recent sign-ups">
                {data.recent.length === 0
                    ? <p className="note">No one has signed up yet.</p>
                    : (
                        <ol>
                            {data.recent.map(s => (
                                <li key={s.id} className="log-row !grid-cols-[minmax(0,1fr)] sm:!grid-cols-[minmax(0,1fr)_auto] items-baseline">
                                    <span className={`break-all ${s.status === 'unsubscribed' ? 'line-through text-ink-faint' : ''}`}>
                                        {s.email}
                                        {s.status === 'unsubscribed' && <span className="sr-only"> (unsubscribed)</span>}
                                    </span>
                                    <span className="meta whitespace-nowrap">{s.source ? `${s.source} · ` : ''}{date(s.created_at)}</span>
                                </li>
                            ))}
                        </ol>
                    )}
            </Section>
        </div>
    )
}
