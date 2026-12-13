import { Badge, Button, Empty, Input, LayerCard, Loader, Select, Table, Text } from '@cloudflare/kumo'
import { BrainIcon, SealPercentIcon, CaretDownIcon, CaretUpDownIcon, CaretUpIcon, CpuIcon, EyeIcon, MagnifyingGlassIcon, RowsIcon, SparkleIcon, SquaresFourIcon } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CapabilityBadges } from '../components/Capabilities'
import { TieredPrice } from '../components/TieredPrice'
import { PageHeader } from '../components/ui'
import { api, type DiscountField, type MyModelDiscount, type PublicModel } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatFlatPrice, formatNumber, formatPricePerM, isIdr } from '../lib/format'
import { scheduleContains } from '../lib/peak'
import { useI18n } from '../i18n'

/** `price` less `pct` percent (display only; billing rounds the same way). */
const less = (price: number, pct: number) => Math.round((price * (100 - pct)) / 100)

/**
 * The model priced for a user with an admin-given discount, the way the
 * gateway bills it: every variant of a price (normal, off-peak, long) loses
 * its own part's percent; cache prices that follow the input price are
 * written out first, so the input discount never reaches cached tokens.
 */
export function withDiscount(m: PublicModel, d: MyModelDiscount): PublicModel {
  const input = d.input_discount_pct, cache = d.cache_discount_pct, output = d.output_discount_pct
  if (m.is_free || (input <= 0 && cache <= 0 && output <= 0)) return m
  const opt = (v: number | null | undefined, pct: number) => (v == null ? v : less(v, pct))
  const write = (p: number) => Math.floor((p * 5) / 4)
  const read = m.cache_read_price_nano ?? m.prompt_price_nano
  const readOff = m.cache_read_price_nano == null ? m.offpeak_cache_read_price_nano ?? m.offpeak_prompt_price_nano : m.offpeak_cache_read_price_nano
  const readLong = m.cache_read_price_nano == null ? m.long_cache_read_price_nano ?? m.long_prompt_price_nano : m.long_cache_read_price_nano
  const own = m.cache_write_price_nano != null
  const wr = m.cache_write_price_nano ?? write(m.prompt_price_nano)
  const wrOff = own ? m.offpeak_cache_write_price_nano : m.offpeak_cache_write_price_nano ?? (m.offpeak_prompt_price_nano == null ? m.offpeak_prompt_price_nano : write(m.offpeak_prompt_price_nano))
  const wrLong = own ? m.long_cache_write_price_nano : m.long_cache_write_price_nano ?? (m.long_prompt_price_nano == null ? m.long_prompt_price_nano : write(m.long_prompt_price_nano))
  return {
    ...m,
    prompt_price_nano: less(m.prompt_price_nano, input),
    offpeak_prompt_price_nano: opt(m.offpeak_prompt_price_nano, input),
    long_prompt_price_nano: opt(m.long_prompt_price_nano, input),
    completion_price_nano: less(m.completion_price_nano, output),
    offpeak_completion_price_nano: opt(m.offpeak_completion_price_nano, output),
    long_completion_price_nano: opt(m.long_completion_price_nano, output),
    cache_read_price_nano: less(read, cache),
    offpeak_cache_read_price_nano: opt(readOff, cache),
    long_cache_read_price_nano: opt(readLong, cache),
    cache_write_price_nano: less(wr, cache),
    offpeak_cache_write_price_nano: opt(wrOff, cache),
    long_cache_write_price_nano: opt(wrLong, cache),
    user_discount: { input, cache, output },
    public_price: { input: m.prompt_price_nano, cache: read, output: m.completion_price_nano },
  }
}

/** The model catalog, priced for the signed-in user when an admin gave them discounts. */
export function useModels() {
  const { me } = useAuth()
  const models = useQuery({ queryKey: ['models'], queryFn: () => api<PublicModel[]>('/models') })
  const discounts = useQuery({
    queryKey: ['model-discounts', me?.id],
    queryFn: () => api<MyModelDiscount[]>('/models/discounts'),
    enabled: !!me,
    staleTime: 60_000,
  })
  const data = useMemo(() => {
    const list = discounts.data
    if (!models.data || !list?.length) return models.data
    const bySlug = new Map(list.map((d) => [d.slug, d]))
    return models.data.map((m) => (bySlug.has(m.slug) ? withDiscount(m, bySlug.get(m.slug)!) : m))
  }, [models.data, discounts.data])
  return { ...models, data }
}

/** Percent off for one part of the price, from the user's own discount. */
const userPct = (m: PublicModel, field: DiscountField) => m.user_discount?.[field] ?? 0

/** Pill for a price the signed-in user gets cheaper than the public one. */
function YourDiscountTag({ pct }: { pct: number }) {
  const { t } = useI18n()
  return (
    <span
      title={t('models.yourDiscount')}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-lumut/12 px-1.5 py-px font-sans text-[10px] font-semibold text-lumut"
    >
      <SealPercentIcon weight="fill" size={10} />
      −{formatNumber(pct)}%
    </span>
  )
}

/** Eye-catching pill for models users can call at no charge. */
export function FreeBadge() {
  const { t } = useI18n()
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-linear-to-r from-kali to-lumut px-2 py-0.5 text-[11px] font-bold tracking-wide text-white uppercase shadow-sm shadow-kali/30">
      <SparkleIcon weight="fill" size={12} />
      {t('models.free')}
    </span>
  )
}

/** Normal and off-peak price of one part of a model's pricing. */
function prices(m: PublicModel, field: DiscountField): { peak: number; offpeak: number | null } {
  switch (field) {
    case 'input':
      return { peak: m.prompt_price_nano, offpeak: m.offpeak_prompt_price_nano ?? null }
    case 'output':
      return { peak: m.completion_price_nano, offpeak: m.offpeak_completion_price_nano ?? null }
    case 'cache': {
      const peak = m.cache_read_price_nano ?? m.prompt_price_nano
      // Without its own off-peak cache price, cached tokens follow the (off-peak) input price when there's no cache price at all.
      const offpeak = m.offpeak_cache_read_price_nano ?? (m.cache_read_price_nano == null ? m.offpeak_prompt_price_nano ?? null : null)
      return { peak, offpeak }
    }
  }
}

/** Price of one part of a model's pricing for prompts over its long-context threshold, or null. */
function longPrice(m: PublicModel, field: DiscountField): number | null {
  if (m.is_free || m.long_context_threshold == null) return null
  const input = m.long_prompt_price_nano ?? m.prompt_price_nano
  switch (field) {
    case 'input':
      return input
    case 'output':
      return m.long_completion_price_nano ?? m.completion_price_nano
    case 'cache':
      // Like billing: the long cache price, else the cache price, else the (long) input price.
      return m.long_cache_read_price_nano ?? m.cache_read_price_nano ?? input
  }
}

/** 5-minute cache-write price: the set one, else 1.25x the input price (as billed). */
const writePrice = (set: number | null | undefined, input: number) => set ?? Math.floor((input * 5) / 4)

/** Cache-write prices (normal, off-peak, long), or null when the model has none worth showing:
 * one set by the admin, or a Claude model (Anthropic bills cache writes; most others don't). */
function cacheWrite(m: PublicModel): { peak: number; offpeak: number | null; long: number | null } | null {
  if (m.is_free) return null
  const set = m.cache_write_price_nano != null || m.offpeak_cache_write_price_nano != null || m.long_cache_write_price_nano != null
  if (!set && !/anthropic|claude/i.test(`${m.owned_by} ${m.slug}`)) return null
  const peak = writePrice(m.cache_write_price_nano, m.prompt_price_nano)
  const offpeak = m.offpeak_cache_write_price_nano != null || m.offpeak_prompt_price_nano != null
    ? writePrice(m.offpeak_cache_write_price_nano ?? m.cache_write_price_nano, m.offpeak_prompt_price_nano ?? m.prompt_price_nano)
    : null
  const long = m.long_context_threshold != null
    ? writePrice(m.long_cache_write_price_nano ?? m.cache_write_price_nano, m.long_prompt_price_nano ?? m.prompt_price_nano)
    : null
  return { peak, offpeak: offpeak === peak ? null : offpeak, long: long === peak ? null : long }
}

/** 100000 → "100K", 1000000 → "1M". */
const shortTokens = (n: number) =>
  n >= 1_000_000 && n % 100_000 === 0 ? `${n / 1_000_000}M` : n >= 1_000 && n % 100 === 0 ? `${n / 1_000}K` : formatNumber(n)

/** What the price is right now (off-peak when it applies), for sorting. */
const priceNow = (m: PublicModel, field: DiscountField) => {
  const p = prices(m, field)
  return p.offpeak != null && m.offpeak_schedule && scheduleContains(m.offpeak_schedule) ? p.offpeak : p.peak
}

/** A price (peak and off-peak when they differ, with the discount label), or a green "Free". */
function Price({ m, field, align }: { m: PublicModel; field: DiscountField; align?: 'left' | 'right' }) {
  const { t } = useI18n()
  if (m.is_free) return <span className="font-sans font-semibold text-lumut">{t('models.freePrice')}</span>
  const p = prices(m, field)
  const mine = userPct(m, field)
  // The user's own discount replaces the public promo label: it is what they pay.
  const discount = !mine && m.discount_label && m.discount_on?.includes(field) ? m.discount_label : undefined
  const tiered = <TieredPrice peak={p.peak} offpeak={p.offpeak} schedule={m.offpeak_schedule} discount={discount} align={align} compact />
  const price = mine > 0 && m.public_price ? (
    <span className={`inline-flex flex-col leading-snug ${align === 'right' ? 'items-end' : 'items-start'}`}>
      {tiered}
      <span className={`mt-0.5 flex flex-wrap items-center gap-1 ${align === 'right' ? 'justify-end' : ''}`}>
        <span className="text-[11px] whitespace-nowrap text-kumo-subtle line-through">{formatPricePerM(m.public_price[field])}</span>
        <YourDiscountTag pct={mine} />
      </span>
    </span>
  ) : tiered
  const long = longPrice(m, field)
  if (long == null || m.long_context_threshold == null) return price
  const tokens = shortTokens(m.long_context_threshold)
  return (
    <span className={`inline-flex flex-col leading-snug ${align === 'right' ? 'items-end' : 'items-start'}`}>
      {price}
      <span
        className={`mt-0.5 flex flex-col text-kumo-subtle ${align === 'right' ? 'items-end' : 'items-start'}`}
        title={t('models.longHint', { tokens: formatNumber(m.long_context_threshold) })}
      >
        <span className="font-sans text-[10px] whitespace-nowrap">{t('models.longPrice', { tokens })}</span>
        <span className="whitespace-nowrap">{formatPricePerM(long)}</span>
      </span>
    </span>
  )
}

function CacheWriteLine({ m }: { m: PublicModel }) {
  const { t } = useI18n()
  const w = cacheWrite(m)
  if (!w) return null
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs" title={t('models.cacheWriteHint')}>
      <span className="text-kumo-subtle">{t('models.cacheWrite')}</span>
      <span className="font-mono text-kumo-strong">
        <TieredPrice peak={w.peak} offpeak={w.offpeak} schedule={m.offpeak_schedule} compact />
      </span>
      {w.long != null && m.long_context_threshold != null && (
        <span className="text-kumo-subtle">
          · {t('models.longPrice', { tokens: shortTokens(m.long_context_threshold) })} <span className="font-mono">{formatPricePerM(w.long)}</span>
        </span>
      )}
      <span className="text-[10px] text-kumo-subtle">({t('models.cacheWriteHint')})</span>
    </div>
  )
}

function ModelCard({ m }: { m: PublicModel }) {
  const { t } = useI18n()
  // Peak and off-peak prices need more room: two per row unless the card itself is wide
  // (a container query, since in the 3-column grid a card is narrow on a wide screen).
  const tiered = !m.is_free && (!!m.offpeak_schedule || m.long_context_threshold != null)
  return (
    <LayerCard className={m.is_free ? 'ring-2 ring-lumut/45' : undefined}>
      <LayerCard.Primary className="@container flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Text bold truncate>{m.name}</Text>
            <Text variant="mono-secondary" truncate>{m.slug}</Text>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            {m.is_free && <FreeBadge />}
            {m.owned_by && <Badge variant="outline">{m.owned_by}</Badge>}
          </div>
        </div>
        <CapabilityBadges vision={m.supports_vision} reasoning={m.supports_reasoning} mode={m.mode} zdr={m.zdr} />
        {m.description && <Text variant="secondary" size="sm">{m.description}</Text>}
        <UserLimits m={m} />
        <MinCharge m={m} />
        <dl className={`mt-auto grid gap-2 border-t border-kumo-hairline pt-3 text-xs ${tiered ? 'grid-cols-2 gap-y-3 @2xl:grid-cols-4' : isIdr() ? 'grid-cols-2 gap-y-3' : 'grid-cols-4'}`}>
          <div>
            <dt className="text-kumo-subtle">{t('models.input')}</dt>
            <dd className="font-mono text-kumo-strong"><Price m={m} field="input" /></dd>
          </div>
          <div>
            <dt className="text-kumo-subtle">{t('models.output')}</dt>
            <dd className="font-mono text-kumo-strong"><Price m={m} field="output" /></dd>
          </div>
          <div>
            <dt className="text-kumo-subtle">{t('models.cacheRead')}</dt>
            <dd className="font-mono text-kumo-strong"><Price m={m} field="cache" /></dd>
          </div>
          <div>
            <dt className="text-kumo-subtle">{t('models.context')}</dt>
            <dd className="font-mono text-kumo-strong">{m.context_length > 0 ? formatNumber(m.context_length) : '—'}</dd>
          </div>
        </dl>
        <CacheWriteLine m={m} />
      </LayerCard.Primary>
    </LayerCard>
  )
}

/** The model's minimum charge per request, when it has one. */
function MinCharge({ m }: { m: PublicModel }) {
  const { t } = useI18n()
  if (m.is_free || !m.min_charge_nano || m.min_charge_nano <= 0) return null
  return (
    <Text variant="secondary" size="xs" title={t('models.minChargeHint')}>
      {t('models.minCharge', { price: formatFlatPrice(m.min_charge_nano) })}
    </Text>
  )
}

/** The model's per-user rate limits, when it has any. */
function UserLimits({ m }: { m: PublicModel }) {
  const { t } = useI18n()
  const parts = [
    m.user_rpm_limit != null && t('models.limitRpm', { n: formatNumber(m.user_rpm_limit) }),
    m.user_tpm_limit != null && t('models.limitTpm', { n: formatNumber(m.user_tpm_limit) }),
    m.user_max_parallel != null && t('models.limitParallel', { n: formatNumber(m.user_max_parallel) }),
  ].filter(Boolean)
  if (parts.length === 0) return null
  return (
    <Text variant="secondary" size="xs" title={t('models.limitsHint')}>
      {t('models.limits')}: {parts.join(' · ')}
    </Text>
  )
}

/** Price sort and Vision/Thinking filters are built but hidden for now. */
const SHOW_LIST_CONTROLS = false
const SORTS = ['default', 'price-asc', 'price-desc'] as const
type Sort = (typeof SORTS)[number]

/** Input plus output price per 1M tokens, the usual way to compare model cost. */
const blendedPrice = (m: PublicModel) => priceNow(m, 'input') + priceNow(m, 'output')

function ToggleChip({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <Button size="sm" variant={active ? 'primary' : 'secondary'} icon={icon} aria-pressed={active} onClick={onClick}>
      {children}
    </Button>
  )
}

type View = 'card' | 'table'
const VIEW_KEY = 'sumorouter.models.view'

/** Table columns that can be sorted by clicking their header. */
const COLUMNS = ['model', 'provider', 'input', 'output', 'cache', 'context'] as const
type Column = (typeof COLUMNS)[number]
type Dir = 'asc' | 'desc'
type ColumnSort = { col: Column; dir: Dir } | null

const byName = (a: PublicModel, b: PublicModel) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })

function compareBy(col: Column, a: PublicModel, b: PublicModel): number {
  switch (col) {
    case 'model':
      return byName(a, b)
    case 'provider':
      return (a.owned_by ?? '').localeCompare(b.owned_by ?? '', undefined, { sensitivity: 'base' })
    case 'input':
    case 'output':
    case 'cache':
      return priceNow(a, col) - priceNow(b, col)
    case 'context':
      return a.context_length - b.context_length
  }
}

/** Clickable header: asc, then desc, then back to the default order. */
function SortHead({ col, sort, onSort, align, children }: { col: Column; sort: ColumnSort; onSort: (s: ColumnSort) => void; align?: 'right'; children: ReactNode }) {
  const dir = sort?.col === col ? sort.dir : null
  const next: ColumnSort = dir === null ? { col, dir: 'asc' } : dir === 'asc' ? { col, dir: 'desc' } : null
  const Icon = dir === 'asc' ? CaretUpIcon : dir === 'desc' ? CaretDownIcon : CaretUpDownIcon
  return (
    <Table.Head className={align === 'right' ? 'text-right' : undefined} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
      <button
        type="button"
        onClick={() => onSort(next)}
        className={`inline-flex cursor-pointer items-center gap-1 select-none hover:text-kumo-strong ${align === 'right' ? 'flex-row-reverse' : ''}`}
      >
        {children}
        <Icon size={12} className={dir ? 'text-kumo-strong' : 'text-kumo-subtle opacity-60'} />
      </button>
    </Table.Head>
  )
}

/** Desktop list: one row per model with prices side by side. */
function ModelTable({ models, sort, onSort }: { models: PublicModel[]; sort: ColumnSort; onSort: (s: ColumnSort) => void }) {
  const { t } = useI18n()
  const head = { sort, onSort }
  const num = 'text-right font-mono text-sm text-kumo-strong'
  return (
    <LayerCard>
      <LayerCard.Primary className="p-0">
        <Table>
          <Table.Header>
            <Table.Row>
              <SortHead col="model" {...head}>{t('col.model')}</SortHead>
              <SortHead col="provider" {...head}>{t('models.provider')}</SortHead>
              <SortHead col="input" align="right" {...head}>{t('models.input')}</SortHead>
              <SortHead col="output" align="right" {...head}>{t('models.output')}</SortHead>
              <SortHead col="cache" align="right" {...head}>{t('models.cacheRead')}</SortHead>
              <SortHead col="context" align="right" {...head}>{t('models.context')}</SortHead>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {models.map((m) => (
              <Table.Row key={m.slug}>
                <Table.Cell>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Text bold>{m.name}</Text>
                    {m.is_free && <FreeBadge />}
                    <CapabilityBadges vision={m.supports_vision} reasoning={m.supports_reasoning} mode={m.mode} zdr={m.zdr} />
                  </div>
                  {m.name !== m.slug && <Text variant="mono-secondary">{m.slug}</Text>}
                  {m.description && <p className="mt-1 max-w-md text-xs text-kumo-subtle line-clamp-2" title={m.description}>{m.description}</p>}
                  <MinCharge m={m} />
                </Table.Cell>
                <Table.Cell>{m.owned_by ? <Badge variant="outline">{m.owned_by}</Badge> : '—'}</Table.Cell>
                <Table.Cell className={num}><Price m={m} field="input" align="right" /></Table.Cell>
                <Table.Cell className={num}><Price m={m} field="output" align="right" /></Table.Cell>
                <Table.Cell className={num}><Price m={m} field="cache" align="right" /></Table.Cell>
                <Table.Cell className={num}>{m.context_length > 0 ? formatNumber(m.context_length) : '—'}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </LayerCard.Primary>
    </LayerCard>
  )
}

/** Card / table switch, desktop only (phones always get cards). */
function ViewToggle({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const { t } = useI18n()
  const btn = (v: View, icon: ReactNode, label: string) => (
    <Button size="sm" variant={view === v ? 'secondary' : 'ghost'} shape="square" icon={icon} aria-label={label} aria-pressed={view === v} onClick={() => onChange(v)} />
  )
  return (
    <div className="ml-auto hidden items-center gap-0.5 rounded-lg border border-kumo-line p-0.5 md:flex" role="group" aria-label={t('models.view')}>
      {btn('card', <SquaresFourIcon />, t('models.viewCards'))}
      {btn('table', <RowsIcon />, t('models.viewTable'))}
    </div>
  )
}

export function ModelList({ limit }: { limit?: number }) {
  const { data = [], isLoading } = useModels()
  const [q, setQ] = useState('')
  const { t } = useI18n()
  const [view, setViewState] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'card'))
  const setView = (v: View) => {
    setViewState(v)
    localStorage.setItem(VIEW_KEY, v)
  }
  // Sort and capability filters live in the URL so a filtered view can be shared.
  const [params, setParams] = useSearchParams()
  const sort: Sort =
    SHOW_LIST_CONTROLS && (SORTS as readonly string[]).includes(params.get('sort') ?? '') ? (params.get('sort') as Sort) : 'default'
  const vision = SHOW_LIST_CONTROLS && params.get('vision') === '1'
  const thinking = SHOW_LIST_CONTROLS && params.get('thinking') === '1'
  const freeOnly = params.get('free') === '1'
  const freeCount = data.filter((m) => m.is_free).length
  const setParam = (key: string, value: string | null) => setParamsMany({ [key]: value })
  const setParamsMany = (values: Record<string, string | null>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        for (const [key, value] of Object.entries(values)) {
          if (value == null) next.delete(key)
          else next.set(key, value)
        }
        return next
      },
      { replace: true },
    )
  // Column sort from the table headers, also kept in the URL (?by=input&dir=desc).
  const by = params.get('by')
  const columnSort: ColumnSort =
    by && (COLUMNS as readonly string[]).includes(by) ? { col: by as Column, dir: params.get('dir') === 'desc' ? 'desc' : 'asc' } : null
  const setColumnSort = (s: ColumnSort) => setParamsMany({ by: s?.col ?? null, dir: s?.dir === 'desc' ? 'desc' : null })

  const matches = data
    .filter((m) => `${m.slug} ${m.name} ${m.owned_by} ${m.description ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .filter((m) => (!vision || m.supports_vision) && (!thinking || m.supports_reasoning) && (!freeOnly || m.is_free))
  // A column sort wins; otherwise free models first, then by model name. Ties fall back to name.
  matches.sort((a, b) => {
    if (columnSort) return (columnSort.dir === 'asc' ? 1 : -1) * compareBy(columnSort.col, a, b) || byName(a, b)
    if (sort === 'default') return Number(!!b.is_free) - Number(!!a.is_free) || byName(a, b)
    return (sort === 'price-asc' ? 1 : -1) * (blendedPrice(a) - blendedPrice(b))
  })
  const filtered = matches.slice(0, limit)
  const discounted = data.filter((m) => m.user_discount).length
  const narrowed = q.trim() !== '' || vision || thinking || freeOnly

  return (
    <div className="space-y-4">
      {!limit && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-kumo-subtle" />
            <Input aria-label={t('models.search')} placeholder={t('models.search')} value={q} onChange={(e) => setQ(e.target.value)} className="w-full pl-9" />
          </div>
          {SHOW_LIST_CONTROLS && (
            <>
              <Select
                aria-label={t('models.sort')}
                className="min-w-48"
                value={sort}
                onValueChange={(v) => setParam('sort', v === 'default' ? null : (v as string))}
                items={{ default: t('models.sortDefault'), 'price-asc': t('models.sortPriceAsc'), 'price-desc': t('models.sortPriceDesc') }}
              />
              <ToggleChip active={vision} onClick={() => setParam('vision', vision ? null : '1')} icon={<EyeIcon />}>{t('cap.vision')}</ToggleChip>
              <ToggleChip active={thinking} onClick={() => setParam('thinking', thinking ? null : '1')} icon={<BrainIcon />}>{t('cap.thinking')}</ToggleChip>
            </>
          )}
          {freeCount > 0 && (
            <button
              type="button"
              aria-pressed={freeOnly}
              onClick={() => setParam('free', freeOnly ? null : '1')}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition ${
                freeOnly
                  ? 'bg-kali text-white shadow-sm shadow-kali/30'
                  : 'border border-lumut/40 bg-lumut/10 text-lumut hover:bg-lumut/15'
              }`}
            >
              <SparkleIcon weight="fill" />
              {t('models.freeFilter', { n: freeCount })}
            </button>
          )}
          {!isLoading && (
            <Text variant="secondary" size="sm">
              <span className="sm:ml-1">{t(narrowed ? 'models.countFiltered' : 'models.count', { n: matches.length, total: data.length })}</span>
            </Text>
          )}
          <ViewToggle view={view} onChange={setView} />
        </div>
      )}
      {!limit && discounted > 0 && (
        <div className="flex items-start gap-2.5 rounded-lg border border-lumut/30 bg-lumut/5 px-4 py-3 text-sm text-kumo-default">
          <SealPercentIcon weight="fill" size={18} className="mt-px shrink-0 text-lumut" />
          <span>{t('models.yourDiscountBanner', { n: discounted })}</span>
        </div>
      )}
      {isLoading ? (
        <div className="grid place-items-center py-16"><Loader /></div>
      ) : filtered.length === 0 ? (
        <Empty icon={<CpuIcon size={40} />} title={t('models.emptyTitle')} description={t(vision || thinking || freeOnly ? 'models.emptyFilterDesc' : 'models.emptyDesc')} />
      ) : (
        <>
          {view === 'table' && (
            <div className="hidden md:block">
              <ModelTable models={filtered} sort={columnSort} onSort={setColumnSort} />
            </div>
          )}
          <div className={`grid gap-4 md:grid-cols-2 xl:grid-cols-3 ${view === 'table' ? 'md:hidden' : ''}`}>
            {filtered.map((m) => <ModelCard key={m.slug} m={m} />)}
          </div>
        </>
      )}
    </div>
  )
}

export default function Models() {
  const { t } = useI18n()
  return (
    <>
      <PageHeader title={t('models.title')} description={t('models.subtitle')} />
      <ModelList />
    </>
  )
}
