import { useEffect, useMemo, useState } from 'react'
import enLocale from '../../locale/en.json' with { type: 'json' }
import viLocale from '../../locale/vi.json' with { type: 'json' }
import type { ClientContext, ClientLocaleService, SupportedLocale, TranslatorFn } from './types.ts'

export const LOCALE_NAMESPACE = 'gaip-translation'

function flattenDict(
  input: Record<string, unknown>,
  prefix = '',
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(input)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') {
      result[fullKey] = value
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenDict(value as Record<string, unknown>, fullKey))
    }
  }
  return result
}

export const VI_DICT: Record<string, string> = flattenDict(viLocale as Record<string, unknown>)
export const EN_DICT: Record<string, string> = flattenDict(enLocale as Record<string, unknown>)

const DICTS: Record<SupportedLocale, Record<string, string>> = {
  vi: VI_DICT,
  en: EN_DICT,
}

function getLocaleService(ctx: ClientContext | undefined): ClientLocaleService | undefined {
  if (!ctx) return undefined
  if (typeof ctx.get === 'function') {
    try {
      const resolved = ctx.get('locale')
      if (resolved && typeof resolved === 'object') {
        return resolved as ClientLocaleService
      }
    } catch (_err) {
      // Optional locale service unavailable in isolated runtime.
    }
  }
  return ctx.locale
}

function resolveLocaleCode(raw: string | undefined): SupportedLocale {
  if (!raw) return 'vi'
  const normalized = raw.trim().toLowerCase()
  if (normalized.startsWith('en')) return 'en'
  return 'vi'
}

/** Detect active UI locale (`'vi'` or `'en'`) from platform locale service or document language. */
export function detectLocale(ctx?: ClientContext): SupportedLocale {
  const localeService = getLocaleService(ctx)
  const snapshotActive =
    typeof localeService?.getSnapshot === 'function'
      ? localeService.getSnapshot()?.active
      : undefined
  const active =
    snapshotActive ??
    (typeof localeService?.getLocale === 'function' ? localeService.getLocale() : undefined) ??
    (typeof localeService?.getLanguage === 'function' ? localeService.getLanguage() : undefined) ??
    localeService?.language ??
    (typeof document !== 'undefined' ? document.documentElement?.lang : undefined)

  return resolveLocaleCode(active)
}

function interpolate(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_match, token: string) => {
    const replacement = params[token]
    return replacement === undefined ? `{${token}}` : String(replacement)
  })
}

/** Create a translator function bound to a specific locale (`'vi'` or `'en'`). */
export function createTranslator(locale: SupportedLocale = 'vi'): TranslatorFn {
  const dict = DICTS[locale] ?? VI_DICT
  return (key: string, params?: Record<string, string | number>): string => {
    const template = dict[key] ?? VI_DICT[key] ?? EN_DICT[key] ?? key
    return interpolate(template, params)
  }
}

/** Register flattened `vi` and `en` dictionaries into the platform locale service when available. */
export function registerPluginLocales(ctx?: ClientContext): () => void {
  const localeService = getLocaleService(ctx)
  if (localeService && typeof localeService.register === 'function') {
    const disposer = localeService.register(LOCALE_NAMESPACE, {
      vi: VI_DICT,
      en: EN_DICT,
    })
    if (typeof disposer === 'function') {
      return disposer
    }
  }
  return () => {}
}

/** React hook returning a reactive translator that updates whenever the platform language switches. */
export function useTranslator(ctx?: ClientContext): {
  locale: SupportedLocale
  t: TranslatorFn
} {
  const [locale, setLocale] = useState<SupportedLocale>(() => detectLocale(ctx))

  useEffect(() => {
    const update = () => {
      const next = detectLocale(ctx)
      setLocale((prev) => (prev === next ? prev : next))
    }
    update()

    const unsubscribers: Array<() => void> = []
    const localeService = getLocaleService(ctx)
    if (localeService && typeof localeService.subscribe === 'function') {
      const unsub = localeService.subscribe(update)
      if (typeof unsub === 'function') unsubscribers.push(unsub)
    }
    if (ctx && typeof ctx.on === 'function') {
      const off = ctx.on('locale/change', update)
      if (typeof off === 'function') unsubscribers.push(off)
    }

    return () => {
      for (const unsub of unsubscribers) {
        unsub()
      }
    }
  }, [ctx])

  const t = useMemo(() => createTranslator(locale), [locale])
  return { locale, t }
}
