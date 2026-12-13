import { Popover } from '@cloudflare/kumo'
import type { ReactNode } from 'react'
import { MoonStarsIcon, SunIcon, TagIcon } from '@phosphor-icons/react'
import { useI18n } from '../i18n'
import type { OffpeakSchedule } from '../lib/api'
import { formatPricePerM } from '../lib/format'
import { DEFAULT_SCHEDULE, scheduleContains, scheduleLines } from '../lib/peak'

/** Tooltip body: the model's off-peak hours, one window per line, and whether they apply now. */
function OffpeakHours({ schedule }: { schedule: OffpeakSchedule }) {
  const { t, lang } = useI18n()
  const off = scheduleContains(schedule)
  const Icon = off ? MoonStarsIcon : SunIcon
  return (
    <span className="block space-y-1 text-xs">
      <span className="block font-semibold text-kumo-strong">{t('peak.hoursTitle')}</span>
      {scheduleLines(schedule, t('sched.allDay'), lang).map((line) => (
        <span key={line} className="block font-mono">{line}</span>
      ))}
      <span className="flex items-center gap-1 pt-0.5">
        <Icon weight="fill" className={off ? 'text-kali' : 'text-kunyit'} />
        {off ? t('peak.nowOffpeak') : t('peak.nowPeak')}
      </span>
    </span>
  )
}

/** Small pill marking a discounted price; the text is the admin's own label. */
export function DiscountTag({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-500/10 px-1.5 py-px font-sans text-[10px] font-semibold text-rose-600 dark:text-rose-400 ${className}`}>
      <TagIcon weight="fill" size={10} />
      {label}
    </span>
  )
}

/**
 * One price per 1M tokens. With an off-peak price it shows both, off-peak
 * first (as on Sumopod's price list); the one that applies right now is bold.
 */
export function TieredPrice({ peak, offpeak, schedule, discount, align = 'left', compact }: {
  peak: number
  /** When the off-peak price applies; shown on hover. */
  schedule?: OffpeakSchedule | null
  /** null/undefined or equal to `peak` = one price all day. */
  offpeak?: number | null
  /** Discount label to show next to the price. */
  discount?: string
  align?: 'left' | 'right'
  /** Omit the "/1M tokens" line. */
  compact?: boolean
}) {
  const { t } = useI18n()
  const tiered = offpeak != null && offpeak !== peak
  const sched = schedule ?? DEFAULT_SCHEDULE
  const off = scheduleContains(sched)
  const justify = align === 'right' ? 'justify-end' : ''
  const tag = discount ? <DiscountTag label={discount} /> : null
  if (!tiered) {
    return (
      <span className={`inline-flex flex-wrap items-center gap-1 ${justify}`}>
        <span className="whitespace-nowrap">{formatPricePerM(peak)}</span>
        {tag}
      </span>
    )
  }
  const line = (nano: number, label: ReactNode, now: boolean) => (
    <span className={`flex items-baseline gap-1 ${justify}`}>
      <span className={`whitespace-nowrap ${now ? 'font-semibold text-kumo-strong' : 'text-kumo-strong'}`}>{formatPricePerM(nano)}</span>
      <span className="font-sans text-xs whitespace-nowrap text-kumo-subtle">{label}</span>
    </span>
  )
  // The off-peak label shows this model's hours: on hover with a mouse, on tap on a phone.
  const offLabel = (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={100}
        render={
          <button type="button" className="cursor-help font-sans underline decoration-dotted underline-offset-2">
            {t('peak.offpeak')}
          </button>
        }
      />
      <Popover.Content side="top" sideOffset={6} className="max-w-[18rem] p-3">
        <OffpeakHours schedule={sched} />
      </Popover.Content>
    </Popover.Root>
  )
  return (
    <span className={`inline-flex flex-col leading-snug ${align === 'right' ? 'items-end' : 'items-start'}`}>
      {line(offpeak, offLabel, off)}
      {line(peak, t('peak.peak'), !off)}
      {(tag || !compact) && (
        <span className={`flex items-center gap-1 font-sans text-[11px] text-kumo-subtle ${justify}`}>
          {!compact && t('peak.perM')}
          {tag}
        </span>
      )}
    </span>
  )
}
