'use client'

import { ArrowLeft, ArrowRight } from 'lucide-react'
import * as React from 'react'
import { LangSwitch } from '@/components/demo/lang-switch'
import { StepAgent } from '@/components/demo/step-agent'
import { StepAllowlist, StepAudit, StepHash } from '@/components/demo/steps-audit'
import { StepActions, StepDetect, StepOverview } from '@/components/demo/steps-detect'
import { StepPolicy, StepTokens } from '@/components/demo/steps-policy'
import { StepBrowser, StepStream } from '@/components/demo/steps-release03'
import { ThemeSwitch } from '@/components/demo/theme-switch'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { LangProvider, type Tx, useLangState } from '@/lib/i18n'
import { P } from '@/lib/pdpa'

const STEPS: { label: Tx; Step: React.ComponentType }[] = [
  { label: { en: 'Overview', th: 'ภาพรวม' }, Step: StepOverview },
  { label: { en: 'Detectors', th: 'ตัวตรวจ' }, Step: StepDetect },
  { label: { en: 'Actions', th: 'วิธีปิด' }, Step: StepActions },
  { label: { en: 'Policy', th: 'กติกา' }, Step: StepPolicy },
  { label: { en: 'Tokens', th: 'token' }, Step: StepTokens },
  { label: { en: 'Hash', th: 'hash' }, Step: StepHash },
  { label: { en: 'Shop data', th: 'ข้อมูลร้าน' }, Step: StepAllowlist },
  { label: { en: 'Audit', th: 'บันทึก' }, Step: StepAudit },
  { label: { en: 'In the browser', th: 'ในเบราว์เซอร์' }, Step: StepBrowser },
  { label: { en: 'Streaming', th: 'สตรีม' }, Step: StepStream },
  { label: { en: 'Talk to the agent', th: 'คุยกับ agent' }, Step: StepAgent },
]

export default function Page() {
  const [lang, setLang] = useLangState()
  const [current, setCurrent] = React.useState(0)
  const t = <T,>(x: Tx<T>): T => x[lang]

  // #s1 … #s11, as the old page used, so links into a step keep working.
  React.useEffect(() => {
    const fromHash = () => {
      const m = /^#s(\d+)$/.exec(window.location.hash)
      if (m) setCurrent(Math.max(0, Math.min(STEPS.length - 1, Number(m[1]) - 1)))
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [])
  const show = React.useCallback((i: number) => {
    const next = Math.max(0, Math.min(STEPS.length - 1, i))
    setCurrent(next)
    try {
      history.replaceState(null, '', `#s${next + 1}`)
    } catch {}
  }, [])
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && ['TEXTAREA', 'INPUT', 'SELECT'].includes(t.tagName)) return
      if (t?.closest('[role="radiogroup"]')) return
      if (e.key === 'ArrowRight') show(current + 1)
      if (e.key === 'ArrowLeft') show(current - 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [current, show])

  const { Step } = STEPS[current] as (typeof STEPS)[number]
  return (
    <LangProvider value={lang}>
      <div className="mx-auto max-w-[1440px] px-4 pb-12 sm:px-8">
        <header className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-x-6 gap-y-3 border-b bg-grouped/90 px-4 pt-4 pb-3 backdrop-blur sm:-mx-8 sm:px-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-[image:var(--brand-gradient)]" />
          <div className="flex min-w-0 flex-col">
            <b className="bg-[image:var(--brand-gradient)] bg-clip-text font-heading text-lg text-transparent">
              eve-pdpa-extension
            </b>
            <span className="text-sm text-muted-foreground">
              {t({
                en: `The real @mintelligence/eve-pdpa-core v${P.VERSION}, running in this browser · nothing you type leaves it, except in “Talk to the agent”`,
                th: `ใช้ @mintelligence/eve-pdpa-core v${P.VERSION} ตัวจริง ทำงานในเบราว์เซอร์นี้ · ข้อความไม่ถูกส่งออกไปไหน ยกเว้นขั้น “คุยกับ agent”`,
              })}
            </span>
          </div>
          <nav
            aria-label={t({ en: 'Demo steps', th: 'ขั้นตอนของ demo' })}
            className="order-3 -mb-1 w-full overflow-x-auto pb-1"
          >
            <SegmentedControl
              aria-label={t({ en: 'Step', th: 'ขั้นตอน' })}
              variant="brand"
              value={String(current)}
              onValueChange={(v) => show(Number(v))}
              options={STEPS.map((s, i) => ({ value: String(i), label: t(s.label) }))}
              className="w-max"
            />
          </nav>
          <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
            <LangSwitch value={lang} onChange={setLang} />
            <ThemeSwitch />
            <Button
              size="icon"
              variant="outline"
              aria-label={t({ en: 'Previous', th: 'ก่อนหน้า' })}
              disabled={current === 0}
              onClick={() => show(current - 1)}
            >
              <ArrowLeft />
            </Button>
            <span className="min-w-[3.5em] text-center text-sm tabular-nums text-muted-foreground">
              {current + 1} / {STEPS.length}
            </span>
            <Button
              size="icon"
              variant="outline"
              aria-label={t({ en: 'Next', th: 'ถัดไป' })}
              disabled={current === STEPS.length - 1}
              onClick={() => show(current + 1)}
            >
              <ArrowRight />
            </Button>
          </div>
        </header>
        <main>
          <Step key={current} />
        </main>
      </div>
    </LangProvider>
  )
}
