'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import * as React from 'react'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useT } from '@/lib/i18n'

declare global {
  interface Window {
    pdpaTheme?: { get: () => string; set: (choice: string) => void }
  }
}

const OPTIONS = [
  { value: 'light', icon: Sun, label: { en: 'Light', th: 'สว่าง' } },
  { value: 'system', icon: Monitor, label: { en: 'System', th: 'ตามเครื่อง' } },
  { value: 'dark', icon: Moon, label: { en: 'Dark', th: 'มืด' } },
]

/** Light · system · dark. The choice is kept in this browser only. */
export function ThemeSwitch() {
  const t = useT()
  const [choice, setChoice] = React.useState<string | undefined>(undefined)
  React.useEffect(() => setChoice(window.pdpaTheme?.get() ?? 'system'), [])
  return (
    <SegmentedControl
      aria-label={t({ en: 'Theme', th: 'ธีม' })}
      value={choice ?? 'system'}
      onValueChange={(v) => {
        window.pdpaTheme?.set(v)
        setChoice(v)
      }}
      options={OPTIONS.map(({ value, icon: Icon, label: tx }) => {
        const label = t(tx)
        return {
          value,
          label: (
            <span className="inline-flex items-center gap-1.5" title={label}>
              <Icon className="size-4" aria-hidden />
              <span className="max-sm:sr-only">{label}</span>
            </span>
          ),
        }
      })}
    />
  )
}
