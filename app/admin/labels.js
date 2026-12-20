// Plain-English names for what the visitor log stores: pages, sites, countries, devices.

const ZONE = 'America/New_York'

const words = (slug) => decodeURIComponent(String(slug || ''))
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
    .trim()

// "/daf/pesachim/45/the-oven" -> "Pesachim 45: The Oven"
export function pageName(path) {
    const clean = String(path || '/').split(/[?#]/)[0].replace(/\/+$/, '') || '/'
    if (clean === '/') return 'Home page'
    const parts = clean.split('/').filter(Boolean)
    try {
        const [first, a, b, c] = parts
        switch (first) {
            case 'daf':
                if (c) return `${words(a)} ${b}: ${words(c)}`
                if (b) return `${words(a)} ${b}`
                return `Masechta ${words(a)}`
            case 'masechtos': return a ? `Masechta ${words(a)}` : 'Masechtos'
            case 'beyond-the-daf': return a ? `Beyond the Daf: ${words(a)}` : 'Beyond the Daf'
            case 'stories': return a ? `Story: ${words(a)}` : 'Gemara stories'
            case 'topics': return a ? `Topic: ${words(b || a)}` : 'Topics'
            case 'people': return a ? `Person: ${words(a)}` : 'Stories by person'
            case 'daily': return a ? `Today's daf (${a})` : "Today's daf"
            case 'articles': return 'Articles'
            case 'calendar': return 'Calendar'
            case 'contact': return 'About & contact'
            case 'unsubscribe': return 'Unsubscribe page'
        }
    } catch {}
    return clean
}

// First match wins, so Gmail comes before Google
const SITES = [
    [/^mail\.google\.com$/, 'Gmail (your emails)'],
    [/(^|\.)google\./, 'Google'],
    [/(^|\.)bing\.com$/, 'Bing'],
    [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
    [/(^|\.)yahoo\.com$/, 'Yahoo'],
    [/(^|\.)(chatgpt\.com|openai\.com)$/, 'ChatGPT'],
    [/(^|\.)perplexity\.ai$/, 'Perplexity'],
    [/(^|\.)claude\.ai$/, 'Claude'],
    [/(^|\.)(facebook\.com|fb\.com)$/, 'Facebook'],
    [/^t\.co$|(^|\.)(x|twitter)\.com$/, 'X (Twitter)'],
    [/(^|\.)whatsapp\.(com|net)$/, 'WhatsApp'],
    [/(^|\.)(outlook\.live\.com|outlook\.office\.com)$/, 'Outlook (your emails)'],
    [/(^|\.)linkedin\.com$/, 'LinkedIn'],
    [/(^|\.)reddit\.com$/, 'Reddit'],
    [/(^|\.)theyeshivaworld\.com$/, 'Yeshiva World'],
    [/(^|\.)5tjt\.com$/, 'The Jewish Home'],
]

// "www.google.com" or "https://www.google.com/" -> "Google"
export function siteName(hostOrUrl) {
    let host = String(hostOrUrl || '')
    try { if (/^https?:/.test(host)) host = new URL(host).hostname } catch {}
    host = host.toLowerCase().replace(/^www\./, '')
    const known = SITES.find(([re]) => re.test(host))
    return known ? known[1] : host
}

let regionNames
export function countryName(code) {
    if (!code) return 'Unknown'
    try {
        regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' })
        return regionNames.of(code) || code
    } catch {
        return code
    }
}

export function place(e) {
    const country = e.country ? (e.country === 'US' ? 'US' : countryName(e.country)) : ''
    return [e.city, country].filter(Boolean).join(', ')
}

export function device(ua = '') {
    if (!ua) return ''
    const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung'
        : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'a browser'
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
        : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : ''
    return os ? `${browser} on ${os}` : browser
}

const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
export const nyDay = (date) => dayKey.format(new Date(date))

// "Today", "Yesterday", or "Thursday, December 18"
export function dayHeading(day) {
    const today = nyDay(Date.now())
    const yesterday = nyDay(Date.now() - 86400000)
    if (day === today) return 'Today'
    if (day === yesterday) return 'Yesterday'
    const d = new Date(`${day}T12:00:00Z`)
    const sameYear = day.slice(0, 4) === today.slice(0, 4)
    return d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}

// "Sun Dec 20", for the chart
export function shortDay(day) {
    if (day === nyDay(Date.now())) return 'Today'
    return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
}

// "Dec 14"
export const monthDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })

export const timeOf = (value) => new Date(value).toLocaleTimeString('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' })

export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
