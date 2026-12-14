import { Button, Text } from '@cloudflare/kumo'
import { Link, useNavigate } from 'react-router-dom'
import { Logo, Maskot } from '../components/ui'
import { useI18n } from '../i18n'

/**
 * Where the payment gateway sends the buyer back. Public on purpose: the page
 * only says what happened, and the buttons lead into the app.
 */
function Hasil({ pose, title, body, primary, primaryTo, secondary, secondaryTo }: {
  pose: 'berhasil' | '404'
  title: string
  body: string
  primary: string
  primaryTo: string
  secondary: string
  secondaryTo: string
}) {
  const navigate = useNavigate()
  return (
    <div className="grid min-h-dvh place-items-center bg-kumo-recessed px-4 py-12">
      <div className="w-full max-w-sm space-y-6 text-center">
        <div className="flex justify-center">
          <Logo />
        </div>
        <div className="flex justify-center">
          <Maskot pose={pose} size={168} />
        </div>
        <div className="space-y-2">
          <Text variant="heading" size="lg" as="h1">{title}</Text>
          <Text variant="secondary">{body}</Text>
        </div>
        <div className="space-y-3">
          <Button variant="primary" className="tombol-kunyit w-full justify-center" onClick={() => navigate(primaryTo)}>
            {primary}
          </Button>
          <div>
            <Link to={secondaryTo} className="tombol-outline">{secondary}</Link>
          </div>
        </div>
      </div>
    </div>
  )
}

export function PaymentSuccess() {
  const { t } = useI18n()
  return (
    <Hasil
      pose="berhasil"
      title={t('payment.successTitle')}
      body={t('payment.successBody')}
      primary={t('payment.successPrimary')}
      primaryTo="/billing"
      secondary={t('payment.successSecondary')}
      secondaryTo="/quickstart"
    />
  )
}

export function PaymentCancel() {
  const { t } = useI18n()
  return (
    <Hasil
      pose="404"
      title={t('payment.cancelTitle')}
      body={t('payment.cancelBody')}
      primary={t('payment.cancelPrimary')}
      primaryTo="/billing"
      secondary={t('payment.cancelSecondary')}
      secondaryTo="/packages"
    />
  )
}
