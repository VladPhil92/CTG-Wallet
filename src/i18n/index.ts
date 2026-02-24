/**
 * Internationalization (i18n) Setup — powered by i18next + react-i18next
 *
 * Supports: Español (es) and English (en)
 * Default: Español (fallback)
 *
 * Usage in components:
 *   import { useTranslation } from 'react-i18next'
 *   const { t } = useTranslation()
 *   <p>{t('common.loading')}</p>
 *
 * Legacy `t()` function is re-exported for non-React code.
 */

import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

import es from './es.json'
import en from './en.json'

export type Lang = 'es' | 'en'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      es: { translation: es },
      en: { translation: en },
    },
    fallbackLng: 'es',
    supportedLngs: ['es', 'en'],
    interpolation: { escapeValue: false }, // React already escapes
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'ctg_lang',
      caches: ['localStorage'],
    },
  })

export default i18n

// ── Convenience helpers (backwards-compatible) ─────────────

/** Get current language */
export function getLang(): Lang {
  return (i18n.language?.slice(0, 2) === 'en' ? 'en' : 'es') as Lang
}

/** Set language and persist */
export function setLang(lang: Lang) {
  i18n.changeLanguage(lang)
}

/** Translate a key — for non-React code. In components use useTranslation() instead. */
export function t(key: string): string {
  return i18n.t(key)
}

/** Available languages */
export const LANGUAGES: { code: Lang; label: string; flag: string }[] = [
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'en', label: 'English', flag: '🇺🇸' },
]
