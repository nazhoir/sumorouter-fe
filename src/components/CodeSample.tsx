import { CheckIcon, CopyIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useI18n } from '../i18n'
import { useBranding } from '../lib/branding'

/**
 * Where clients reach the AI API: `/v1` under the API host. The dashboard and
 * the API sit on different hosts (app.* vs api.*), and branding's Site URL is
 * the dashboard, so the API host comes from VITE_API_URL; without it we fall
 * back to the dashboard's own origin, which Pages proxies to the backend.
 * Anthropic clients such as Claude Code take the origin only.
 */
const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

export function useApiBase() {
  const { site_url } = useBranding()
  const origin = API_ORIGIN || (site_url || window.location.origin).replace(/\/+$/, '')
  return { origin, base: `${origin}/v1` }
}

/** Syntax tinting in the KaliRouter code-block colours, without a highlighting library. */
function tint(code: string) {
  const token = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?<![\w"])#.*$|(?<![:\w])\/\/.*$|\b(?:curl|import|from|const|await|new|return|export|def|print)\b|\b\d[\d_.]*\b|-[A-Z]\b|--[a-z-]+)/gm
  const out: { t: string; k?: string }[] = []
  let end = 0
  for (const m of code.matchAll(token)) {
    const i = m.index ?? 0
    if (i > end) out.push({ t: code.slice(end, i) })
    const s = m[0]
    let k = 'text-arus'
    if (s.startsWith('"') || s.startsWith("'")) k = 'text-[#f3c98b]'
    else if (s.startsWith('#') || s.startsWith('//')) k = 'text-kumo-on-deep/40 italic'
    else if (/^\d/.test(s)) k = 'text-[#f08c6c]'
    else if (s.startsWith('-')) k = 'text-kunyit'
    out.push({ t: s, k })
    end = i + s.length
  }
  if (end < code.length) out.push({ t: code.slice(end) })
  return out
}

/** Deep-teal code panel with traffic-light dots, a copy button and an optional language label. */
export function CodeSample({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false)
  const { t } = useI18n()
  const copy = () =>
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  return (
    <div className="group relative overflow-hidden rounded-2xl border-[1.5px] border-kumo-deep bg-kumo-deep text-kumo-on-deep">
      <div className="flex items-center justify-between border-b border-kumo-on-deep/10 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="flex gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-bata" />
            <span className="size-2.5 rounded-full bg-kunyit" />
            <span className="size-2.5 rounded-full bg-arus" />
          </span>
          {lang && <span className="font-mono text-xs text-kumo-on-deep/60">{lang}</span>}
        </div>
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs text-kumo-on-deep/70 transition-colors hover:bg-kumo-on-deep/10 hover:text-kumo-on-deep"
          aria-label={t('common.copyCode')}
        >
          {copied ? <CheckIcon /> : <CopyIcon />} {t(copied ? 'common.copied' : 'common.copy')}
        </button>
      </div>
      <pre className="skrol-tipis overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-kumo-on-deep">
        <code>
          {tint(code).map((p, i) => (
            <span key={i} className={p.k}>{p.t}</span>
          ))}
        </code>
      </pre>
    </div>
  )
}
