'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { trackPageView } from '@/app/lib/track'

// How long a page has to be open, and on screen, before it counts as a view.
// Scrapers that load a page and leave at once never reach it; a reader always does.
const COUNT_AFTER_MS = 1500

// Logs a page_view on first load and on every client-side navigation.
export default function Analytics() {
    const pathname = usePathname()
    // The outside site that sent this visit. Only the first counted page carries it.
    const referrerRef = useRef(undefined)

    useEffect(() => {
        const path = pathname + window.location.search

        if (referrerRef.current === undefined) {
            referrerRef.current = null
            try {
                if (document.referrer && new URL(document.referrer).host !== window.location.host) referrerRef.current = document.referrer
            } catch {}
        }

        let timer
        const send = () => {
            const referrer = referrerRef.current
            referrerRef.current = null
            trackPageView({ path, referrer, automated: navigator.webdriver === true }).catch(() => {})
        }
        // A tab opened in the background starts counting when it's first shown
        const start = () => {
            if (document.visibilityState !== 'visible') return
            document.removeEventListener('visibilitychange', start)
            timer = setTimeout(send, COUNT_AFTER_MS)
        }
        document.addEventListener('visibilitychange', start)
        start()

        // Leaving sooner cancels the view (this also stops React's dev double-run counting twice)
        return () => {
            clearTimeout(timer)
            document.removeEventListener('visibilitychange', start)
        }
    }, [pathname])

    return null
}
