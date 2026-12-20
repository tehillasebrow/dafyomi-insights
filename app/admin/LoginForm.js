'use client'

import { useActionState } from 'react'
import { login } from './actions'

export default function LoginForm() {
    const [state, formAction, pending] = useActionState(login, { error: null })

    return (
        <form action={formAction} className="index-card p-5 md:p-7 grid gap-5">
            {state?.error && (
                <p role="alert" className="p-3 border-2 border-ink rounded-[4px] bg-paper-sunk text-ui"><b>{state.error}.</b> Check it and try again.</p>
            )}
            <label className="grid gap-1.5">
                <span className="font-semibold text-ui">Access code</span>
                <input type="password" name="password" autoComplete="current-password" className="field" required autoFocus />
            </label>
            <div><button type="submit" disabled={pending} className="btn">{pending ? 'Checking…' : 'Log in'}</button></div>
        </form>
    )
}
