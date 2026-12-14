import { Banner, Button, ClipboardText, LayerCard, LinkButton, Meter, Select, Tabs, Text } from '@cloudflare/kumo'
import {
  ArrowRightIcon,
  BookOpenIcon,
  ChartLineUpIcon,
  ChatsCircleIcon,
  CheckIcon,
  CpuIcon,
  InfoIcon,
  KeyIcon,
  PlusIcon,
  PuzzlePieceIcon,
  ShieldCheckIcon,
  WalletIcon,
  type Icon,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CodeSample, useApiBase } from '../components/CodeSample'
import { Maskot, PageHeader } from '../components/ui'
import { useI18n, type MessageKey } from '../i18n'
import { api, billingConfigQuery, type KeyPage, type LogPage } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useBranding } from '../lib/branding'
import { formatBalance, formatIdr, formatMinor, formatPricePerM, formatUsdCents, isIdr } from '../lib/format'
import { isLocalCurrency, topupLimits } from '../lib/payment'
import { TopUpDialog } from './Credits'
import { KeyDialog } from './Keys'
import { useModels } from './Models'

const ERRORS = ['400', '401', '402', '403', '404', '429', '502'] as const

export function ErrorCodes() {
  const { t } = useI18n()
  return (
    <LayerCard>
      <LayerCard.Primary className="divide-y divide-kumo-hairline p-0">
        {ERRORS.map((code) => (
          <div key={code} className="flex gap-4 px-4 py-2.5 text-sm">
            <span className="w-10 shrink-0 font-mono font-medium text-kumo-strong">{code}</span>
            <span className="text-kumo-subtle">{t(`docs.err${code}`)}</span>
          </div>
        ))}
      </LayerCard.Primary>
    </LayerCard>
  )
}

type Lang = 'curl' | 'python' | 'typescript' | 'claude'

const NEXT: { href: string; Icon: Icon; title: MessageKey; desc: MessageKey }[] = [
  { href: '/integrations', Icon: PuzzlePieceIcon, title: 'qs.nextIntegrations', desc: 'qs.nextIntegrationsDesc' },
  { href: '/usage', Icon: ChartLineUpIcon, title: 'qs.nextUsage', desc: 'qs.nextUsageDesc' },
  { href: '/keys', Icon: KeyIcon, title: 'qs.nextKeys', desc: 'qs.nextKeysDesc' },
  { href: '/models', Icon: CpuIcon, title: 'qs.nextModels', desc: 'qs.nextModelsDesc' },
  { href: '/billing', Icon: WalletIcon, title: 'qs.nextCredits', desc: 'qs.nextCreditsDesc' },
]

/** e.g. "Sumo Router" -> SUMO_ROUTER_API_KEY */
const envName = (site: string) => `${site.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'ROUTER'}_API_KEY`

const ENDPOINTS: { method: string; path: string; label: MessageKey }[] = [
  { method: 'POST', path: '/chat/completions', label: 'qs.epChat' },
  { method: 'POST', path: '/responses', label: 'qs.epResponses' },
  { method: 'POST', path: '/messages', label: 'qs.epMessages' },
  { method: 'GET', path: '/models', label: 'qs.epModels' },
]

function sample(lang: Lang, model: string, env: string, API_BASE: string, origin: string, fastModel: string) {
  if (lang === 'claude') {
    // Claude Code appends /v1/messages itself, so the base URL is the bare origin.
    return `export ANTHROPIC_BASE_URL="${origin}"
export ANTHROPIC_AUTH_TOKEN="$${env}"
export ANTHROPIC_MODEL="${model}"
export ANTHROPIC_DEFAULT_HAIKU_MODEL="${fastModel}"

claude`
  }
  if (lang === 'curl') {
    return `curl ${API_BASE}/chat/completions \\
  -H "Authorization: Bearer $${env}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${model}",
    "messages": [{"role": "user", "content": "Halo!"}]
  }'`
  }
  if (lang === 'python') {
    return `import os
from openai import OpenAI

client = OpenAI(base_url="${API_BASE}", api_key=os.environ["${env}"])

resp = client.chat.completions.create(
    model="${model}",
    messages=[{"role": "user", "content": "Halo!"}],
)
print(resp.choices[0].message.content)
print(resp.usage)  # tokens and cost (usage.cost, USD)

# The Responses API works too:
# client.responses.create(model="${model}", input="Halo!")`
  }
  return `import OpenAI from 'openai'

const client = new OpenAI({ baseURL: '${API_BASE}', apiKey: process.env.${env} })

const stream = await client.chat.completions.create({
  model: '${model}',
  messages: [{ role: 'user', content: 'Halo!' }],
  stream: true,
})
for await (const chunk of stream) process.stdout.write(chunk.choices[0]?.delta?.content ?? '')`
}

const INSTALL: Record<Lang, string | null> = {
  curl: null,
  python: 'pip install openai',
  typescript: 'npm install openai',
  claude: 'npm install -g @anthropic-ai/claude-code',
}

/** One numbered step; turns into a check once done. */
function Step({ n, done, title, desc, action, children, last }: {
  n: number
  done: boolean
  title: string
  desc: ReactNode
  action?: ReactNode
  children?: ReactNode
  last?: boolean
}) {
  return (
    <li className="relative flex gap-4">
      {/* Rail connecting the step markers. */}
      {!last && <span className="absolute top-9 bottom-0 left-[15px] w-px bg-kumo-hairline" aria-hidden />}
      <span
        className={`relative z-[1] grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${
          done ? 'langkah-selesai' : 'border border-kumo-line bg-kumo-base text-kumo-strong'
        }`}
      >
        {done ? <CheckIcon weight="bold" /> : n}
      </span>
      <div className={`min-w-0 flex-1 space-y-3 ${last ? '' : 'pb-8'}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-xl space-y-1">
            <h2 className={`font-semibold ${done ? 'text-kumo-subtle' : 'text-kumo-strong'}`}>{title}</h2>
            <div className="text-sm text-kumo-subtle">{desc}</div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
        {children}
      </div>
    </li>
  )
}

function NextCard({ href, icon, title, desc }: { href: string; icon: ReactNode; title: string; desc: string }) {
  return (
    <Link
      to={href}
      className="group flex items-start gap-3 rounded-xl border border-kumo-line bg-kumo-base p-4 transition hover:border-kumo-brand/40 hover:bg-kumo-tint/40"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-kumo-tint text-kumo-strong">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 font-medium text-kumo-strong">
          {title}
          <ArrowRightIcon size={14} className="opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
        </span>
        <span className="block text-sm text-kumo-subtle">{desc}</span>
      </span>
    </Link>
  )
}

export default function QuickStart() {
  const { t } = useI18n()
  const { me } = useAuth()
  const { site_name } = useBranding()
  const { data: cfg } = useQuery(billingConfigQuery)
  // Only the count is needed here.
  const { data: keyPage } = useQuery({ queryKey: ['keys', 'count'], queryFn: () => api<KeyPage>('/keys?limit=1') })
  const keyCount = keyPage?.total
  const { data: logs } = useQuery({ queryKey: ['usage', 'logs', 'first'], queryFn: () => api<LogPage>('/usage/logs?limit=1') })
  const { data: models = [] } = useModels()
  const [lang, setLang] = useState<Lang>('python')
  const [pickedModel, setPickedModel] = useState<string | null>(null)

  const balance = me?.balance_nano ?? 0
  const hasCredit = balance > 0
  const hasKey = (keyCount ?? 0) > 0
  const hasRequest = (logs?.total ?? 0) > 0
  const doneCount = [hasCredit, hasKey, hasRequest].filter(Boolean).length
  const env = envName(site_name)
  // Default to the cheapest model so a first test costs next to nothing.
  const cheapest = [...models].sort((a, b) => a.prompt_price_nano + a.completion_price_nano - (b.prompt_price_nano + b.completion_price_nano))[0]
  const model = pickedModel ?? cheapest?.slug ?? 'gpt-5-mini'
  const modelInfo = models.find((m) => m.slug === model)
  // Claude Code's background tasks: the cheapest model keeps them inexpensive.
  const fastModel = cheapest?.slug ?? model
  const endpoint = useApiBase()
  const allDone = doneCount === 3

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={me?.name ? t('qs.greeting', { name: me.name.split(' ')[0] }) : t('nav.quickstart')}
        description={t('qs.subtitle')}
        actions={<div className="hidden sm:block"><Maskot pose="sapa" size={112} /></div>}
      />

      {/* Progress through the three setup steps. */}
      <LayerCard className="mb-8">
        <LayerCard.Primary className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <Meter label={t(allDone ? 'qs.allDone' : 'qs.progress')} value={doneCount} max={3} customValue={`${doneCount}/3`} showValue />
          </div>
          <div className="flex gap-6 sm:ml-6 sm:border-l sm:border-kumo-hairline sm:pl-6">
            <div>
              <Text variant="secondary" size="xs">{t('header.balance')}</Text>
              <div className="font-mono font-semibold text-kumo-strong">{formatBalance(balance)}</div>
            </div>
            <div>
              <Text variant="secondary" size="xs">{t('nav.apiKeys')}</Text>
              <div className="font-mono font-semibold text-kumo-strong">{keyCount ?? '—'}</div>
            </div>
          </div>
        </LayerCard.Primary>
      </LayerCard>

      <ol className="mb-10">
        <Step
          n={1}
          done={hasCredit}
          title={t('qs.s1Title')}
          desc={
            hasCredit
              ? t('qs.s1Done', { balance: formatBalance(balance) })
              : cfg
                ? cfg.pay_currency === 'usd'
                  ? t('qs.s1DescUsdPay', { min: formatUsdCents(cfg.min_topup_usd * 100) })
                  : isLocalCurrency(cfg.pay_currency)
                    ? t('qs.s1DescLocalPay', { method: cfg.payment_method, min: formatMinor(cfg.pay_currency, topupLimits(cfg, cfg.pay_currency).min * 100) })
                    : t(isIdr() ? 'qs.s1DescIdr' : 'qs.s1Desc', { min: formatIdr(cfg.min_topup_idr), rate: formatIdr(cfg.idr_per_usd) })
                : t('qs.s1DescShort')
          }
          action={
            cfg &&
            (hasCredit ? (
              <LinkButton href="/billing" variant="ghost" size="sm">{t('qs.viewCredits')}</LinkButton>
            ) : (
              <TopUpDialog cfg={cfg} />
            ))
          }
        />

        <Step
          n={2}
          done={hasKey}
          title={t('qs.s2Title')}
          desc={hasKey ? t('qs.s2Done', { n: keyCount ?? 0 }) : t('qs.s2Desc')}
          action={
            <KeyDialog
              trigger={
                <Button variant={hasKey ? 'secondary' : 'primary'} size={hasKey ? 'sm' : 'base'} icon={<PlusIcon />}>
                  {t(hasKey ? 'qs.anotherKey' : 'keys.create')}
                </Button>
              }
            />
          }
        >
          <div className="space-y-2 rounded-lg border border-kumo-hairline bg-kumo-recessed/40 p-3">
            <div className="flex items-center gap-1.5 text-sm font-medium text-kumo-strong">
              <ShieldCheckIcon size={16} /> {t('qs.keyTipsTitle')}
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-kumo-subtle">
              <li>{t('qs.keyTip1', { env })}</li>
              <li>{t('qs.keyTip2')}</li>
              <li>{t('qs.keyTip3')}</li>
            </ul>
            <CodeSample lang="bash" code={`export ${env}="sk-..."`} />
          </div>
        </Step>

        <Step
          n={3}
          done={hasRequest}
          last
          title={t('qs.s3Title')}
          desc={hasRequest ? t('qs.s3Done') : t('qs.s3Desc')}
          action={<LinkButton href="/playground" variant="ghost" size="sm" icon={<ChatsCircleIcon />}>{t('qs.tryPlayground')}</LinkButton>}
        >
          <div className="space-y-4">
            <div className="max-w-xl space-y-4">
              <div className="space-y-1.5">
                <Text size="sm" bold>{t('docs.baseUrl')}</Text>
                <ClipboardText text={endpoint.base} size="sm" />
                {/* Every endpoint shares the same base URL and API key. */}
                <ul className="divide-y divide-kumo-hairline rounded-lg border border-kumo-hairline text-sm">
                  {ENDPOINTS.map((e) => (
                    <li key={e.path} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-3 py-2">
                      <span className="w-10 shrink-0 font-mono text-[11px] font-semibold text-kumo-subtle">{e.method}</span>
                      <span className="font-mono text-kumo-strong">/v1{e.path}</span>
                      <span className="text-xs text-kumo-subtle">{t(e.label)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {models.length > 0 && (
                <div className="space-y-1.5">
                  <Select
                    label={t('qs.model')}
                    className="w-full"
                    value={model}
                    onValueChange={(v) => setPickedModel(v as string)}
                    items={Object.fromEntries(models.map((m) => [m.slug, m.name]))}
                  />
                  {modelInfo && (
                    <Text variant="secondary" size="xs">
                      in {formatPricePerM(modelInfo.prompt_price_nano)} · out {formatPricePerM(modelInfo.completion_price_nano)}
                    </Text>
                  )}
                </div>
              )}
            </div>
            <Tabs
              variant="underline"
              value={lang}
              onValueChange={(v) => setLang(v as Lang)}
              tabs={[
                { value: 'python', label: 'Python' },
                { value: 'typescript', label: 'TypeScript' },
                { value: 'curl', label: 'cURL' },
                { value: 'claude', label: 'Claude Code' },
              ]}
            />
            {INSTALL[lang] && <CodeSample lang="bash" code={INSTALL[lang]} />}
            <CodeSample lang={lang === 'curl' || lang === 'claude' ? 'bash' : lang} code={sample(lang, model, env, endpoint.base, endpoint.origin, fastModel)} />
            <Banner icon={<InfoIcon weight="fill" />} title={t('docs.formatTitle')} description={t('docs.formatBody')} />
          </div>
        </Step>
      </ol>

      <section className="mb-10 space-y-3">
        <Text variant="heading" as="h2">{t('qs.nextTitle')}</Text>
        <div className="grid gap-3 sm:grid-cols-2">
          {NEXT.map(({ href, Icon, title, desc }) => (
            <NextCard key={href} href={href} icon={<Icon size={18} />} title={t(title)} desc={t(desc)} />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BookOpenIcon size={18} className="text-kumo-subtle" />
          <Text variant="heading" as="h2">{t('docs.errorsTitle')}</Text>
        </div>
        <ErrorCodes />
      </section>
    </div>
  )
}
