// lib/robots.js
// Spots robot visits in the visitor log, so the admin numbers count real readers.
// Nothing is blocked and nothing is deleted: robot visits are still logged, and the
// admin can show them again. Search engines that say who they are (Google, Bing,
// ChatGPT) are never logged at all (see BOT_RE in events.js), so they can't skew this.
//
// It works on rows already in site_events, so it also cleans up past days.

// Browsers that announce themselves as robots
export const ROBOT_AGENT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pingdom|uptime|curl|wget|python-requests|scrapy|httpclient|go-http|java\//i

// Cloud servers. People read from home, work or a phone; a visit from a rented
// server in a data centre is a program. These are the Tencent, Alibaba and Huawei
// clouds that sent most of the fake traffic in December 2026 (Singapore, China and
// Santa Clara hits that open one page and leave).
const CLOUD_RANGES = [
    // Tencent Cloud
    '43.128.0.0/10', '49.51.0.0/16', '101.32.0.0/14', '101.43.0.0/16', '119.28.0.0/15',
    '124.156.0.0/16', '129.226.0.0/16', '150.109.0.0/16', '162.62.0.0/16', '170.106.0.0/16',
    // Alibaba Cloud
    '8.128.0.0/10', '8.208.0.0/12', '47.74.0.0/15', '47.76.0.0/14', '47.80.0.0/13', '47.88.0.0/14',
    '47.235.0.0/16', '47.236.0.0/14', '47.240.0.0/14', '47.244.0.0/15', '47.246.0.0/16',
    '47.250.0.0/15', '47.252.0.0/15', '47.254.0.0/16',
    // Huawei Cloud (and its Petal search crawler)
    '110.238.0.0/16', '113.44.0.0/16', '114.119.128.0/18', '116.204.0.0/16', '119.8.0.0/16',
    '159.138.0.0/16',
].map(parseCidr)

// Sites robots pretend to come from. aocr.org is a radiology college that has never
// linked here: a ByteDance crawler fakes it as the referrer.
const FAKE_REFERRERS = ['aocr.org']

// Files only programs ask for
const ROBOT_PATH_RE = /\.(xml|txt|php|env|json|ini|bak|sql)(\?|$)|\/wp-|\/\.git/i

function ipToInt(ip) {
    const parts = String(ip).split('.')
    if (parts.length !== 4) return null
    let n = 0
    for (const p of parts) {
        const v = Number(p)
        if (!Number.isInteger(v) || v < 0 || v > 255) return null
        n = n * 256 + v
    }
    return n
}

function parseCidr(cidr) {
    const [ip, bits] = cidr.split('/')
    const size = 2 ** (32 - Number(bits))
    const start = Math.floor(ipToInt(ip) / size) * size
    return [start, start + size]
}

export function isCloudIp(ip) {
    const n = ipToInt(ip)
    return n !== null && CLOUD_RANGES.some(([start, end]) => n >= start && n < end)
}

function hostOf(url) {
    try { return new URL(url).hostname.toLowerCase() } catch { return '' }
}

// Why a single logged event looks like a robot, in plain words, or null if it looks like a person
export function robotReason(event) {
    if (!event) return null
    if (event.details?.automated) return 'Automated browser'
    if (event.user_agent && ROBOT_AGENT_RE.test(event.user_agent)) return 'Calls itself a robot'
    const host = hostOf(event.referrer)
    if (host && FAKE_REFERRERS.some(d => host === d || host.endsWith(`.${d}`))) return `Fake link from ${host.replace(/^www\./, '')}`
    if (event.path && ROBOT_PATH_RE.test(event.path)) return 'Asked for a file only programs read'
    if (event.ip && isCloudIp(event.ip)) return 'Cloud server, not a home or phone'
    return null
}

// Marks each event with `robot` (a reason, or null). A visitor caught once is a robot on
// every page it opened, so its other hits don't slip through as "people".
export function markRobots(events) {
    const robotVisitors = new Map()
    for (const e of events) {
        e.robot = robotReason(e)
        if (e.robot && e.visitor_id && !robotVisitors.has(e.visitor_id)) robotVisitors.set(e.visitor_id, e.robot)
    }
    for (const e of events) {
        if (!e.robot && e.visitor_id && robotVisitors.has(e.visitor_id)) e.robot = robotVisitors.get(e.visitor_id)
    }
    return events
}
