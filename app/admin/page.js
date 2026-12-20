import { isAdmin } from '@/app/lib/adminAuth'
import LoginForm from './LoginForm'
import AdminDashboard from './AdminDashboard'

export const dynamic = 'force-dynamic'

export const metadata = {
    title: 'Admin',
    robots: { index: false, follow: false },
}

export default async function AdminPage() {
    const loggedIn = await isAdmin()

    return (
        <div className="folio py-8 md:py-12">
            {loggedIn ? <AdminDashboard /> : (
                <div className="max-w-md grid gap-6">
                    <h1 className="text-[clamp(2rem,4.5vw,3rem)] leading-none"><span className="hl">Admin</span></h1>
                    <LoginForm />
                </div>
            )}
        </div>
    )
}
