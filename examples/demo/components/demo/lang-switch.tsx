'use client'

import { Languages } from 'lucide-react'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { LANGS, type Lang, useT } from '@/lib/i18n'

const NAMES: Record<Lang, { long: string; short: string }> = {
  en: { long: 'English', short: 'EN' },
  th: { long: 'ไทย', short: 'TH' },
}

/** English · Thai. The choice is kept in this browser only. */
export function LangSwitch({ value, onChange }: { value: Lang; onChange: (lang: Lang) => void }) {
  const t = useT()
  return (
    <SegmentedControl
      aria-label={t({ en: 'Language', th: 'ภาษา' })}
      value={value}
      onValueChange={(v) => onChange(v as Lang)}
      options={LANGS.map((l, i) => ({
        value: l,
        label: (
          <span className="inline-flex items-center gap-1.5" lang={l} title={NAMES[l].long}>
            {i === 0 ? <Languages className="size-4" aria-hidden /> : null}
            <span className="max-sm:hidden">{NAMES[l].long}</span>
            <span className="sm:hidden">{NAMES[l].short}</span>
          </span>
        ),
      }))}
    />
  )
}
