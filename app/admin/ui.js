'use client'
// Small pieces shared by the admin screens, in the site's own look (see DESIGN.md).

import Link from 'next/link'
import { RefreshCw } from 'lucide-react'

// The result of saving a form: yellow when it worked, an ink-bordered box when it didn't
export function Message({ state }) {
    const text = state?.error || state?.success
    if (!text) return null
    if (state.error) {
        return (
            <div role="alert" className="p-4 border-2 border-ink rounded-[4px] bg-paper-sunk text-ui">
                <b>That didn&apos;t work.</b> {text}
            </div>
        )
    }
    return (
        <div role="status" className="today-panel !gap-1 text-ui">
            <b>{text}</b>
            {state.path && <Link href={state.path} target="_blank">Open it on the site</Link>}
        </div>
    )
}

// A row of choices where one is picked (date ranges, log filters)
export function Choices({ label, options, value, onChange }) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {options.map(o => (
                <button key={o.value} type="button" className="chip !min-h-[40px]" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
                    {o.label}
                </button>
            ))}
        </div>
    )
}

export function RobotSwitch({ checked, onChange }) {
    return (
        <label className="inline-flex items-center gap-2 min-h-[40px] text-ui cursor-pointer">
            <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="w-5 h-5 accent-[var(--ink)]" />
            Count robots too
        </label>
    )
}

export function RefreshButton({ loading, onClick }) {
    return (
        <button type="button" onClick={onClick} disabled={loading} className="btn-quiet !min-h-[40px] disabled:opacity-60">
            <RefreshCw aria-hidden className={`w-4 h-4 ${loading ? 'motion-safe:animate-spin' : ''}`} />
            {loading ? 'Loading' : 'Refresh'}
        </button>
    )
}

// A section title with the highlighter stroke, over one rule
export function Section({ title, aside, children, className = '' }) {
    return (
        <section className={className}>
            <div className="sec-head !mb-4">
                <h2 className="text-[1.5rem] leading-tight"><span className="hl">{title}</span></h2>
                {aside}
            </div>
            {children}
        </section>
    )
}

export function Field({ label, hint, children }) {
    return (
        <label className="grid gap-1.5">
            <span className="font-semibold text-ui">{label}</span>
            {children}
            {hint && <span className="note !text-[0.9375rem]">{hint}</span>}
        </label>
    )
}
