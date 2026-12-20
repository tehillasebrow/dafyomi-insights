// scripts/photos/small-copies.mjs
// Makes small, fast copies of every article photo and keeps them in public/photos/,
// so the site serves them from Vercel's cache instead of Supabase storage.
//
// Why: the originals in Supabase are full size (up to ~750KB each, a list page of 20
// was ~5MB) and Supabase sends them with "never cache", so every visit re-downloads
// every picture at ~0.5s each. Vercel's own image resizer is off (its free quota ran
// out, see next.config.ts), so the copies are made here, once.
//
//   s/<name>.webp  480px wide, for the small pictures in lists and cards
//   l/<name>.webp  1200px wide, for the article page and the home page's big picture
//
// The name ends in a fingerprint of the original, so a replaced picture gets a new
// name and the copies can be cached forever. app/lib/photo-copies.json maps each
// original address to its name; a photo without copies is shown from Supabase as before.
//
// Needs no passwords: the photo list comes from the live site's sitemap.
// Run:  node scripts/photos/small-copies.mjs        (only photos without copies yet)
//       node scripts/photos/small-copies.mjs --all  (remake every copy)
//       node scripts/photos/small-copies.mjs --add <photo address> ...
//            copies just these photos and keeps everything else as it is (the weekly
//            import uses this for the photos it just published)
//       --into <folder>  writes into another copy of the project (the weekly import's
//                        side folder for its pull request)
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const argv = process.argv.slice(2)
const option = name => (i => (i >= 0 ? argv[i + 1] : null))(argv.indexOf(name))
const ROOT = path.resolve(option('--into') || path.join(import.meta.dirname, '..', '..'))
const SITE = 'https://dafyomiinsights.com'
const OUT = path.join(ROOT, 'public', 'photos')
const MANIFEST = path.join(ROOT, 'app', 'lib', 'photo-copies.json')
const SIZES = { s: { width: 480, quality: 72 }, l: { width: 1200, quality: 78 } }
const SUPABASE_PHOTO = /https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[^"'\s\\]+/
const all = argv.includes('--all')
const added = argv.includes('--add') ? argv.slice(argv.indexOf('--add') + 1).filter(a => SUPABASE_PHOTO.test(a)) : null

const manifest = !all && fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {}

async function text(url) {
    for (let attempt = 1; ; attempt++) {
        const res = await fetch(url).catch(e => ({ ok: false, status: e.message }))
        if (res.ok) return res.text()
        if (attempt === 3) throw new Error(`${url}: ${res.status}`)
        await new Promise(r => setTimeout(r, 2000 * attempt))
    }
}

async function inBatches(items, n, fn) {
    const out = []
    for (let i = 0; i < items.length; i += n) out.push(...await Promise.all(items.slice(i, i + n).map(fn)))
    return out
}

// Every article page in the sitemap, and the photo its page shares (og:image)
async function sitePhotos() {
    const sitemap = await text(`${SITE}/sitemap.xml`)
    const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
        .filter(u => /\/daf\/[^/]+\/[^/]+\/[^/]+$|\/beyond-the-daf\/[^/]+$/.test(u))
    console.log(`${pages.length} article pages`)
    return new Set((await inBatches(pages, 8, async page => {
        const html = await text(page).catch(e => (console.warn(`  skipped ${e.message}`), ''))
        const meta = html.match(/<meta property="og:image" content="([^"]+)"/)
        return meta && SUPABASE_PHOTO.test(meta[1]) ? meta[1].replaceAll('&amp;', '&') : null
    })).filter(Boolean))
}
const photos = added ? new Set(added) : await sitePhotos()
console.log(`${photos.size} photos, ${Object.keys(manifest).length} already have copies`)

for (const dir of Object.keys(SIZES)) fs.mkdirSync(path.join(OUT, dir), { recursive: true })
let made = 0
await inBatches([...photos].filter(u => !manifest[u]), 6, async url => {
    try {
        const res = await fetch(url)
        if (!res.ok) throw new Error(res.status)
        const body = Buffer.from(await res.arrayBuffer())
        const base = decodeURIComponent(url.split('/').pop()).replace(/\.[a-z0-9]+$/i, '').replace(/[^a-zA-Z0-9-]+/g, '-').slice(0, 80)
        const name = `${base}-${crypto.createHash('sha1').update(body).digest('hex').slice(0, 8)}`
        for (const [dir, { width, quality }] of Object.entries(SIZES)) {
            await sharp(body).rotate().resize({ width, withoutEnlargement: true }).webp({ quality }).toFile(path.join(OUT, dir, `${name}.webp`))
        }
        manifest[url] = name
        made++
    } catch (e) {
        console.warn(`  could not copy ${url}: ${e.message}`)
    }
})

// Drop copies no article uses any more (only on a full run, which knows every photo)
if (!added) {
    const used = new Set()
    for (const [url, name] of Object.entries(manifest)) {
        if (photos.has(url)) used.add(name)
        else delete manifest[url]
    }
    for (const dir of Object.keys(SIZES)) {
        for (const file of fs.readdirSync(path.join(OUT, dir))) {
            if (!used.has(file.replace(/\.webp$/, ''))) fs.rmSync(path.join(OUT, dir, file))
        }
    }
}

const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)))
fs.writeFileSync(MANIFEST, JSON.stringify(sorted, null, 1) + '\n')
console.log(`made ${made} new; ${Object.keys(sorted).length} photos have copies`)
