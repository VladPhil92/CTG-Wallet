import { useState } from 'react'
import { T, fs, br } from '@/components/ui/tokens'
import { Button } from '@/components/ui/primitives'

interface Props {
  onDone: () => void
}

const SLIDES = [
  {
    emoji:    '🌐',
    title:    '¡Bienvenido a CTG Wallet!',
    subtitle: 'Tu puerta de entrada al ecosistema CTG One en Cartagena, Colombia.',
    body:     'CTG One Corporation es un ecosistema de 10 unidades de negocio impulsado por tecnología blockchain. Con CTG Wallet puedes guardar, enviar y hacer crecer tus activos digitales de manera segura.',
  },
  {
    emoji:    '💎',
    title:    'Tu wallet, tus reglas',
    subtitle: 'Sin frases semilla. Sin complicaciones.',
    body:     'Usamos tecnología MPC (Multi-Party Computation) de nivel bancario. Solo necesitas tu correo o teléfono para acceder. Puedes hacer swap entre cripto, retirar a tu banco colombiano en COP, USD o EUR, y mucho más.',
  },
  {
    emoji:    '🚀',
    title:    'Empieza en segundos',
    subtitle: 'Tu wallet ya está lista.',
    body:     'Recibe CTG gratis participando en el ecosistema. Compra, vende o intercambia activos. Retira a Bancolombia, Davivienda o Nequi directamente desde la app.',
  },
]

export default function OnboardingScreen({ onDone }: Props) {
  const [slide, setSlide] = useState(0)
  const isLast = slide === SLIDES.length - 1
  const s = SLIDES[slide]

  const handleNext = () => {
    if (isLast) {
      localStorage.setItem('ctg_onboarded', '1')
      onDone()
    } else {
      setSlide(prev => prev + 1)
    }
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
      {/* Skip */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 24 }}>
        <button
          onClick={() => { localStorage.setItem('ctg_onboarded', '1'); onDone() }}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: fs.xs, color: T.w25, padding: 4 }}
        >
          Omitir
        </button>
      </div>

      {/* Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        {/* Emoji icon */}
        <div
          className="fade-in"
          key={slide}
          style={{
            width: 96, height: 96, borderRadius: '50%',
            background: T.goldD, border: `1px solid ${T.brd}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 46, marginBottom: 32,
            boxShadow: `0 0 48px rgba(201,169,78,0.14)`,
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

      {/* Dot indicators */}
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

      {/* CTA */}
      <Button
        label={isLast ? '¡Comenzar!' : 'Siguiente'}
        onClick={handleNext}
      />

      <p style={{ fontSize: fs.xs, color: T.w15, textAlign: 'center', marginTop: 14 }}>
        CTG One Wallet v1.0.0 · Polygon Network
      </p>
    </div>
  )
}
