// The weekly run on the owner's PC (Windows Task Scheduler, scripts/register-weekly.ps1).
// Unlike weekly.mjs (GitHub, no Claude), this one has Claude Code review each new column
// the way the backfill was reviewed, so it goes up with its topics, subtopics and stories:
//   1. checks The Jewish Home's newest issues for Rabbi Sebrow's column
//   2. Claude Code runs /review-import on it: text against the page, title, daf,
//      topics and subtopics, stories, photo. Anything doubtful is set to "held".
//   3. a free-license photo (chosen in step 2) or, failing that, a title card for a column with no photo
//   4. publishes what Claude approved (the site refreshes and the admin gets the
//      mailing-list preview email)
//   5. opens one pull request with any new subtopics and the small, fast copies of the
//      photos just published (the owner clicks Merge)
//   6. opens a GitHub issue (which emails the owner) when something needs a person
//
//   npm run import:weekly-pc                  normal run
//   npm run import:weekly-pc -- --final       also alert if no new column was found
//                                            (automatic from Friday on: the issue is often uploaded late)
//   npm run import:weekly-pc -- --dry-run     finds, stages and reviews, but publishes nothing
//   npm run import:weekly-pc -- --only data/import/jewishhome/articles/<folder>
//                                            reviews and publishes one staged folder
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { parseArgs, readClient, ROOT, log } from '../lib/stories.mjs'
import { runClaude } from '../lib/claude.mjs'
import { listIssues, getIssue, issueUrl } from './lib/issuu.mjs'
import { processIssue } from './jewishhome.mjs'
import { publish } from './publish.mjs'
import { listStaged, writeReviewCsv } from './lib/staging.mjs'

const CHECK_ISSUES = 3 // the newest few issues; anything older was handled by earlier runs

const args = parseArgs()
const dryRun = Boolean(args['dry-run'])
const final = Boolean(args.final) || [5, 6, 0].includes(new Date().getDay()) // Friday to Sunday
const problems = []
const notes = []
const say = msg => log(`Weekly: ${msg}`)

const REVIEW_PROMPT = dirs => `/review-import

This is the unattended weekly run: nobody is watching, so never ask a question. Review ONLY these newly imported folders, following the skill fully (text against page.jpg, title, paragraphs and headings, daf, photo, byline, then tags with topics and subtopics, refs and stories):

${dirs.map(d => `- ${path.relative(ROOT, d).replace(/\\/g, '/')}`).join('\n')}

Rules for the unattended run:
- Set review.status to "approved" or "fixed" only when you are confident the article matches the printed page and the daf is clear. These are published automatically right after you finish.
- If anything is doubtful (text you can't match to the page, a missing piece, an unclear daf, a possible reprint of an older column, anything else a person should decide), set review.status to "held" and explain in review.notes in one or two plain-English sentences what the site owner should check.
- The daf: when the column itself names a daf, use that one. When it names none, keep the daf the importer chose from the date (the week's daf) and don't hold the article over it: the site owner always wants that one, not a guess from the Gemara passage.
- Not his byline: "rejected", as the skill says.
- Only edit files inside the folders listed above, plus data/topics.json to add new subtopics. The site owner approved adding them without asking, so in this run a new subtopic goes straight into its topic's subtopics in data/topics.json (as {"name", "description"}, following the skill's subtopic rules) AND into the article's tags; don't use review.new_subtopics. In data/topics.json only add subtopics: never change or remove anything else, and re-read it right before editing. Never edit data/people-vocabulary.json: put a new name in review.new_people. A missing main topic goes in review.new_topics.
- Don't run import:reprints, import:publish or anything that touches the website. Run npm run import:check-seo at the end and fix what it reports for these folders.`

// Opens a GitHub issue, which emails the site owner. Falls back to logs/weekly-alert.md.
function alert(body) {
    const title = `Newspaper import needs a look (${new Date().toISOString().slice(0, 10)})`
    try {
        try { execFileSync('gh', ['label', 'create', 'import-alert', '--color', 'D93F0B', '--description', 'Weekly newspaper import needs a look'], { cwd: ROOT, stdio: 'ignore' }) } catch {}
        execFileSync('gh', ['issue', 'create', '--title', title, '--body', body, '--label', 'import-alert', '--assignee', '@me'], { cwd: ROOT, stdio: 'inherit' })
    } catch (err) {
        say(`could not open a GitHub issue (${err.message}); see logs/weekly-alert.md`)
    }
    fs.mkdirSync(path.join(ROOT, 'logs'), { recursive: true })
    fs.writeFileSync(path.join(ROOT, 'logs', 'weekly-alert.md'), `# ${title}\n\n${body}\n`)
}

const gitIn = cwd => (...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
const git = gitIn(ROOT)

// Start from what is on GitHub, so this PC never falls behind the site. Only a fast-forward
// on main: if this copy is on another branch or has its own commits, leave it and say so.
function syncWithGitHub() {
    try {
        if (git('rev-parse', '--abbrev-ref', 'HEAD').trim() !== 'main') {
            notes.push('This PC\'s copy of the site code is not on the main branch, so it was not updated from GitHub.')
            return
        }
        git('fetch', 'origin', 'main')
        git('merge', '--ff-only', '--autostash', 'origin/main')
    } catch (err) {
        notes.push(`This PC's copy of the site code could not be updated from GitHub (${err.message.split('\n')[0]}). Say "sync the site code with GitHub" in Claude Code.`)
    }
}

// Two things only reach the site once it is rebuilt from GitHub: new subtopic pages (from
// data/topics.json) and the small, fast copies of the photos just published (public/photos,
// made by scripts/photos/small-copies.mjs; until then the full-size original is shown).
// main is locked (changes go in by pull request, 2026-10-18), so both go on a branch of
// their own, made from GitHub's main in a side folder so this copy is untouched, and one
// pull request is opened. The owner clicks Merge and Vercel redeploys.
function shipToGitHub(photos) {
    const patch = git('diff', '--', 'data/topics.json')
    const added = (patch.match(/^\+\s*"name"/gm) ?? []).length
    if (!added && !photos.length) return
    const branch = `weekly-import-${new Date().toISOString().slice(0, 10)}`
    const side = path.join(os.tmpdir(), `dafyomi-${branch}`)
    const what = []
    try {
        git('fetch', 'origin', 'main')
        try { git('worktree', 'remove', '--force', side) } catch {}
        git('worktree', 'add', '--force', '-B', branch, side, 'origin/main')
        const sideGit = gitIn(side)
        if (added) {
            execFileSync('git', ['apply', '--3way', '-'], { cwd: side, input: patch, stdio: ['pipe', 'pipe', 'pipe'] })
            sideGit('add', 'data/topics.json')
            what.push(`${added} new subtopic${added === 1 ? '' : 's'}`)
        }
        // Only once the site uses photo copies (the list exists on GitHub's main)
        if (photos.length && fs.existsSync(path.join(side, 'app', 'lib', 'photo-copies.json'))) {
            try {
                execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'photos', 'small-copies.mjs'), '--into', side, '--add', ...photos], { cwd: ROOT, stdio: 'inherit' })
                sideGit('add', 'app/lib/photo-copies.json', 'public/photos')
                if (sideGit('diff', '--cached', '--name-only', '--', 'public/photos').trim()) {
                    what.push(`fast copies of ${photos.length} new photo${photos.length === 1 ? '' : 's'}`)
                }
            } catch (err) {
                notes.push(`The small, fast copies of this week's photos couldn't be made (${err.message.split('\n')[0]}); the photos still show, just more slowly. Say "make the small photo copies" in Claude Code.`)
            }
        }
        if (!what.length) return
        sideGit('commit', '-m', `Weekly import: ${what.join(' and ')}`)
        sideGit('push', '--force', '-u', 'origin', branch)
        let url
        try {
            url = execFileSync('gh', ['pr', 'view', branch, '--json', 'url', '-q', '.url'], { cwd: side, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim()
        } catch {
            url = execFileSync('gh', ['pr', 'create', '--base', 'main', '--head', branch,
                '--title', `Weekly import: ${what.join(' and ')}`,
                '--body', `Added by the weekly newspaper import: ${what.join(' and ')}. Click **Merge** and they appear on the site after the next deploy (a few minutes).\n\nThe articles themselves are already live. New subtopics get their own pages; new photos switch from the slow full-size original to a small copy that loads fast.`],
                { cwd: side, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim().split('\n').pop()
        }
        say(`${what.join(' and ')} sent to GitHub for approval: ${url}`)
        notes.push(`Waiting for your OK (${what.join(' and ')}): open ${url} and click the green **Merge** button.`)
    } catch (err) {
        notes.push(`${added ? 'New subtopics were added to data/topics.json' : 'This week\'s photo copies were made'} but couldn't be sent to GitHub (${(err.stderr?.toString() || err.message).trim().split('\n')[0]}), so ${added ? 'their pages won\'t appear yet' : 'the photos load the slower way for now'}. Say "send the weekly import changes to GitHub" in Claude Code.`)
    } finally {
        try { git('worktree', 'remove', '--force', side) } catch {}
    }
}

if (!dryRun) syncWithGitHub()

const newPhotos = [] // photos published this run, for their small copies

try {
    // Issues already on the site, or already staged here (e.g. held last week), are skipped
    const { data: rows, error } = await readClient().from('articles').select('source_url').eq('source', 'jewishhome')
    if (error) throw new Error(`Could not read the site's articles: ${error.message}`)
    const issueOf = url => url.replace(/\/\d+$/, '')
    const done = new Set(rows.filter(r => r.source_url).map(r => issueOf(r.source_url)))
    for (const { article } of listStaged('jewishhome')) if (article.source_url) done.add(issueOf(article.source_url))

    // --only <folder>: skip Issuu and review/publish one staged folder (a re-run, or a test)
    const docs = args.only ? [] : (await listIssues(1)).slice(0, CHECK_ISSUES)
    if (!args.only && !docs.length) throw new Error('Could not read the list of issues on issuu.com/jewishhome (the page may have changed)')

    const stagedNow = new Set(args.only ? [path.resolve(ROOT, args.only)] : [])
    // A run that was cut off (PC shut down, window closed) leaves its columns staged but never
    // reviewed; the check above skips their issues, so pick them up here
    if (!args.only) {
        for (const { dir, article } of listStaged('jewishhome')) {
            if ((article.review?.status || 'pending') === 'pending') stagedNow.add(dir)
        }
        if (stagedNow.size) say(`${stagedNow.size} column(s) left unreviewed by an earlier run`)
    }
    for (const doc of docs) {
        if (done.has(issueUrl(doc))) continue
        say(`checking ${doc}`)
        const result = await processIssue(doc)
        if (result.status === 'error') problems.push(`**${doc}**: ${result.error}`)
        for (const s of result.staged || []) {
            if (s.dir) stagedNow.add(s.dir)
            if (s.error) problems.push(`**${doc}** page ${s.page}: ${s.error}`)
        }
    }

    if (!stagedNow.size) {
        say('no new column')
        if (final) {
            const newest = docs[0]
            const uploaded = Date.parse((await getIssue(newest)).date + 'T00:00:00Z')
            if (Date.now() - uploaded > 9 * 86400000) {
                problems.push(`No new issue of The Jewish Home has been uploaded to Issuu since ${new Date(uploaded).toISOString().slice(0, 10)}. Check [issuu.com/jewishhome](https://issuu.com/jewishhome): if they stopped using Issuu, the importer needs a new source.`)
            } else if (!done.has(issueUrl(newest))) {
                problems.push(`No new "Delving into the Daf" column was found this week. Newest issue checked: [${newest}](${issueUrl(newest)}). This is normal for a Yom Tov week or if he took a week off; if the column is in the paper, it may have a different byline or layout.`)
            }
        }
    } else {
        // Claude Code reviews them; it may only read, write inside data/ and run the checks
        say(`${stagedNow.size} new column(s); Claude Code is reviewing`)
        // On Windows Claude Code runs commands through PowerShell, so each command is allowed for both shells
        const commands = [
            'npm run import:check-seo*', 'npm run topics:check*', 'npm run import:preview*',
            'npm run -s photos:find*', 'npm run -s photos:pick*', 'npm run photos:find*', 'npm run photos:pick*',
        ]
        runClaude(REVIEW_PROMPT([...stagedNow]), [
            'Skill', 'Read', 'Glob', 'Grep', 'Edit(data/import/**)', 'Edit(data/topics.json)',
            ...commands.flatMap(c => [`Bash(${c})`, `PowerShell(${c})`]),
        ])

        // A title card for anything without a usable photo (never replaces a real one)
        execFileSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', 'scripts/import/title-cards.mjs', '--write'], { cwd: ROOT, stdio: 'inherit' })

        // Publish what Claude approved; list what it held back
        const result = await publish({ dryRun, only: stagedNow })
        newPhotos.push(...result.photos)
        for (const t of result.published) say(`${dryRun ? 'would publish' : 'published'}: ${t}`)
        for (const f of result.failed) problems.push(`Publishing **${f.title}** failed: ${f.error}`)
        for (const d of result.duplicates) notes.push(`**${d.title}** is already on the site (added by hand), so it was not added again.`)
        for (const { dir, article } of listStaged('jewishhome')) {
            if (!stagedNow.has(dir)) continue
            const names = list => (list ?? []).map(t => typeof t === 'string' ? t : t?.name).filter(Boolean)
            const proposed = names(article.review?.new_topics)
            if (proposed.length) notes.push(`**${article.title}** could use new main topics not on the list yet: ${proposed.join(', ')}. Say "add the new topics from the weekly import" in Claude Code if you want them.`)
            const status = article.review?.status || 'pending'
            if (status === 'approved' || status === 'fixed' || status === 'published') continue
            const why = article.review?.notes || 'Claude Code did not finish reviewing it.'
            problems.push(`**${article.title}** (${article.published_at.slice(0, 10)}) was ${status === 'rejected' ? 'not published' : 'held back'}: ${why}\n  - [See it in the paper](${article.source_url})`)
        }
    }
} catch (err) {
    problems.push(`The weekly import stopped with an error: ${err.message}`)
}

// New subtopics (from Claude's review) and photo copies go to GitHub as one pull request,
// even if publishing stopped partway
if (!dryRun) shipToGitHub(newPhotos)

writeReviewCsv()
if (problems.length || notes.length) {
    const body = [
        'The weekly newspaper import needs a look.',
        '',
        ...problems.map(p => `- ${p}`),
        ...(notes.length ? ['', 'Notes:', ...notes.map(n => `- ${n}`)] : []),
        '',
        'To fix: open this project in Claude Code and say **"review the newspaper import"**. Close this issue when it\'s handled.',
    ].join('\n')
    say(body)
    if (!dryRun) alert(body)
    if (problems.length) process.exitCode = 1
} else {
    say('all good, nothing needs attention')
}
