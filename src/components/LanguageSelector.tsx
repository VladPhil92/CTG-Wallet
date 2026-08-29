/**
 * LanguageSelector — Toggle between ES and EN
 * Uses react-i18next under the hood.
 */

import { useTranslation } from 'react-i18next'
import { LANGUAGES, type Lang } from '@/i18n'
import { T } from '@/components/ui/tokens'

export function LanguageSelector() {
  const { i18n } = useTranslation()
  const current = (i18n.language?.slice(0, 2) === 'en' ? 'en' : 'es') as Lang

  return (
    <div style={{ display: 'flex', gap: 8 }}>
      {LANGUAGES.map(({ code, label, flag }) => {
        const isActive = code === current
        return (
          <button
            key={code}
            onClick={() => i18n.changeLanguage(code)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 10,
              border: `1px solid ${isActive ? T.gold : T.brd}`,
              background: isActive ? `${T.gold}15` : 'transparent',
              color: isActive ? T.gold : T.w60,
              fontSize: 13,
              fontWeight: isActive ? 600 : 400,
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <span style={{ fontSize: 16 }}>{flag}</span>
            {label}
          </button>
        )
      })}
    </div>
  )
}
