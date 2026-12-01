'use client'

// The demo's two languages. Copy lives next to the component that shows it,
// as { en, th } pairs; sample messages fed to the detectors stay in Thai,
// because Thai personal data is what the library finds.
import * as React from 'react'

export type Lang = 'en' | 'th'
export const LANGS: readonly Lang[] = ['en', 'th']

/** One piece of copy in each language. */
export type Tx<T = string> = { en: T; th: T }

const LangContext = React.createContext<Lang>('en')
export const LangProvider = LangContext.Provider

export const useLang = () => React.useContext(LangContext)

/** `t({ en, th })` returns the visitor's language. */
export function useT() {
  const lang = useLang()
  return React.useCallback(<T,>(x: Tx<T>): T => x[lang], [lang])
}

const KEY = 'pdpa-demo-lang'

/** The saved choice, else English. Storage can be unavailable, so every access is guarded. */
export function useLangState() {
  const [lang, setLang] = React.useState<Lang>('en')
  React.useEffect(() => {
    let saved: string | null = null
    try {
      saved = localStorage.getItem(KEY)
    } catch {}
    if (saved === 'en' || saved === 'th') setLang(saved)
  }, [])
  React.useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const choose = React.useCallback((next: Lang) => {
    setLang(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {}
  }, [])
  return [lang, choose] as const
}
