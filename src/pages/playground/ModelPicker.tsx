import { Combobox } from '@cloudflare/kumo'
import { SparkleIcon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useI18n } from '../../i18n'
import type { PublicModel } from '../../lib/api'
import { FreeBadge } from '../Models'

/** Searchable model selector listing models by name. */
export function ModelPicker({ models, value, onChange, disabled, pill }: {
  models: PublicModel[]
  value: string | null
  onChange: (slug: string) => void
  disabled?: boolean
  /** Compact borderless trigger for the composer toolbar; the list opens upward. */
  pill?: boolean
}) {
  const { t } = useI18n()
  const selected = models.find((m) => m.slug === value) ?? null
  const freeCount = models.filter((m) => m.is_free).length
  const [freeOnly, setFreeOnly] = useState(false)
  const shown = freeOnly && freeCount > 0 ? models.filter((m) => m.is_free) : models
  return (
    <Combobox
      items={shown}
      value={selected}
      disabled={disabled}
      onValueChange={(m) => m && onChange((m as PublicModel).slug)}
      itemToStringLabel={(m: PublicModel) => m.name}
      isItemEqualToValue={(a: PublicModel, b: PublicModel) => a.slug === b.slug}
      filter={(m: PublicModel, query: string) =>
        `${m.name} ${m.slug} ${m.owned_by}`.toLowerCase().includes(query.trim().toLowerCase())
      }
    >
      {/* The pill stays on one line: long names end in an ellipsis instead of wrapping. */}
      <Combobox.TriggerValue
        className={
          pill
            ? 'block h-8 w-auto max-w-[min(15rem,50vw)] truncate whitespace-nowrap rounded-full bg-transparent pr-8 pl-3 text-left leading-8 font-medium shadow-none ring-0 hover:bg-kumo-tint'
            : 'w-full min-w-0'
        }
        placeholder={t('pg.selectModel')}
      />
      <Combobox.Content className="w-[min(22rem,90vw)]" side={pill ? 'top' : 'bottom'} align="start">
        <Combobox.Input placeholder={t('pg.searchModel')} />
        {freeCount > 0 && (
          <div className="px-2 pt-2">
            <button
              type="button"
              aria-pressed={freeOnly}
              // Keep focus in the search box so the list stays open.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setFreeOnly((v) => !v)}
              className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition ${
                freeOnly
                  ? 'bg-kali text-white shadow-sm shadow-kali/30'
                  : 'border border-lumut/40 bg-lumut/10 text-lumut hover:bg-lumut/15'
              }`}
            >
              <SparkleIcon weight="fill" />
              {t('models.freeFilter', { n: freeCount })}
            </button>
          </div>
        )}
        <Combobox.Empty>{t('pg.noModelMatch')}</Combobox.Empty>
        <Combobox.List>
          {(m: PublicModel) => (
            <Combobox.Item key={m.slug} value={m}>
              {/* Name on one line (full name on hover), plus a Free pill for free models. */}
              <span className="flex min-w-0 items-center gap-2">
                <span className="min-w-0 truncate" title={m.name}>{m.name}</span>
                {m.is_free && <FreeBadge />}
              </span>
            </Combobox.Item>
          )}
        </Combobox.List>
      </Combobox.Content>
    </Combobox>
  )
}
