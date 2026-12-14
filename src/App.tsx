import { Loader } from '@cloudflare/kumo'
import { lazy, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppLayout, AuthLayout } from './components/Layout'
import { useAuth } from './lib/auth'
import { BrandingHead } from './lib/branding'
import { AcceptInvite, ForgotPassword, ResetPassword, VerifyEmail } from './pages/Account'
import { AuthCallback, Login, Register } from './pages/Auth'
import { PaymentCancel, PaymentSuccess } from './pages/Payment'

// Every other page is its own chunk, loaded on first visit: a user never
// downloads the pages or the chart library they don't open. The sign-in
// pages above stay in the main bundle, as the first screen of a signed-out visit.
const Affiliate = lazy(() => import('./pages/Affiliate'))
const Settings = lazy(() => import('./pages/Settings'))
const Support = lazy(() => import('./pages/Support'))
const SupportTicket = lazy(() => import('./pages/Support').then((m) => ({ default: m.SupportTicket })))
const ApiDocs = lazy(() => import('./pages/ApiDocs'))
const Credits = lazy(() => import('./pages/Credits'))
const Packages = lazy(() => import('./pages/Packages'))
const Keys = lazy(() => import('./pages/Keys'))
const Models = lazy(() => import('./pages/Models'))
const FreeTokens = lazy(() => import('./pages/FreeTokens'))
const QuickStart = lazy(() => import('./pages/QuickStart'))
const Integrations = lazy(() => import('./pages/Integrations'))
const Usage = lazy(() => import('./pages/Usage'))
const Playground = lazy(() => import('./pages/playground/Playground'))

function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoader />
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return children
}

function FullPageLoader() {
  return (
    <div className="grid min-h-screen place-items-center">
      <Loader size="lg" />
    </div>
  )
}

/** There is no landing page: `/` goes to the console when signed in, otherwise to login. */
function RootRedirect() {
  const { me, loading } = useAuth()
  if (loading) return <FullPageLoader />
  return <Navigate to={me ? '/quickstart' : '/login'} replace />
}

/** Login and register are for signed-out visitors only. */
function GuestOnly({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoader />
  if (me) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/quickstart'} replace />
  return children
}

export default function App() {
  return (
    <>
    <BrandingHead />
    <Routes>
      <Route index element={<RootRedirect />} />
      {/* Public: the payment gateway lands the buyer here, signed in or not. */}
      <Route path="payment/success" element={<PaymentSuccess />} />
      <Route path="payment/succes" element={<Navigate to="/payment/success" replace />} />
      <Route path="payment/cancel" element={<PaymentCancel />} />
      <Route element={<AuthLayout />}>
        <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
        <Route path="register" element={<GuestOnly><Register /></GuestOnly>} />
        <Route path="auth/callback" element={<AuthCallback />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="accept-invite" element={<AcceptInvite />} />
      </Route>
      <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route path="dashboard" element={<Navigate to="/quickstart" replace />} />
        <Route path="keys" element={<Keys />} />
        <Route path="billing" element={<Credits />} />
        <Route path="packages" element={<Packages />} />
        <Route path="credits" element={<Navigate to="/billing" replace />} />
        <Route path="usage" element={<Usage />} />
        <Route path="free-tokens" element={<FreeTokens />} />
        <Route path="activity" element={<Navigate to="/usage" replace />} />
        <Route path="quickstart" element={<QuickStart />} />
        <Route path="integrations" element={<Integrations />} />
        <Route path="playground" element={<Playground />} />
        <Route path="models" element={<Models />} />
        <Route path="affiliate" element={<Affiliate />} />
        <Route path="settings" element={<Settings />} />
        <Route path="support" element={<Support />} />
        <Route path="support/tickets/:id" element={<SupportTicket />} />
        <Route path="docs" element={<ApiDocs />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  )
}
