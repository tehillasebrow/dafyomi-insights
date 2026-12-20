'use client'

import { useActionState } from 'react'
import { approveSend, skipSend } from '@/app/lib/newsletterActions'
import { Message } from '../../ui'

export default function ApprovePanel({ id, subscribers }) {
    const [approveState, approveAction, approving] = useActionState(approveSend, {})
    const [skipState, skipAction, skipping] = useActionState(skipSend, {})
    const state = approveState?.error || approveState?.success ? approveState : skipState
    const done = Boolean(approveState?.success || skipState?.success)
    const busy = approving || skipping

    return (
        <div className="grid gap-3 mt-2">
            <Message state={state} />
            {!done && (
                <div className="flex flex-wrap gap-3">
                    <form action={approveAction}>
                        <input type="hidden" name="id" value={id} />
                        <button type="submit" disabled={busy} className="btn">
                            {approving ? 'Sending…' : `Approve and send to ${subscribers} subscriber${subscribers === 1 ? '' : 's'}`}
                        </button>
                    </form>
                    <form action={skipAction}>
                        <input type="hidden" name="id" value={id} />
                        <button type="submit" disabled={busy} className="btn-quiet !min-h-[48px] disabled:opacity-60">
                            {skipping ? 'Skipping…' : "Don't email this one"}
                        </button>
                    </form>
                </div>
            )}
        </div>
    )
}
