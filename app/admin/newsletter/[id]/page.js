import Link from 'next/link'
import { isAdmin } from '@/app/lib/adminAuth'
import { getSendPreview } from '@/app/lib/newsletter'
import { articlePath, articlePlace } from '@/app/lib/articles'
import LoginForm from '../../LoginForm'
import ApprovePanel from './ApprovePanel'

export const dynamic = 'force-dynamic'
// Approving sends to every subscriber from this page's server action
export const maxDuration = 300

export const metadata = {
    title: 'Approve email',
    robots: { index: false, follow: false },
}

const STATUS = {
    pending: 'Waiting for your approval',
    approved: 'Approved. It goes out automatically after Shabbos or Yom Tov, or on the next retry.',
    sending: 'Sending now…',
    sent: 'Sent',
    skipped: 'Not emailed',
}

const when = value => value && new Date(value).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' })

const Title = () => <h1 className="text-[clamp(2rem,4.5vw,3rem)] leading-none"><span className="hl">Approve email</span></h1>
const Back = () => <Link href="/admin#mailing" className="tap">← Back to the mailing list</Link>

export default async function ApproveEmailPage({ params }) {
    const { id } = await params

    if (!(await isAdmin())) {
        return (
            <div className="folio py-8 md:py-12">
                <div className="max-w-md grid gap-6">
                    <Title />
                    <p className="note">Log in to review this email.</p>
                    <LoginForm />
                </div>
            </div>
        )
    }

    const preview = /^\d+$/.test(id) ? await getSendPreview(Number(id)) : null
    if (!preview) {
        return (
            <div className="folio py-8 md:py-12 grid gap-4">
                <Title />
                <p>This email wasn&apos;t found. It may have been deleted with its article.</p>
                <Back />
            </div>
        )
    }

    const { send, article, email, subscribers } = preview
    return (
        <div className="folio py-8 md:py-12">
            <div className="max-w-3xl grid gap-6">
                <div className="runhead"><span>Admin · Mailing list</span><Back /></div>
                <Title />

                <div className="index-card p-5 md:p-7 grid gap-3">
                    <dl className="grid gap-3">
                        <Row label="Article"><Link href={articlePath(article)} target="_blank">{article.title}</Link> <span className="text-ink-soft">({articlePlace(article)})</span></Row>
                        <Row label="Subject line">{email.subject}</Row>
                        <Row label="Status">{STATUS[send.status] ?? send.status}</Row>
                        {send.status === 'sent' && <Row label="Sent">{when(send.sent_at)} to {send.recipient_count} subscriber{send.recipient_count === 1 ? '' : 's'}</Row>}
                        {send.last_error && send.status !== 'sent' && <Row label="Last problem"><b>{send.last_error}</b></Row>}
                    </dl>
                    {send.status === 'pending' && <ApprovePanel id={send.id} subscribers={subscribers} />}
                </div>

                <section className="grid gap-3">
                    <h2 className="sec-head !mb-0 text-[1.5rem] leading-tight"><span className="hl">Exactly what subscribers will get</span></h2>
                    <iframe title="Email preview" srcDoc={email.html} sandbox="" className="w-full h-[80vh] rounded-[4px] border border-rule bg-white" />
                </section>
            </div>
        </div>
    )
}

function Row({ label, children }) {
    return (
        <div className="grid gap-0.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
            <dt className="sc">{label}</dt>
            <dd>{children}</dd>
        </div>
    )
}
