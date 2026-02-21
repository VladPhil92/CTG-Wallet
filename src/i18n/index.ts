/**
 * Internationalization (i18n) Setup
 * 
 * Lightweight i18n that works without react-i18next.
 * When react-i18next is installed, this can be replaced with the standard setup.
 * 
 * Supports: Español (es) and English (en)
 * Default: Español
 */

import es from './es.json'
import en from './en.json'

type Lang = 'es' | 'en'
type Translations = typeof es

const translations: Record<Lang, Translations> = { es, en }

// Detect language from localStorage or browser
function detectLanguage(): Lang {
  const stored = localStorage.getItem('ctg_lang')
  if (stored === 'es' || stored === 'en') return stored

  const browserLang = navigator.language.slice(0, 2)
  return browserLang === 'en' ? 'en' : 'es' // Default to Spanish
}

let currentLang: Lang = detectLanguage()

/**
 * Get current language
 */
export function getLang(): Lang {
  return currentLang
}

/**
 * Set language and persist
 */
export function setLang(lang: Lang) {
  currentLang = lang
  localStorage.setItem('ctg_lang', lang)
}

/**
 * Translate a key path like "common.loading" or "errors.network"
 */
export function t(key: string): string {
  const parts = key.split('.')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let result: any = translations[currentLang]

  for (const part of parts) {
    if (result && typeof result === 'object' && part in result) {
      result = result[part]
    } else {
      // Fallback to Spanish if key not found in current lang
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let fallback: any = translations['es']
      for (const p of parts) {
        if (fallback && typeof fallback === 'object' && p in fallback) {
          fallback = fallback[p]
        } else {
          return key // Key not found anywhere
        }
      }
      return typeof fallback === 'string' ? fallback : key
    }
  }

  return typeof result === 'string' ? result : key
}

/**
 * Available languages
 */
export const LANGUAGES: { code: Lang; label: string }[] = [
  { code: 'es', label: 'Español' },
  { code: 'en', label: 'English' },
]

export type { Lang }
