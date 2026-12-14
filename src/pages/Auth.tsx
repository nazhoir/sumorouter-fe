import { Banner, Button, Input, LayerCard, Link, Loader, Text } from '@cloudflare/kumo'
import { WarningCircleIcon } from '@phosphor-icons/react'
import { GoogleIcon } from '../components/GoogleIcon'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { PasswordInput } from '../components/PasswordInput'
import { Turnstile } from '../components/Turnstile'
import { referralCode } from '../lib/referral'
import { MfaStep, type MfaChallenge } from '../components/TwoFactor'
import { ApprovalPending, CheckEmail } from './Account'
import { ErrorBanner, Logo } from '../components/ui'
import { useI18n, type MessageKey } from '../i18n'
import { api, type AuthMethods } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useBranding } from '../lib/branding'

const GOOGLE_ERRORS = ['google_cancelled', 'google_failed', 'google_expired', 'google_unverified', 'google_disabled', 'signup_disabled', 'account_disabled', 'email_not_allowed']

// eslint-disable-next-line react-refresh/only-export-components
export function useAuthMethods() {
  return useQuery({ queryKey: ['auth-methods'], queryFn: () => api<AuthMethods>('/auth/methods') })
}

/** Set in this tab right before the Google redirect; the callback only accepts
 *  a session for a sign-in this tab started, so a crafted `#token=` link can't
 *  silently sign the visitor in to someone else's account (login CSRF). */
const GOOGLE_PENDING = 'google-signin-pending'

function GoogleButton() {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  return (
    <Button
      type="button"
      variant="secondary"
      className="w-full justify-center"
      icon={<GoogleIcon />}
      loading={busy}
      onClick={() => {
        setBusy(true)
        sessionStorage.setItem(GOOGLE_PENDING, String(Date.now()))
        // Full-page navigation: the backend redirects to Google and back.
        const ref = referralCode()
        window.location.href = `/api/auth/google/start${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`
      }}
    >
      {t('auth.google')}
    </Button>
  )
}

/** "By signing in you agree to …" with whichever of the admin's privacy/terms links are set. */
function LegalNotice({ isLogin }: { isLogin: boolean }) {
  const { t } = useI18n()
  const { privacy_url, terms_url } = useBranding()
  const links = [
    privacy_url && { href: privacy_url, label: t('auth.privacyPolicy') },
    terms_url && { href: terms_url, label: t('auth.termsOfService') },
  ].filter((l): l is { href: string; label: string } => !!l)
  if (!links.length) return null
  const [before, after = ''] = t(isLogin ? 'auth.legalLogin' : 'auth.legalRegister').split('{links}')
  return (
    <p className="text-center text-xs text-kumo-subtle">
      {before}
      {links.map((l, i) => (
        <span key={l.href}>
          {i > 0 && ` ${t('auth.and')} `}
          <Link href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</Link>
        </span>
      ))}
      {after}
    </p>
  )
}

function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { login, register, acceptToken } = useAuth()
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null)
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null)
  const [params] = useSearchParams()
  // From sign-in or sign-up here, a confirmed email link, or Google.
  const [pending, setPending] = useState(() => params.get('pending') === '1' || params.get('error') === 'approval_pending')
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const { data: methods, isLoading } = useAuthMethods()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const isLogin = mode === 'login'
  const { site_name, login_subtitle } = useBranding()

  const oauthError = params.get('error')
  const oauthErrorText = oauthError && GOOGLE_ERRORS.includes(oauthError) ? t(`auth.err.${oauthError}` as MessageKey) : null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const step = isLogin ? await login(email, password, captcha) : await register(email, password, name, captcha)
      if (step) {
        setPassword('')
        if ('mfa' in step) setChallenge(step.mfa)
        else if ('approvalPending' in step) setPending(true)
        else setVerifyEmail(step.verifyEmail)
        return
      }
      navigate((location.state as { from?: string } | null)?.from ?? '/quickstart', { replace: true })
    } catch (err) {
      setError(err)
      // Turnstile tokens are single-use.
      setCaptchaReset((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }
  const siteKey = methods?.turnstile_site_key ?? null

  if (pending) return <ApprovalPending onBack={() => { setPending(false); if (params.has('pending') || params.has('error')) navigate(location.pathname, { replace: true }) }} />
  if (verifyEmail) return <CheckEmail email={verifyEmail} onBack={() => setVerifyEmail(null)} />

  if (challenge) {
    return (
      <div className="space-y-6">
        <div className="flex justify-center"><Logo compact /></div>
        <LayerCard>
          <LayerCard.Primary>
            <MfaStep
              challenge={challenge}
              onSession={(token) => {
                acceptToken(token)
                navigate((location.state as { from?: string } | null)?.from ?? '/quickstart', { replace: true })
              }}
            />
          </LayerCard.Primary>
        </LayerCard>
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => setChallenge(null)}>{t('mfa.back')}</Button>
        </div>
      </div>
    )
  }

  const registrationClosed = !isLogin && methods && !methods.registration
  // Login always offers the password form so admins can get in even when it's disabled for users.
  const showEmailForm = isLogin || (methods?.email_password ?? true)
  const showGoogle = !!methods?.google && !registrationClosed

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo compact />
        <Text variant="heading" size="lg" as="h1">{t(isLogin ? 'auth.loginTitle' : 'auth.registerTitle', { name: site_name })}</Text>
        <Text variant="secondary">{isLogin ? login_subtitle || t('auth.loginSubtitle') : t('auth.registerSubtitle')}</Text>
      </div>

      {oauthErrorText && <Banner variant="error" icon={<WarningCircleIcon weight="fill" />} description={oauthErrorText} />}
      {isLogin && params.get('verified') && <Banner variant="default" description={t('verify.doneSignIn')} />}

      <LayerCard>
        <LayerCard.Primary className="space-y-4">
          {isLoading ? (
            <div className="grid place-items-center py-6"><Loader /></div>
          ) : registrationClosed ? (
            <Text variant="secondary">{t('auth.registrationClosed')}</Text>
          ) : (
            <>
              {showGoogle && <GoogleButton />}
              {showGoogle && showEmailForm && (
                <div className="flex items-center gap-3 text-xs uppercase text-kumo-subtle">
                  <span className="h-px flex-1 bg-kumo-hairline" />
                  {t('auth.or')}
                  <span className="h-px flex-1 bg-kumo-hairline" />
                </div>
              )}
              {showEmailForm && (
                <form onSubmit={submit} className="space-y-4">
                  {!isLogin && <Input label={t('auth.name')} value={name} onChange={(e) => setName(e.target.value)} required={false} />}
                  <Input label={t('auth.email')} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('auth.emailPlaceholder')} />
                  <PasswordInput
                    label={t('auth.password')}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    minLength={8}
                    value={password}
                    onChange={setPassword}
                    description={isLogin ? undefined : t('auth.passwordHint')}
                  />
                  {isLogin && (
                    <div className="-mt-2 text-right text-sm">
                      <Link href="/forgot-password">{t('auth.forgot')}</Link>
                    </div>
                  )}
                  {siteKey && <Turnstile siteKey={siteKey} onToken={setCaptcha} resetKey={captchaReset} />}
                  <ErrorBanner error={error} />
                  <Button type="submit" variant="primary" loading={busy} disabled={!!siteKey && !captcha} className="tombol-kunyit w-full justify-center">
                    {t(isLogin ? 'auth.login' : 'auth.register')}
                  </Button>
                </form>
              )}
            </>
          )}
          {!isLoading && !registrationClosed && (showGoogle || showEmailForm) && <LegalNotice isLogin={isLogin} />}
        </LayerCard.Primary>
      </LayerCard>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <Text variant="secondary" size="sm">{isLogin ? t('auth.noAccount') : t('auth.haveAccount')}</Text>
        {isLogin ? (
          methods?.registration !== false && <Link href="/register" className="tombol-outline">{t('auth.register')}</Link>
        ) : (
          <Link href="/login" className="tombol-outline">{t('auth.login')}</Link>
        )}
      </div>
    </div>
  )
}

export const Login = () => <AuthForm mode="login" />
export const Register = () => <AuthForm mode="register" />

/** Landing page after Google sign-in: the backend puts the session token in the URL fragment. */
export function AuthCallback() {
  const { acceptToken, me, loading } = useAuth()
  const { t } = useI18n()
  const [hash] = useState(() => {
    const started = Number(sessionStorage.getItem(GOOGLE_PENDING) ?? 0)
    sessionStorage.removeItem(GOOGLE_PENDING)
    // Only a sign-in this tab started within the last 10 minutes.
    return Date.now() - started < 10 * 60 * 1000 ? new URLSearchParams(window.location.hash.slice(1)) : new URLSearchParams()
  })
  const [token, setToken] = useState(() => hash.get('token'))
  // Admins continue with the second factor before getting a session.
  const [challenge] = useState<MfaChallenge | null>(() => (hash.get('mfa') ? { token: hash.get('mfa')!, setup: hash.get('setup') === 'true' } : null))
  const [accepted, setAccepted] = useState(false)

  useEffect(() => {
    if (challenge) window.history.replaceState(null, '', window.location.pathname)
    if (token) {
      acceptToken(token)
      setAccepted(true)
      // Drop the token from the address bar and history.
      window.history.replaceState(null, '', window.location.pathname)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  if (challenge && !token) {
    return (
      <div className="space-y-6">
        <div className="flex justify-center"><Logo compact /></div>
        <LayerCard>
          <LayerCard.Primary>
            <MfaStep challenge={challenge} onSession={setToken} />
          </LayerCard.Primary>
        </LayerCard>
      </div>
    )
  }
  if (!token) return <Navigate to="/login?error=google_failed" replace />
  if (me) return <Navigate to="/quickstart" replace />
  // The token was rejected by /me (e.g. expired); send the user back to try again.
  if (accepted && !loading) return <Navigate to="/login?error=google_failed" replace />
  return (
    <div className="flex flex-col items-center gap-3 py-24">
      <Loader size="lg" />
      <Text variant="secondary">{t('auth.signingIn')}</Text>
    </div>
  )
}
