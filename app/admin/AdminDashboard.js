'use client'

import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import { LogOut } from 'lucide-react'
import { createArticle, createStory, createDailyDiscussion, logout } from './actions'
import Visitors from './Visitors'
import ActivityLog from './ActivityLog'
import MailingList from './MailingList'
import { Field, Message } from './ui'

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

// The tabs, in two groups: things to look at, and things to add
const GROUPS = [
    {
        label: 'See',
        tabs: [
            { id: 'visitors', label: 'Visitors', title: 'Who visited' },
            { id: 'activity', label: 'Activity log', title: 'Activity log' },
            { id: 'mailing', label: 'Mailing list', title: 'Mailing list' },
        ],
    },
    {
        label: 'Add',
        tabs: [
            { id: 'article', label: 'Add article', title: 'Publish an article' },
            { id: 'story', label: 'Add story', title: 'Add a Gemara story' },
            { id: 'daily', label: "Today's daf", title: "Set today's daf" },
        ],
    },
]
const TABS = GROUPS.flatMap(g => g.tabs)

// Submit via onSubmit rather than <form action> so React doesn't auto-reset
// the form (and lose a long article) when the action returns an error.
const submitWith = (action) => (e) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(() => action(formData))
}

function ArticleForm() {
    const [state, action, pending] = useActionState(createArticle, {})
    const [standalone, setStandalone] = useState(false) // "Beyond the Daf": an article that isn't on a daf
    const form = useRef(null)
    useEffect(() => { if (state?.success) form.current?.reset() }, [state])

    return (
        <div className="grid gap-5 max-w-3xl">
            <Message state={state} />
            <form ref={form} onSubmit={submitWith(action)} onReset={() => setStandalone(false)} className="index-card p-5 md:p-7 grid gap-5">
                <label className="flex items-start gap-3 text-ui cursor-pointer">
                    <input type="checkbox" name="standalone" checked={standalone} onChange={e => setStandalone(e.target.checked)} className="w-5 h-5 mt-0.5 accent-[var(--ink)]" />
                    <span><b>Beyond the Daf</b>: not on a daf (a tribute, interview or other writing)</span>
                </label>
                {!standalone && (
                    <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                        <Field label="Masechta"><input type="text" name="masechta" className="field" placeholder="Pesachim" required /></Field>
                        <Field label="Daf"><input type="number" name="daf" min="2" className="field" placeholder="100" required /></Field>
                        <Field label="Through daf" hint="Only if it covers more than one"><input type="number" name="daf_end" min="2" className="field" placeholder="102" /></Field>
                    </div>
                )}
                <Field label="Title"><input type="text" name="title" className="field" required /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Date it was published"><input type="date" name="published_at" defaultValue={today()} className="field" /></Field>
                    <Field label="Picture" hint="Optional. A photo under 8 MB.">
                        <input type="file" name="image" accept="image/*" className="field !py-3 file:mr-3 file:px-3 file:py-1 file:border-2 file:border-ink file:rounded-[2px] file:bg-transparent file:text-ink file:font-semibold file:cursor-pointer" />
                    </Field>
                </div>
                <Field label="Summary" hint="One or two sentences. Google shows this under the title."><textarea name="summary" className="field !min-h-[5.5rem]" required /></Field>
                <Field label="Article text"><textarea name="content" className="field !min-h-[18rem] text-read" required /></Field>
                <Field label="Tags" hint="Separate with commas, e.g. Shabbos, Kibbud Av"><input type="text" name="tags" className="field" /></Field>
                <div><button type="submit" disabled={pending} className="btn">{pending ? 'Publishing…' : 'Publish article'}</button></div>
            </form>
        </div>
    )
}

// Most stories come from the story pipeline; this is for adding one by hand
function StoryForm() {
    const [state, action, pending] = useActionState(createStory, {})
    const form = useRef(null)
    useEffect(() => { if (state?.success) form.current?.reset() }, [state])

    return (
        <div className="grid gap-5 max-w-3xl">
            <Message state={state} />
            <form ref={form} onSubmit={submitWith(action)} className="index-card p-5 md:p-7 grid gap-5">
                <p className="note">The story lights up inside its article and gets its own page for Google. Copy the story text exactly from the article so it marks the right spot.</p>
                <Field label="Link to the article" hint="Open the article on the site and copy the address bar.">
                    <input type="url" name="article_url" className="field" placeholder="https://dafyomiinsights.com/daf/bava-metzia/59/…" required />
                </Field>
                <Field label="Name of the story"><input type="text" name="title" className="field" placeholder="The Oven of Achnai" required /></Field>
                <Field label="Summary" hint="One or two sentences, shown on Google."><textarea name="summary" maxLength={300} className="field !min-h-[5.5rem]" required /></Field>
                <Field label="Story text"><textarea name="content" className="field !min-h-[12rem] text-read" required /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="People in the story" hint="Separate with commas"><input type="text" name="people" className="field" placeholder="Rabbi Eliezer, Rabbi Yehoshua" /></Field>
                    <Field label="Tags" hint="Separate with commas"><input type="text" name="tags" className="field" placeholder="Machlokes, Truth" /></Field>
                </div>
                <div><button type="submit" disabled={pending} className="btn">{pending ? 'Publishing…' : 'Publish story'}</button></div>
            </form>
        </div>
    )
}

function DailyForm() {
    const [state, action, pending] = useActionState(createDailyDiscussion, {})
    return (
        <div className="grid gap-5 max-w-2xl">
            <Message state={state} />
            <form onSubmit={submitWith(action)} className="index-card p-5 md:p-7 grid gap-5">
                <p className="note">Opens a discussion page for one day&apos;s daf.</p>
                <Field label="Date"><input type="date" name="date" defaultValue={today()} className="field" required /></Field>
                <div className="grid gap-4 grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <Field label="Masechta"><input type="text" name="masechta" className="field" placeholder="Bava Basra" required /></Field>
                    <Field label="Daf"><input type="number" name="daf" className="field" placeholder="22" required /></Field>
                </div>
                <Field label="What it's about" hint="Optional"><textarea name="topic_summary" className="field" placeholder="The case of the stolen ox…" /></Field>
                <div><button type="submit" disabled={pending} className="btn">{pending ? 'Saving…' : "Set today's daf"}</button></div>
            </form>
        </div>
    )
}

export default function AdminDashboard() {
    const [tab, setTab] = useState('visitors')

    // Remember the open tab in the address (#activity), so reloading keeps your place
    useEffect(() => {
        const fromHash = () => {
            const id = window.location.hash.slice(1)
            if (TABS.some(t => t.id === id)) setTab(id)
        }
        fromHash()
        window.addEventListener('hashchange', fromHash)
        return () => window.removeEventListener('hashchange', fromHash)
    }, [])

    const open = (id) => {
        setTab(id)
        history.replaceState(null, '', `#${id}`)
    }
    const current = TABS.find(t => t.id === tab)

    return (
        <div className="grid gap-6 md:gap-8">
            {/* One line of plain links, like the site's own menu: the open one is highlighted */}
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-rule pb-1">
                <nav aria-label="Admin sections" className="flex flex-wrap items-center -ml-2">
                    {GROUPS.map((g, i) => (
                        <div key={g.label} role="group" aria-label={g.label} className="flex flex-wrap items-center">
                            {i > 0 && <span aria-hidden className="text-rule-hard opacity-40 px-2">|</span>}
                            {g.tabs.map(t => (
                                <button key={t.id} type="button" className="nav-a" aria-current={tab === t.id ? 'page' : undefined} onClick={() => open(t.id)}>{t.label}</button>
                            ))}
                        </div>
                    ))}
                </nav>
                <form action={logout}>
                    <button type="submit" className="tap gap-1.5 text-ink-soft underline hover:text-ink"><LogOut aria-hidden className="w-4 h-4" /> Log out</button>
                </form>
            </div>

            {/* The Visitors tab has its own front-page masthead */}
            {tab !== 'visitors' && <h1 className="text-[clamp(2rem,4.5vw,3rem)] leading-none"><span className="hl">{current.title}</span></h1>}

            {tab === 'visitors' && <Visitors onShowVisitorLog={() => open('activity')} />}
            {tab === 'activity' && <ActivityLog />}
            {tab === 'mailing' && <MailingList />}
            {tab === 'article' && <ArticleForm />}
            {tab === 'story' && <StoryForm />}
            {tab === 'daily' && <DailyForm />}
        </div>
    )
}
