import { Badge, Banner, Button, Dialog, LayerCard, SensitiveInput, Text, useKumoToastManager } from '@cloudflare/kumo'
import { PencilSimpleIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { useBranding } from '../lib/branding'

type ButtonVariant = ComponentProps<typeof Button>['variant']
type ButtonSize = ComponentProps<typeof Button>['size']

/** Site logo: the site name in the brand's two-tone logotype plus the theme-aware mark. `responsive` hides the name on small screens. `terang` is for panels that stay dark in both themes. */
export function Logo({ compact, responsive, terang }: { compact?: boolean; responsive?: boolean; terang?: boolean }) {
  const { site_name } = useBranding()
  // "Kali" upright + "Router" italic in the accent colour, like the site's logotype.
  const split = site_name.match(/^(Kali)(.+)$/)
  return (
    <span className="flex min-w-0 items-center gap-2.5 text-kumo-strong">
      {/* Drawn inline, not the uploaded icon: only the SVG follows the theme
          (ink tile in light, turmeric tile on dark). */}
      <svg viewBox="0 0 64 64" className={`tanda-logo size-8 shrink-0 ${terang ? 'tanda-logo-gelap' : ''}`} aria-hidden>
        <rect width="64" height="64" rx="18" fill="var(--lm-bg)" />
        <path d="M21 33c11 0 13 15 25 15" fill="none" stroke="var(--lm-bawah)" strokeWidth="7.5" strokeLinecap="round" />
        <path d="M21 33c11 0 13-16 25-16" fill="none" stroke="var(--lm-atas)" strokeWidth="7.5" strokeLinecap="round" />
        <path d="M21 15v34" stroke="var(--lm-stem)" strokeWidth="7.5" strokeLinecap="round" />
        <circle cx="21" cy="33" r="2.4" fill="var(--lm-titik)" />
      </svg>
      {!compact && (
        <span className={`truncate font-display text-[1.4rem] leading-none tracking-[-0.02em] ${responsive ? 'hidden sm:inline' : ''} ${terang ? 'text-kumo-on-deep' : 'text-kali-dalam'}`}>
          <span className="font-[620]">{split ? split[1] : site_name}</span>
          {split && <span className={`font-[520] italic ${terang ? 'text-arus' : 'text-kali'}`}>{split[2]}</span>}
        </span>
      )}
    </span>
  )
}

/** Kalu, the KaliRouter mascot. Both drawings ship and the theme picks one; `gelap` pins the dark drawing for panels that stay dark in both themes. */
export function Maskot({ pose, size = 96, className, gelap }: { pose: 'sapa' | 'memuat' | 'berhasil' | '404'; size?: number; className?: string; gelap?: boolean }) {
  const base = `/brand/maskot/kalu-${pose}`
  if (gelap) return <img src={`${base}-gelap.svg`} alt="Kalu, maskot KaliRouter" width={size} height={size} className={className} />
  return (
    <>
      <img src={`${base}.svg`} alt="Kalu, maskot KaliRouter" width={size} height={size} className={`hanya-terang ${className ?? ''}`} />
      <img src={`${base}-gelap.svg`} alt="" aria-hidden width={size} height={size} className={`hanya-gelap ${className ?? ''}`} />
    </>
  )
}

export function PageHeader({ title, titleNote, description, actions, eyebrow }: {
  title: string
  /** Small note beside the title, e.g. the time zone in use. */
  titleNote?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  /** Small mono line above the title, e.g. the section name. */
  eyebrow?: ReactNode
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        {eyebrow && (
          <p className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-kali">
            <span className="h-px w-6 bg-kali" aria-hidden />
            {eyebrow}
          </p>
        )}
        {/* No title when the section sits inside another page's tab. */}
        {title && (
          <div className="flex flex-wrap items-baseline gap-x-2.5">
            <h1 className="font-display text-[1.7rem] font-medium leading-tight text-kali-dalam dark:text-kumo-strong">
              {title}
            </h1>
            {titleNote}
          </div>
        )}
        {description && <Text variant="secondary">{description}</Text>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** A titled card built on Kumo's LayerCard, with the site's paper-and-ink frame. */
export function Panel({ title, actions, children, className, flush, footer }: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  /** Remove body padding, e.g. for edge-to-edge tables. */
  flush?: boolean
  /** A strip attached under the body, e.g. a status line. */
  footer?: ReactNode
}) {
  return (
    <LayerCard className={`garis-tepi bg-kumo-base ${className ?? ''}`}>
      {(title || actions) && (
        <LayerCard.Secondary className="flex min-h-11 items-center justify-between gap-2 rounded-t-[calc(var(--radius)-1.5px)] border-b border-kumo-hairline bg-kertas-2/70 px-4">
          <span className="font-display text-[1.05rem] font-medium text-kali-dalam dark:text-kumo-strong">{title}</span>
          {actions}
        </LayerCard.Secondary>
      )}
      <LayerCard.Primary className={flush ? 'overflow-x-auto rounded-none p-0' : 'rounded-none p-4'}>{children}</LayerCard.Primary>
      {footer && <LayerCard.Secondary className="border-t border-kumo-hairline bg-kertas-2/50">{footer}</LayerCard.Secondary>}
    </LayerCard>
  )
}

export function ErrorBanner({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <Banner
      variant="error"
      icon={<WarningCircleIcon weight="fill" />}
      description={error instanceof Error ? error.message : String(error)}
    />
  )
}

const STATUS_VARIANT = {
  completed: 'success',
  pending: 'warning',
  failed: 'error',
  expired: 'neutral',
  refunded: 'error',
} as const

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n()
  const known = status in STATUS_VARIANT
  const variant = known ? STATUS_VARIANT[status as keyof typeof STATUS_VARIANT] : 'neutral'
  return (
    <Badge variant={variant} appearance="dot">
      {known ? t(`status.${status as keyof typeof STATUS_VARIANT}`) : status}
    </Badge>
  )
}

/** Small wrapper so pages can fire toasts with one call. */
export function useToast() {
  const toasts = useKumoToastManager()
  const { t } = useI18n()
  return useMemo(() => ({
    success: (title: string, description?: string) => toasts.add({ title, description, variant: 'success' }),
    error: (err: unknown) =>
      toasts.add({ title: t('common.error'), description: err instanceof Error ? err.message : String(err), variant: 'error' }),
  }), [toasts, t])
}

/** Kumo dialogs are fixed near the top with overflow hidden; cap the height so the body can scroll instead of being cut off. */
export const DIALOG_FIT = 'flex max-h-[calc(100dvh-4rem)] flex-col p-0 sm:max-h-[calc(100dvh-8rem)]'

/** Dialog content with a fixed header and footer and a scrolling body. Pass
 *  `onSubmit` to make the body and footer a form. */
export function DialogShell({ title, children, footer, onSubmit }: {
  title: ReactNode
  children: ReactNode
  footer?: ReactNode
  onSubmit?: (e: FormEvent) => void
}) {
  const { t } = useI18n()
  const body = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">{children}</div>
      {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-kumo-hairline px-5 py-3.5 sm:px-6">{footer}</div>}
    </>
  )
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-4 border-b-2 border-kali-dalam/15 bg-kertas-2/60 px-5 py-3.5 sm:px-6 dark:border-kumo-line">
        <Dialog.Title className="font-display text-xl font-medium text-kali-dalam dark:text-kumo-strong">{title}</Dialog.Title>
        <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
      </div>
      {onSubmit ? <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">{body}</form> : body}
    </>
  )
}

/**
 * True when a dialog is being closed by clicking outside or pressing Escape.
 * Dialogs that show a secret once ignore those: only the close button or
 * "Done" closes them, so the key isn't lost by accident.
 */
export const isImplicitDismiss = (details?: { reason?: string }) => details?.reason === 'outside-press' || details?.reason === 'escape-key'

/** A button that asks for confirmation in a Kumo Dialog before running `onConfirm`. */
export function ConfirmButton({ title, description, confirmLabel, onConfirm, children, variant = 'secondary-destructive', confirmVariant = 'destructive', size = 'sm', icon, disabled }: {
  title: string
  description: ReactNode
  confirmLabel?: string
  onConfirm: () => void
  children?: ReactNode
  variant?: ButtonVariant
  /** The confirm button; destructive unless the action restores something. */
  confirmVariant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const { t } = useI18n()
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={(p) =>
          children ? (
            <Button {...p} variant={variant} size={size} icon={icon} disabled={disabled}>{children}</Button>
          ) : (
            <Button {...p} variant={variant} size={size} icon={icon} disabled={disabled} shape="square" aria-label={title} />
          )
        }
      />
      <Dialog className="p-6">
        <div className="mb-3 flex items-start justify-between gap-4">
          <Dialog.Title className="font-display text-xl font-medium text-kali-dalam dark:text-kumo-strong">{title}</Dialog.Title>
          <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
        </div>
        <Dialog.Description className="text-kumo-subtle">{description}</Dialog.Description>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button
            variant={confirmVariant}
            onClick={() => {
              onConfirm()
              setOpen(false)
            }}
          >
            {confirmLabel ?? t('common.confirm')}
          </Button>
        </div>
      </Dialog>
    </Dialog.Root>
  )
}

/**
 * Write-only secret input. When a value is already stored it shows the masked
 * hint (e.g. `sk-****-a1b2`) with an Edit button instead of an empty field, so
 * admins can tell it is set. `version` changes after a save to return to the
 * masked view.
 */
export function SecretField({ label, hint, value, onChange, description, placeholder, version }: {
  label: string
  hint: string | null | undefined
  value: string
  onChange: (v: string) => void
  description?: ReactNode
  placeholder?: string
  version?: unknown
}) {
  const { t } = useI18n()
  // Editing is tied to the saved value it started from, so a save (new hint or
  // version) returns to the masked view without an effect.
  const [editingFrom, setEditingFrom] = useState<{ hint: unknown; version: unknown } | null>(null)
  const editing = editingFrom?.hint === hint && editingFrom?.version === version
  const setEditing = (on: boolean) => setEditingFrom(on ? { hint, version } : null)
  const box = useRef<HTMLDivElement>(null)
  // Focus the input right after Edit so typing goes straight into it.
  useEffect(() => {
    if (editing) box.current?.querySelector('input')?.focus()
  }, [editing])

  const showMasked = !!hint && !editing
  return (
    <div ref={box} className="space-y-1.5">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Text size="sm" bold>{label}</Text>
        {hint && editing && (
          <button
            type="button"
            className="text-xs text-kumo-subtle hover:text-kumo-default"
            onClick={() => {
              onChange('')
              setEditing(false)
            }}
          >
            {t('common.cancel')}
          </button>
        )}
      </div>
      {showMasked ? (
        <div className="flex items-center gap-2">
          <div className="flex h-9 min-w-0 flex-1 items-center truncate rounded-lg bg-kumo-recessed px-3 font-mono text-sm text-kumo-strong ring ring-kumo-line">
            {hint}
          </div>
          <Button type="button" icon={<PencilSimpleIcon />} onClick={() => setEditing(true)}>{t('common.edit')}</Button>
        </div>
      ) : (
        <SensitiveInput aria-label={label} placeholder={placeholder} value={value} onValueChange={(v: string) => onChange(v)} />
      )}
      {description && <Text variant="secondary" size="xs">{description}</Text>}
    </div>
  )
}

/** Save button + error shown at the bottom of each section. */
export function SectionSave({ pending, error, dirty }: { pending: boolean; error: unknown; dirty: boolean }) {
  const { t } = useI18n()
  return (
    <div className="mt-5 space-y-3 border-t border-kumo-hairline pt-4">
      <ErrorBanner error={error} />
      <div className="flex items-center justify-end gap-3">
        {dirty && <Text variant="secondary" size="xs">{t('settings.unsaved')}</Text>}
        <Button type="submit" variant="primary" loading={pending} disabled={!dirty}>{t('common.saveChanges')}</Button>
      </div>
    </div>
  )
}
