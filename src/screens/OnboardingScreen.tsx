import { useState } from 'react'
import { T, fs, br } from '@/components/ui/tokens'
import { Button } from '@/components/ui/primitives'

interface Props {
  onDone: () => void
}

const SLIDES = [
  {
    emoji:    '🌐',
    title:    'Bienvenido a CTG One Wallet',
    subtitle: 'Una sola identidad para tu experiencia CTG One.',
    body:     'Tu cuenta CTG One es la identidad principal. Esta app funciona como cliente web, PWA y móvil de la misma plataforma, sin crear una segunda cuenta financiera independiente.',
  },
  {
    emoji:    '🔐',
    title:    'Tu wallet se preserva',
    subtitle: 'Privy protege las llaves; CTG One verifica la identidad.',
    body:     'Las wallets existentes se vinculan mediante un proceso verificado. La aplicación nunca sustituye silenciosamente una dirección registrada ni crea una wallet nueva como solución automática ante una discrepancia.',
  },
  {
    emoji:    '◎',
    title:    'Cada saldo tiene una fuente de verdad',
    subtitle: 'COP en CTG One. Cripto en blockchain.',
    body:     'El saldo COP, KYC y la actividad reconciliada provienen de CTG One. Los activos cripto se verifican en blockchain. Recargas, firma y otras capacidades solo aparecen cuando sus controles canónicos las habilitan.',
  },
]

export default function OnboardingScreen({ onDone }: Props) {
  const [slide, setSlide] = useState(0)
  const isLast = slide === SLIDES.length - 1
  const s = SLIDES[slide]

  const completeTutorial = () => {
    // Tutorial state is UX-only. Canonical identity, balances, KYC and signing
    // authorization are enforced outside this screen and never derive from it.
    localStorage.setItem('ctg_onboarded', '1')
    onDone()
  }

  const handleNext = () => {
    if (isLast) completeTutorial()
    else setSlide(prev => prev + 1)
  }

  return (
    <div
      className="fade-in"
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        padding: '32px 28px 28px',
        background: `linear-gradient(180deg, ${T.bg} 0%, ${T.bg1} 100%)`,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 24 }}>
        <button
          onClick={completeTutorial}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: fs.xs, color: T.w25, padding: 4 }}
        >
          Omitir tutorial
        </button>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div
          className="fade-in"
          key={slide}
          style={{
            width: 96, height: 96, borderRadius: '50%',
            background: T.goldD, border: `1px solid ${T.brd}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 46, marginBottom: 32,
            boxShadow: '0 0 48px rgba(201,169,78,0.14)',
          }}
        >
          {s.emoji}
        </div>

        <h1
          className="fade-in"
          key={`t-${slide}`}
          style={{
            fontSize: fs['2xl'], fontWeight: 700, color: T.w,
            margin: '0 0 10px', textAlign: 'center', lineHeight: 1.2,
          }}
        >
          {s.title}
        </h1>

        <p style={{ fontSize: fs.md, color: T.gold, fontWeight: 600, margin: '0 0 20px', textAlign: 'center' }}>
          {s.subtitle}
        </p>

        <p style={{ fontSize: fs.sm, color: T.w60, textAlign: 'center', lineHeight: 1.65, maxWidth: 300, margin: 0 }}>
          {s.body}
        </p>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 7, marginBottom: 28 }}>
        {SLIDES.map((_, i) => (
          <div
            key={i}
            onClick={() => setSlide(i)}
            style={{
              width: i === slide ? 20 : 7, height: 7, borderRadius: br.full,
              background: i === slide ? T.gold : T.w15,
              cursor: 'pointer',
              transition: 'width 0.25s ease, background 0.25s ease',
            }}
          />
        ))}
      </div>

      <Button
        label={isLast ? 'Entrar a CTG One Wallet' : 'Siguiente'}
        onClick={handleNext}
      />

      <p style={{ fontSize: fs.xs, color: T.w15, textAlign: 'center', marginTop: 14 }}>
        CTG One Wallet · Identidad canónica protegida
      </p>
    </div>
  )
}
