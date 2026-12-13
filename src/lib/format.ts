import type { BillingConfig, PayCurrency } from './api'
import { getLocale } from '../i18n'

const NANO = 1e9

export type Currency = 'usd' | 'idr'
/** One stretch of history between two currency conversions. `idr_per_usd` is set only for epochs in the other currency. */
export interface CurrencyEpoch { epoch: number; currency: Currency; idr_per_usd: number | null }
export interface CurrencyConfig { currency?: Currency; epoch?: number; epochs?: CurrencyEpoch[]; idr_per_usd?: number }

const STORE_KEY = 'currency'
const stored = (): Currency => {
  try {
    return localStorage.getItem(STORE_KEY) === 'idr' ? 'idr' : 'usd'
  } catch {
    return 'usd'
  }
}

/** Deployment currency: one credit is $1 or Rp 1. Seeded from the last visit so the first paint is right. */
let active: Currency = stored()
let epochs: CurrencyEpoch[] = []
/** Reference rate, for upstream costs (always USD) shown next to prices in rupiah. */
let refRate = 0

/** Called with `/billing/config` before the pages render. */
export function setCurrency(cfg: CurrencyConfig | undefined) {
  if (!cfg) return
  active = cfg.currency === 'idr' ? 'idr' : 'usd'
  epochs = cfg.epochs ?? []
  refRate = cfg.idr_per_usd ?? 0
  try {
    localStorage.setItem(STORE_KEY, active)
  } catch {
    // Private mode: the next visit just starts in USD until the config loads.
  }
}

export const getCurrency = () => active
export const isIdr = () => active === 'idr'
export const currencySymbol = () => (active === 'idr' ? 'Rp' : '$')
export const currencyCode = () => (active === 'idr' ? 'IDR' : 'USD')

/** Credits in the deployment currency (dollars or rupiah); the names predate rupiah support. */
export const nanoToUsd = (nano: number) => nano / NANO
export const usdToNano = (usd: number) => Math.round(usd * NANO)

/** An upstream cost (always nano-USD) in the deployment currency, to compare it with a sell price. */
export const costToCredit = (nanoUsd: number) => (active === 'idr' && refRate > 0 ? nanoUsd * refRate : nanoUsd)

function rupiah(value: number, digits: number) {
  const n = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits }).format(Math.abs(value))
  return `${value < 0 ? '-' : ''}Rp ${n}`
}

type Style = 'balance' | 'precise'

function formatIn(currency: Currency, nano: number, style: Style, digits = 2) {
  const v = nano / NANO
  const abs = Math.abs(v)
  if (currency === 'idr') {
    // Balances are whole rupiah; request costs are often below Rp 1.
    if (style === 'precise') return rupiah(v, abs < 1 ? 6 : abs < 1000 ? 4 : 2)
    return rupiah(v, abs > 0 && abs < 1 ? 4 : abs < 1000 ? 2 : 0)
  }
  if (style === 'precise') return `$${v.toFixed(abs < 1 ? 6 : 4)}`
  // Tiny per-request costs need more precision than balances.
  return `$${v.toFixed(abs > 0 && abs < 0.01 ? 6 : digits)}`
}

/** A credit amount in the deployment currency. */
export const formatUsd = (nano: number, digits = 2) => formatIn(active, nano, 'balance', digits)

/** An account balance: 4 decimals, so e.g. $0.9973 doesn't read as $1.00 next to a $1.00 price. */
export const formatBalance = (nano: number) => formatUsd(nano, 4)

/** Per-request costs: full precision for small amounts so tiny charges stay readable. */
export const formatUsdPrecise = (nano: number) => formatIn(active, nano, 'precise')

/** Always dollars: upstream costs and the upstream balance stay in USD in every mode. */
export const formatUsdFixed = (nano: number) => formatIn('usd', nano, 'precise')

/** A flat price (e.g. a minimum charge per request): trailing zeros trimmed, like the per-1M prices. */
export function formatFlatPrice(nano: number) {
  const v = nano / NANO
  if (active === 'idr') return rupiah(v, Math.abs(v) < 1 ? 4 : 2)
  const [int, dec = ''] = v.toFixed(6).replace(/0+$/, '').split('.')
  return `$${int}.${dec.padEnd(2, '0')}`
}

function perM(currency: Currency, nano: number) {
  const v = nano / NANO
  // Nano units are milli-rupiah, so rupiah prices are often well below Rp 1 per
  // million tokens; four decimals keeps a cheap model from reading as "Rp 0".
  if (currency === 'idr') return `${rupiah(v, 4)}/M`
  const [int, dec = ''] = v.toFixed(4).replace(/0+$/, '').split('.')
  return `$${int}.${dec.padEnd(2, '0')}/M`
}

/** Model prices are stored per 1M tokens. Two decimals, more for sub-cent prices ($0.003/M, not $0.00/M). */
export const formatPricePerM = (nano: number) => perM(active, nano)

/** An amount or a price in a named currency: the conversion preview shows both sides. */
export const formatAs = (currency: Currency, nano: number) => formatIn(currency, nano, 'balance')
export const formatPricePerMAs = perM

/** An upstream cost per 1M tokens, always dollars. */
export const formatCostPerM = (nano: number) => perM('usd', nano)

/** Axis and tooltip values of a money chart, already divided down to credits. */
export const formatChartMoney = (v: number) =>
  active === 'idr' ? rupiah(v, Math.abs(v) < 1 ? 4 : Math.abs(v) < 1000 ? 2 : 0) : `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`

/**
 * A history amount: the real figure in the currency it was booked in. When that is not the deployment
 * currency (the row predates a conversion), `estimate` is its rough value today, e.g. `~Rp 203`.
 * `hintRate` keeps the rupiah hint that dollar deployments show next to dollar amounts.
 */
export function moneyParts(nano: number, epoch: number | null | undefined, style: Style = 'balance', digits = 2, hintRate?: number) {
  const row = epoch == null ? undefined : epochs.find((e) => e.epoch === epoch)
  if (!row || row.currency === active) {
    // In dollar mode a rupiah hint at today's reference rate, when the caller has one.
    const hint = active === 'usd' && hintRate && nano > 0 ? formatIdrEstimate(nano / NANO, hintRate) : null
    return { real: formatIn(active, nano, style, digits), estimate: hint }
  }
  const rate = row.idr_per_usd
  const estimate = !rate || nano === 0 ? null : `~${formatIn(active, active === 'idr' ? nano * rate : nano / rate, style, digits)}`
  return { real: formatIn(row.currency, nano, style, digits), estimate }
}

/** `moneyParts` on one line: `$0.0123 (~Rp 203)`. */
export function formatMoney(nano: number, epoch: number | null | undefined, style: Style = 'balance', digits = 2) {
  const { real, estimate } = moneyParts(nano, epoch, style, digits)
  return estimate ? `${real} (${estimate})` : real
}

/** Per-currency parts of a total that spans a conversion, e.g. `$12.40 + Rp 85.000`. */
export function formatByCurrency(by: { usd: number; idr: number } | null | undefined) {
  if (!by) return ''
  return [by.usd ? formatIn('usd', by.usd, 'balance') : '', by.idr ? formatIn('idr', by.idr, 'balance') : ''].filter(Boolean).join(' + ')
}

/** A total: `~` in front when it mixes amounts booked in different currencies. */
export const formatTotal = (nano: number, estimated?: boolean) => `${estimated ? '~' : ''}${formatUsd(nano)}`

export const formatIdr = (n: number) =>
  new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)

/** A rupiah exchange rate, keeping up to 2 decimals (e.g. Rp 284,48). */
export const formatRupiahRate = (n: number) =>
  new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n)

/** A dollar exchange rate, keeping enough decimals for small currencies (e.g. US$0.0114). */
export const formatUsdRate = (n: number) =>
  new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 }).format(n)

/** Dollars a gateway charged, from cents. */
export const formatUsdCents = (cents: number) =>
  new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'USD' }).format(cents / 100)

/** An amount in minor units of a pay currency (whole rupiah, else hundredths), e.g. `Rp 50.000`, `SGD 13.50`. */
export const formatMinor = (pay: PayCurrency, minor: number) =>
  pay === 'idr'
    ? formatIdr(minor)
    : new Intl.NumberFormat(getLocale(), { style: 'currency', currency: pay.toUpperCase() }).format(minor / 100)

/** What a top-up cost the payer, in the currency its gateway charged. */
export const formatPaid = (x: { pay_currency?: PayCurrency; amount_idr: number; amount_usd_cents?: number; amount_minor?: number }) =>
  x.pay_currency === 'usd'
    ? formatUsdCents(x.amount_usd_cents ?? 0)
    : x.pay_currency && x.pay_currency !== 'idr'
      ? formatMinor(x.pay_currency, x.amount_minor ?? 0)
      : formatIdr(x.amount_idr)

/** Money received through rupiah and dollar gateways, side by side; an empty side is left out. */
export const formatPaidTotals = (idr: number, usdCents?: number) =>
  usdCents ? (idr ? `${formatIdr(idr)} + ${formatUsdCents(usdCents)}` : formatUsdCents(usdCents)) : formatIdr(idr)

export const formatShortDate = (ts: number) =>
  new Date(ts).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' })

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' })

/** "3 min ago", "yesterday", etc. in the current locale; older dates fall back to a short date. */
export function formatRelative(iso: string) {
  const secs = (new Date(iso).getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' })
  const abs = Math.abs(secs)
  if (abs < 60) return rtf.format(Math.round(secs), 'second')
  if (abs < 3600) return rtf.format(Math.round(secs / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(secs / 3600), 'hour')
  if (abs < 7 * 86400) return rtf.format(Math.round(secs / 86400), 'day')
  return new Date(iso).toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' })
}

export const formatNumber = (n: number) => new Intl.NumberFormat(getLocale()).format(n)

/** Rough rupiah equivalent of a USD amount, e.g. `~Rp 230`; small amounts keep decimals. */
export function formatIdrEstimate(usd: number, idrPerUsd: number) {
  const idr = usd * idrPerUsd
  const digits = idr > 0 && idr < 1 ? 2 : 0
  return `~Rp ${new Intl.NumberFormat(getLocale(), { maximumFractionDigits: digits }).format(idr)}`
}

/** Share of prompt tokens served from cache, 0–100. */
export const cacheHitPercent = (cached: number, prompt: number) => (prompt > 0 ? Math.min(100, (cached / prompt) * 100) : 0)

/** Short form for big counts, e.g. 115.6B / 1,2 jt. */
export const formatCompact = (n: number) =>
  new Intl.NumberFormat(getLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n)

/** A calendar day in UTC, e.g. for usage totals grouped by UTC day. */
export const formatUtcDay = (iso: string) =>
  `${new Date(iso).toLocaleDateString(getLocale(), { dateStyle: 'medium', timeZone: 'UTC' })} (UTC)`

/**
 * What the gateway charges (in whole units of its currency: rupiah, dollars,
 * or a local currency) for `nano` credits, rounded up to a payable amount and
 * to the currency's minimum top-up. The inverse of the backend's top-up
 * credit, so paying it buys at least `nano`.
 */
export function chargeFor(cfg: BillingConfig, nano: number, pay: PayCurrency = cfg.pay_currency, withMinimum = true): number {
  const local = pay !== 'idr' && pay !== 'usd' ? cfg.local?.[pay] : undefined
  if (local) {
    // As the backend's `charge_local_minor`: a rate (credits per unit), so float math, nudged up a cent if short.
    const minor = Math.max(0, Math.ceil((Math.max(0, nano) / 1e9 / local.rate) * 100 - 1e-6))
    const buys = (m: number) => Math.floor((m / 100) * local.rate * 1e9)
    const enough = buys(minor) >= nano ? minor : minor + 1
    return Math.max(withMinimum ? local.min : 0, enough / 100)
  }
  // Integer nano math, as the backend's `charge_idr` / `charge_usd_cents`:
  // float rounding could fall a few nano short and leave the package locked.
  const n = BigInt(Math.max(0, Math.ceil(nano)))
  const rate = BigInt(Math.round(cfg.idr_per_usd))
  const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b
  // A credit is a rupiah on IDR sites and a dollar otherwise.
  if (pay === 'usd') {
    const nanoPerCent = 10_000_000n * (isIdr() ? rate : 1n)
    return Math.max(withMinimum ? cfg.min_topup_usd : 0, Number(ceilDiv(n, nanoPerCent)) / 100)
  }
  const idrPerCredit = isIdr() ? 1n : rate
  return Math.max(withMinimum ? cfg.min_topup_idr : 0, Number(ceilDiv(n * idrPerCredit, 1_000_000_000n)))
}
