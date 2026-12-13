import { Button, Empty, LayerCard, Loader, Pagination, Select, Tabs, Text, TimeseriesChart } from '@cloudflare/kumo'
import { ChartLineUpIcon, LightningIcon } from '@phosphor-icons/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/ui'
import { PeriodFilter, TimezoneNote, usePeriod } from '../components/PeriodFilter'
import { getLocale, useI18n } from '../i18n'
import { useTimezone } from '../lib/timezone'
import { api, billingConfigQuery, type LogPage, type UsageFilters, type UsageLog, type UsageSummary } from '../lib/api'
import { echarts, chartColor } from '../lib/echarts'
import { RequestDetailDialog } from './RequestDetailDialog'
import {
  cacheHitPercent,
  formatCompact,
  formatIdrEstimate,
  formatNumber,
  currencyCode,
  formatByCurrency,
  formatChartMoney,
  formatTotal,
  isIdr,
  moneyParts,
  nanoToUsd,
} from '../lib/format'
import { useColorMode } from '../lib/theme'

const PER_PAGE = 25
const ALL = 'all'
type Metric = 'tokens' | 'requests' | 'cost'

/** Period plus key/model filters, all kept in the URL. */
function useUsageFilters() {
  const period = usePeriod()
  const [params] = useSearchParams()
  const key = params.get('key') ?? ALL
  const model = params.get('model') ?? ALL
  const set = (patch: Record<string, string | null>) =>
    period.set(Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === ALL ? null : v])))
  const query = new URLSearchParams({ from: period.from.toISOString(), to: period.to.toISOString() })
  if (key !== ALL) query.set('key', key)
  if (model !== ALL) query.set('model', model)
  return { ...period, key, model, query: query.toString(), set }
}

// ---------------- request logs ----------------

/** Times are shown in the admin-configured zone, like the period and chart. */
const shortTime = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString(getLocale(), { timeZone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function StatusDot({ log }: { log: UsageLog }) {
  const ok = log.status_code < 400
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-xs ${ok ? 'text-kumo-subtle' : 'text-kumo-danger'}`}>
      <span className={`size-1.5 rounded-full ${ok ? 'bg-kumo-success' : 'bg-kumo-danger'}`} />
      {log.status_code}
    </span>
  )
}

/** Input → output tokens with the cache hit rate, e.g. `1,000 (40% cached) → 2,000`. */
function TokenFlow({ log }: { log: UsageLog }) {
  const pct = cacheHitPercent(log.cached_tokens, log.prompt_tokens)
  return (
    <span className="font-mono text-xs whitespace-nowrap">
      {formatNumber(log.prompt_tokens)}
      <span className={pct > 0 ? 'text-kumo-success' : 'text-kumo-subtle'}> ({pct.toFixed(0)}% cached)</span>
      <span className="text-kumo-subtle"> → </span>
      {formatNumber(log.completion_tokens)}
    </span>
  )
}

/** Cost in the currency it was charged in, with the estimate in the other one underneath, e.g. `~ Rp 250`. */
function CostStack({ nano, epoch, rate }: { nano: number; epoch: number; rate?: number }) {
  const { real, estimate } = moneyParts(nano, epoch, 'precise', 2, rate)
  return (
    <div className="text-right whitespace-nowrap">
      <div className="font-mono text-sm text-kumo-strong">{real}</div>
      {estimate && <div className="text-xs text-kumo-subtle">{estimate.replace(/^~/, '~ ')}</div>}
    </div>
  )
}

const formatTps = (tps: number | null) => (tps == null ? '—' : `${Math.round(tps)} t/s`)

function KeyLabel({ log }: { log: UsageLog }) {
  const { t } = useI18n()
  if (log.source === 'playground') return <span className="truncate rounded bg-kumo-tint px-1.5 py-0.5 text-[11px] text-kumo-subtle">{t('usage.playground')}</span>
  return <span className="truncate text-xs text-kumo-subtle">{log.api_key_name ?? '—'}</span>
}

function RequestLogs({ query, rate }: { query: string; rate?: number }) {
  const { t } = useI18n()
  const tz = useTimezone()
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  // Back to page 1 whenever the filters change.
  const [lastQuery, setLastQuery] = useState(query)
  if (lastQuery !== query) {
    setLastQuery(query)
    setPage(1)
  }
  const { data, isLoading } = useQuery({
    queryKey: ['usage', 'logs', query, page],
    queryFn: () => api<LogPage>(`/usage/logs?${query}&limit=${PER_PAGE}&offset=${(page - 1) * PER_PAGE}`),
    placeholderData: keepPreviousData,
  })
  const logs = data?.items ?? []
  const th = 'px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wide text-kumo-subtle'

  return (
    <LayerCard className="min-w-0">
      <LayerCard.Secondary className="flex items-center justify-between">
        <span className="font-medium">{t('usage.logs')}</span>
        {data && <Text variant="secondary" size="xs">{t('usage.logsCount', { n: formatNumber(data.total) })}</Text>}
      </LayerCard.Secondary>
      <LayerCard.Primary className="p-0">
        {isLoading ? (
          <div className="grid place-items-center py-10"><Loader /></div>
        ) : logs.length === 0 ? (
          <Empty size="sm" icon={<ChartLineUpIcon size={32} />} title={t('activity.emptyTitle')} description={t('activity.emptyDesc')} />
        ) : (
          <>
            {/* Mobile: model and cost on top, details underneath. */}
            <ul className="divide-y divide-kumo-hairline md:hidden">
              {logs.map((l) => (
                <li
                  key={l.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelected(l.id)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelected(l.id)}
                  className="flex cursor-pointer items-start justify-between gap-3 px-4 py-2 active:bg-kumo-tint/60"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusDot log={l} />
                      <span className="truncate font-mono text-sm text-kumo-strong">{l.model_slug}</span>
                    </div>
                    {/* One line: time, speed, then the key name (truncated if long). */}
                    <div className="flex min-w-0 items-center gap-x-1.5 text-xs whitespace-nowrap text-kumo-subtle">
                      <span className="shrink-0">{shortTime(l.created_at, tz)}</span>
                      {l.tps != null && <span className="shrink-0 font-mono">· {formatTps(l.tps)}</span>}
                      <span className="shrink-0">·</span>
                      <span className="flex min-w-0"><KeyLabel log={l} /></span>
                    </div>
                    <TokenFlow log={l} />
                  </div>
                  <CostStack nano={l.cost_nano} epoch={l.epoch} rate={rate} />
                </li>
              ))}
            </ul>

            {/* Desktop: one dense row per request. */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="border-b border-kumo-hairline">
                  <tr>
                    <th className={th}>{t('col.time')}</th>
                    <th className={th}>{t('col.model')}</th>
                    <th className={th}>{t('col.key')}</th>
                    <th className={th}>{t('col.tokens')}</th>
                    <th className={`${th} text-right`}>{t('pg.statTps')}</th>
                    <th className={`${th} text-right`}>{t('col.cost')}</th>
                    <th className={th}>{t('col.status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-kumo-hairline">
                  {logs.map((l) => (
                    <tr
                      key={l.id}
                      tabIndex={0}
                      onClick={() => setSelected(l.id)}
                      onKeyDown={(e) => e.key === 'Enter' && setSelected(l.id)}
                      className="cursor-pointer transition-colors hover:bg-kumo-tint/60 focus-visible:bg-kumo-tint/60 focus-visible:outline-none"
                    >
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-kumo-subtle">{shortTime(l.created_at, tz)}</td>
                      <td className="max-w-56 px-3 py-2"><span className="block truncate font-mono text-kumo-strong">{l.model_slug}</span></td>
                      <td className="max-w-36 px-3 py-2"><KeyLabel log={l} /></td>
                      <td className="px-3 py-2"><TokenFlow log={l} /></td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-xs text-kumo-subtle">{formatTps(l.tps)}</td>
                      <td className="px-3 py-2"><CostStack nano={l.cost_nano} epoch={l.epoch} rate={rate} /></td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          <StatusDot log={l} />
                          {l.streamed && <LightningIcon size={12} className="text-kumo-subtle" aria-label="stream" />}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data && data.total > PER_PAGE && (
              <div className="flex justify-center border-t border-kumo-hairline px-4 py-2.5 sm:justify-end">
                <Pagination page={page} setPage={setPage} perPage={PER_PAGE} totalCount={data.total} />
              </div>
            )}
          </>
        )}
      </LayerCard.Primary>
      <RequestDetailDialog id={selected} rate={rate} onClose={() => setSelected(null)} />
    </LayerCard>
  )
}

// ---------------- charts & breakdown ----------------

function UsageChart({ summary }: { summary: UsageSummary }) {
  const { t } = useI18n()
  const { isDark } = useColorMode()
  const [metric, setMetric] = useState<Metric>('tokens')
  const hourly = summary.bucket === 'hour'
  // Buckets come back as local wall-clock time without an offset; parse as local.
  const ts = (bucket: string) => new Date(bucket).getTime()
  const color = (i: number) => chartColor(i, isDark)

  const data = useMemo(() => {
    const pts = summary.series
    if (metric === 'tokens') {
      return [
        { name: t('usage.seriesInput'), color: color(0), data: pts.map((p) => [ts(p.bucket), p.prompt_tokens] as [number, number]) },
        { name: t('usage.seriesOutput'), color: color(1), data: pts.map((p) => [ts(p.bucket), p.completion_tokens] as [number, number]) },
        { name: t('usage.seriesCached'), color: color(2), data: pts.map((p) => [ts(p.bucket), p.cached_tokens] as [number, number]) },
      ]
    }
    if (metric === 'requests') {
      return [{ name: t('usage.requests'), color: color(0), data: pts.map((p) => [ts(p.bucket), p.requests] as [number, number]) }]
    }
    return [{ name: t('usage.seriesCost', { cur: currencyCode() }), color: color(0), data: pts.map((p) => [ts(p.bucket), nanoToUsd(p.cost_nano)] as [number, number]) }]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, metric, t, isDark])

  const tick = (v: number) =>
    new Date(v).toLocaleString(getLocale(), hourly ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' })
  const tooltipTime = (v: number) =>
    new Date(v).toLocaleString(getLocale(), hourly ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { dateStyle: 'medium' })
  const valueFormat = (v: number) => (metric === 'cost' ? formatChartMoney(v) : formatCompact(v))

  return (
    <LayerCard className="min-w-0 garis-tepi">
      <LayerCard.Secondary className="flex flex-wrap items-center justify-between gap-2 rounded-t-[calc(var(--radius)-1.5px)] border-b border-kumo-hairline bg-kertas-2/70 px-4">
        <span className="font-display text-[1.05rem] font-medium text-kali-dalam dark:text-kumo-strong">{t('usage.chartTitle')}</span>
        <Tabs
          size="sm"
          value={metric}
          onValueChange={(v) => setMetric(v as Metric)}
          tabs={[
            { value: 'tokens', label: t('usage.tabTokens') },
            { value: 'requests', label: t('usage.tabRequests') },
            { value: 'cost', label: t('usage.tabCost') },
          ]}
        />
      </LayerCard.Secondary>
      <LayerCard.Primary>
        <TimeseriesChart
          key={`${metric}-${getLocale()}`}
          echarts={echarts}
          type={metric === 'tokens' ? 'line' : 'bar'}
          data={data}
          height={280}
          isDarkMode={isDark}
          gradient={metric === 'tokens'}
          yAxisTickFormat={valueFormat}
          tooltipValueFormat={valueFormat}
          yAxisMinInterval={metric === 'cost' ? undefined : 1}
          xAxisTickFormat={tick}
          tooltipTimestampFormat={tooltipTime}
        />
        {metric === 'tokens' && (
          <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-kumo-subtle">
            {data.map((s) => (
              <span key={s.name} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: s.color }} /> {s.name}
              </span>
            ))}
          </div>
        )}
      </LayerCard.Primary>
    </LayerCard>
  )
}

/** Headline number for one metric. The first tile is the deep-teal hero, like the reference dashboard. */
function Metric({ label, value, sub, hero }: { label: string; value: string; sub?: string; hero?: boolean }) {
  return (
    <div
      className={
        hero
          ? 'flex flex-col gap-2 rounded-2xl bg-kumo-deep p-5 text-kumo-on-deep shadow-[4px_4px_0_0_var(--kunyit)]'
          : 'flex flex-col gap-2 rounded-2xl border border-kumo-line bg-kumo-base p-5'
      }
    >
      <div className={`text-sm ${hero ? 'text-kumo-on-deep/70' : 'text-kumo-subtle'}`}>{label}</div>
      <div className={`angka font-display text-[1.9rem] font-medium leading-none ${hero ? 'text-kumo-on-deep' : 'text-kali-dalam dark:text-kumo-strong'}`}>{value}</div>
      {sub && <div className={`truncate text-xs ${hero ? 'text-kumo-water-on-deep' : 'text-kumo-subtle'}`}>{sub}</div>}
    </div>
  )
}

// ---------------- page ----------------


export default function Usage() {
  const { t } = useI18n()
  const f = useUsageFilters()
  const tz = f.tz
  const { data: options } = useQuery({ queryKey: ['usage', 'filters'], queryFn: () => api<UsageFilters>('/usage/filters') })
  const { data: billing } = useQuery(billingConfigQuery)
  const summary = useQuery({
    queryKey: ['usage', 'summary', f.query, tz],
    queryFn: () => api<UsageSummary>(`/usage/summary?${f.query}&tz=${encodeURIComponent(tz)}`),
    placeholderData: keepPreviousData,
  })
  // Rupiah deployments have no second currency to estimate in.
  const rate = isIdr() ? undefined : billing?.idr_per_usd
  const s = summary.data
  const totals = s?.totals

  const keyItems: Record<string, string> = { [ALL]: t('usage.allKeys'), playground: t('usage.playground') }
  for (const k of options?.keys ?? []) keyItems[k.id] = k.revoked ? `${k.name} ${t('usage.revoked')}` : k.name
  const modelItems: Record<string, string> = { [ALL]: t('usage.allModels') }
  for (const m of options?.models ?? []) modelItems[m] = m
  const filtered = f.key !== ALL || f.model !== ALL

  return (
    <>
      <PageHeader title={t('nav.usage')} titleNote={<TimezoneNote tz={f.tz} />} description={t(isIdr() ? 'usage.subtitleIdr' : 'usage.subtitle')} />

      {/* Filters: period, API key, model (and dates for a custom period). */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <PeriodFilter f={f} />
        <Select aria-label={t('usage.allKeys')} className="min-w-40" value={f.key} onValueChange={(v) => f.set({ key: v as string })} items={keyItems} />
        <Select aria-label={t('usage.allModels')} className="min-w-40" value={f.model} onValueChange={(v) => f.set({ model: v as string })} items={modelItems} />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => f.set({ key: null, model: null })}>{t('usage.clearFilters')}</Button>
        )}
      </div>

      {summary.error ? (
        <Text variant="error">{(summary.error as Error).message}</Text>
      ) : !s || !totals ? (
        <div className="grid place-items-center py-24"><Loader /></div>
      ) : (
        <div className="space-y-6">
          {/* Totals for the period. */}
          <div className="grid gap-3 sm:grid-cols-3">
            <Metric
              hero
              label={t('usage.totalCost')}
              value={formatTotal(totals.cost_nano, s.estimated)}
              sub={[
                s.estimated ? formatByCurrency(s.by_currency) : rate != null ? formatIdrEstimate(nanoToUsd(totals.cost_nano), rate) : null,
                t('usage.logsCount', { n: formatNumber(totals.requests) }),
              ]
                .filter(Boolean)
                .join(' · ')}
            />
            <Metric
              label={t('usage.inputTokens')}
              value={formatCompact(totals.prompt_tokens)}
              sub={t('usage.cachedPct', { pct: cacheHitPercent(totals.cached_tokens, totals.prompt_tokens).toFixed(0) })}
            />
            <Metric
              label={t('usage.outputTokens')}
              value={formatCompact(totals.completion_tokens)}
              sub={totals.avg_tps != null ? t('usage.avgTpsSub', { tps: formatNumber(Math.round(totals.avg_tps)) }) : undefined}
            />
          </div>

          {/* Remount per filter so no tooltip from the previous data lingers. */}
          <UsageChart key={f.query} summary={s} />

          <RequestLogs query={f.query} rate={rate} />
        </div>
      )}
    </>
  )
}
