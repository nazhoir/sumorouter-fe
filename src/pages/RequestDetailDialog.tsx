import { Badge, Button, ClipboardText, Dialog, Loader, Text } from '@cloudflare/kumo'
import { LockSimpleIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { DIALOG_FIT } from '../components/ui'
import { getLocale, useI18n } from '../i18n'
import { api, type UsageLogDetail } from '../lib/api'
import { useTimezone } from '../lib/timezone'
import { cacheHitPercent, formatNumber, moneyParts } from '../lib/format'

const fullTime = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleString(getLocale(), {
    timeZone, year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
  })

/** The provider's error reply, indented when it is JSON. */
const prettyBody = (body: string) => {
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
}

const formatMs = (ms: number | null) => (ms == null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`)

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-[11px] font-medium uppercase tracking-wide text-kumo-subtle">{title}</h3>
      <dl className="divide-y divide-kumo-hairline rounded-lg border border-kumo-hairline">{children}</dl>
    </section>
  )
}

function Row({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-1.5 text-sm">
      <dt className="shrink-0 text-kumo-subtle">{label}</dt>
      <dd className={`min-w-0 text-right break-all text-kumo-strong ${mono ? 'font-mono text-xs leading-5' : ''}`}>{children}</dd>
    </div>
  )
}

type AnyDetail = UsageLogDetail

/**
 * Request metadata in the spirit of LiteLLM's spend logs; opened from a request log row.
 */
export function RequestDetailDialog({ id, rate, onClose }: { id: string | null; rate?: number; onClose: () => void }) {
  const { t } = useI18n()
  const { data, isLoading, isError } = useQuery({
    queryKey: ['usage', 'log', id],
    queryFn: () => api<AnyDetail>(`/usage/logs/${id}`),
    enabled: id != null,
    staleTime: Infinity,
  })

  return (
    <Dialog.Root open={id != null} onOpenChange={(open) => !open && onClose()}>
      <Dialog className={DIALOG_FIT} size="lg">
        <div className="flex items-center justify-between gap-4 border-b border-kumo-hairline px-5 py-3">
          <Dialog.Title className="text-base font-semibold">{t('req.title')}</Dialog.Title>
          <Dialog.Close render={(p) => <Button {...p} variant="ghost" shape="square" size="sm" icon={<XIcon />} aria-label={t('common.close')} />} />
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {isLoading ? (
            <div className="grid place-items-center py-10"><Loader /></div>
          ) : isError || !data ? (
            <Text variant="secondary">{t('req.loadError')}</Text>
          ) : (
            <Detail log={data} rate={rate} />
          )}
        </div>
      </Dialog>
    </Dialog.Root>
  )
}

function Detail({ log, rate }: { log: AnyDetail; rate?: number }) {
  const { t } = useI18n()
  const tz = useTimezone()
  const failed = log.status_code >= 400
  const pct = cacheHitPercent(log.cached_tokens, log.prompt_tokens)
  const { upstream_error: upstreamError, failover, ...rest } = log.request_params ?? {}
  const params = Object.entries(rest)
  const cost = log.cost_breakdown
  // What the user paid, in the currency it was charged in; the other currency is only an estimate.
  const usd = (nano: number) => {
    const { real, estimate } = moneyParts(nano, log.epoch, 'precise', 2, rate)
    return (
      <span className="font-mono text-xs">
        {real}
        {estimate && <span className="text-kumo-subtle"> · {estimate}</span>}
      </span>
    )
  }

  return (
    <>
      {/* Status, model and headline numbers. */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={failed ? 'destructive' : 'secondary'}>
          <span className={`mr-1.5 inline-block size-1.5 rounded-full ${failed ? 'bg-current' : 'bg-kumo-success'}`} />
          {log.status_code}
        </Badge>
        <span className="truncate font-mono text-sm text-kumo-strong">{log.model_slug}</span>
      </div>

      {failed && (
        <div className="rounded-lg border border-kumo-danger/40 bg-kumo-danger/5 p-3">
          <div className="mb-1 flex items-center gap-1.5 text-sm font-medium text-kumo-danger">
            <WarningCircleIcon size={16} /> {t('req.error')}
            {log.error_type && <span className="font-mono text-xs font-normal">· {log.error_type}</span>}
          </div>
          <pre className="max-h-48 overflow-auto font-mono text-xs whitespace-pre-wrap break-words text-kumo-strong">
            {log.error_message ?? '—'}
          </pre>
          {upstreamError && (
            <div className="mt-3 border-t border-kumo-danger/20 pt-2">
              <div className="mb-1 text-xs font-medium text-kumo-subtle">
                {t('req.upstream')}
                {upstreamError.status != null && <span className="font-mono"> · HTTP {upstreamError.status}</span>}
                {upstreamError.error === 'unreachable' && <span> · {t('req.unreachable')}</span>}
              </div>
              {upstreamError.body && (
                <pre className="max-h-64 overflow-auto font-mono text-xs whitespace-pre-wrap break-words text-kumo-strong">
                  {prettyBody(upstreamError.body)}
                </pre>
              )}
            </div>
          )}
          {failover && failover.length > 0 && (
            <div className="mt-3 border-t border-kumo-danger/20 pt-2">
              <div className="mb-1 text-xs font-medium text-kumo-subtle">{t('req.failover')}</div>
              <ul className="space-y-0.5 font-mono text-xs text-kumo-strong">
                {failover.map((hop, i) => (
                  <li key={i}>
                    {hop.provider ?? `#${i + 1}`} →{' '}
                    {hop.status != null ? `HTTP ${hop.status}` : hop.error === 'unreachable' ? t('req.unreachable') : (hop.error ?? '—')}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <Section title={t('req.overview')}>
        <Row label={t('req.id')} mono><ClipboardText text={log.id} size="sm" /></Row>
        {log.upstream_id && <Row label={t('req.upstreamId')} mono>{log.upstream_id}</Row>}
        <Row label={t('req.source')}>
          {log.source === 'playground' ? t('usage.playground') : t('req.apiKey', { name: log.api_key_name ?? '—' })}
        </Row>
        <Row label={t('req.stream')}>{log.streamed ? t('req.yes') : t('req.no')}</Row>
        {log.finish_reason && <Row label={t('req.finishReason')} mono>{log.finish_reason}</Row>}
      </Section>

      <Section title={t('req.timing')}>
        <Row label={t('req.start')}>{fullTime(log.started_at, tz)}</Row>
        <Row label={t('req.end')}>{fullTime(log.created_at, tz)}</Row>
        <Row label={t('req.latency')} mono>{formatMs(log.latency_ms)}</Row>
        {log.streamed && <Row label={t('req.ttft')} mono>{formatMs(log.ttft_ms)}</Row>}
        {log.tps != null && <Row label={t('req.tps')} mono>{Math.round(log.tps)} t/s</Row>}
      </Section>

      <Section title={t('req.tokensCost')}>
        <Row label={t('req.input')} mono>{formatNumber(log.prompt_tokens)}</Row>
        <Row label={t('req.cached')} mono>
          {formatNumber(log.cached_tokens)} <span className={pct > 0 ? 'text-kumo-success' : 'text-kumo-subtle'}>({pct.toFixed(0)}%)</span>
        </Row>
        {log.cache_write_tokens > 0 && <Row label={t('req.cacheWrite')} mono>{formatNumber(log.cache_write_tokens)}</Row>}
        <Row label={t('req.output')} mono>{formatNumber(log.completion_tokens)}</Row>
        {log.reasoning_tokens > 0 && <Row label={t('req.reasoning')} mono>{formatNumber(log.reasoning_tokens)}</Row>}
        <Row label={t('req.total')} mono>{formatNumber(log.prompt_tokens + log.completion_tokens)}</Row>
        {failed ? (
          <Row label={t('req.costTotal')}><span className="text-xs text-kumo-subtle">{t('req.notBilled')}</span></Row>
        ) : (
          <>
            {cost && (
              <>
                <Row label={t('req.costInput')}>{usd(cost.input)}</Row>
                {cost.cache_read > 0 && <Row label={t('req.costCache')}>{usd(cost.cache_read)}</Row>}
                {(cost.cache_write ?? 0) > 0 && <Row label={t('req.costCacheWrite')}>{usd(cost.cache_write ?? 0)}</Row>}
                <Row label={t('req.costOutput')}>{usd(cost.output)}</Row>
                {(cost.minimum ?? 0) > 0 && <Row label={t('req.costMinimum')}>{usd(cost.minimum ?? 0)}</Row>}
              </>
            )}
            {(cost?.free_tokens ?? 0) > 0 && (
              <Row label={t('req.freeTokens')}>
                <span className="font-mono text-xs text-lumut">{formatNumber(cost?.free_tokens ?? 0)}</span>
              </Row>
            )}
            <Row label={t('req.costTotal')}>
              {usd(log.cost_nano)}
              {cost?.offpeak && <span className="ml-1.5 rounded-full bg-arus/15 px-1.5 py-px text-[11px] font-medium text-kali">{t('peak.offpeakRate')}</span>}
              {cost?.user_discount && <span className="ml-1.5 rounded-full bg-lumut/12 px-1.5 py-px text-[11px] font-medium text-lumut">{t('udisc.badge')}</span>}
            </Row>
          </>
        )}
      </Section>

      <Section title={t('req.params')}>
        {params.length === 0 ? (
          <div className="px-3 py-1.5 text-sm text-kumo-subtle">{t('req.paramsEmpty')}</div>
        ) : (
          params.map(([k, v]) => <Row key={k} label={k} mono>{typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}</Row>)
        )}
      </Section>

      {(log.client_ip || log.user_agent) && (
        <Section title={t('req.client')}>
          {log.client_ip && <Row label={t('req.ip')} mono>{log.client_ip}</Row>}
          {log.user_agent && <Row label={t('req.userAgent')} mono>{log.user_agent}</Row>}
        </Section>
      )}

      <p className="flex items-start gap-1.5 text-xs text-kumo-subtle">
        <LockSimpleIcon size={14} className="mt-px shrink-0" /> {t('req.privacy')}
      </p>
    </>
  )
}
