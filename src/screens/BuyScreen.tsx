import { useState, useMemo } from 'react'
import { useWalletStore } from '@/store/walletStore'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { ScreenHeader, Button, StepIndicator } from '@/components/ui/primitives'
import { T, fs, br } from '@/components/ui/tokens'
import { ASSETS, ASSET_SYMBOLS, FIAT_CURRENCIES } from '@/constants'
import type { AssetSymbol, FiatCurrency } from '@/types'

interface Props { onBack: () => void }

const TRANSAK_BASE  = import.meta.env.VITE_TRANSAK_URL  ?? 'https://staging-global.transak.com'
const TRANSAK_KEY   = import.meta.env.VITE_TRANSAK_API_KEY ?? ''

function buildTransakUrl(
  address:   string,
  asset:     AssetSymbol,
  fiatCur:   FiatCurrency,
  fiatAmt:   number,
): string {
  const params = new URLSearchParams({
    apiKey:              TRANSAK_KEY,
    productsAvailed:     'BUY',
    network:             'polygon',
    cryptoCurrencyCode:  asset,
    fiatCurrency:        fiatCur,
    fiatAmount:          String(fiatAmt),
    walletAddress:       address,
    disableWalletAddressForm: 'true',
    themeColor:          'C9A94E',
    hideMenu:            'true',
  })
  return `${TRANSAK_BASE}?${params}`
}

export default function BuyScreen({ onBack }: Props) {
  const user      = useWalletStore(s => s.user)
  const fiatRates = useWalletStore(s => s.fiatRates)
  const currency  = useWalletStore(s => s.currency)

  const [step,    setStep]    = useState<1 | 2>(1)
  const [asset,   setAsset]   = useState<AssetSymbol>('CTG')
  const [fiatCur, setFiatCur] = useState<FiatCurrency>(currency)
  const [fiatAmt, setFiatAmt] = useState('50000')

  const addr = user?.address ?? ''
  const rate  = fiatRates[fiatCur]?.rate ?? 1
  const priceUSD = ASSETS[asset].priceUSD ?? 1
  const estCrypto = useMemo(() => {
    const usd = parseFloat(fiatAmt) / rate
    return usd > 0 ? (usd / priceUSD).toFixed(4) : '0'
  }, [fiatAmt, rate, priceUSD])

  const transakUrl = useMemo(
    () => buildTransakUrl(addr, asset, fiatCur, parseFloat(fiatAmt) || 0),
    [addr, asset, fiatCur, fiatAmt]
  )

  if (step === 2) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <ScreenHeader title="Comprar crypto" onBack={() => setStep(1)}/>
        <div style={{ flex: 1, position: 'relative' }}>
          {!TRANSAK_KEY || TRANSAK_KEY === 'YOUR_TRANSAK_KEY' ? (
            // Placeholder when no API key is configured
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: T.amberD, border: `1px solid ${T.amber}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>
                🔑
              </div>
              <p style={{ fontSize: fs.md, fontWeight: 600, color: T.w, textAlign: 'center', margin: 0 }}>
                Configura tu API Key de Transak
              </p>
              <p style={{ fontSize: fs.sm, color: T.w40, textAlign: 'center', lineHeight: 1.6, maxWidth: 280, margin: 0 }}>
                Agrega <strong style={{ color: T.gold }}>VITE_TRANSAK_API_KEY</strong> en tu archivo <strong style={{ color: T.gold }}>.env.local</strong> con tu clave de Transak para activar los pagos.
              </p>
              <div style={{ background: T.bg3, borderRadius: 10, padding: '10px 16px', border: `1px solid ${T.brd}`, width: '100%' }}>
                <p style={{ fontSize: 10, color: T.w25, margin: '0 0 4px', fontFamily: 'monospace' }}>
                  .env.local
                </p>
                <p style={{ fontSize: fs.sm, color: T.w60, margin: 0, fontFamily: 'monospace' }}>
                  VITE_TRANSAK_API_KEY=tu_clave_aqui
                </p>
              </div>
              <a
                href="https://transak.com/get-started"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: fs.xs, color: T.gold, textDecoration: 'none' }}
              >
                Obtener API Key en Transak →
              </a>
              <Button label="Volver" onClick={() => setStep(1)} variant="ghost"/>
            </div>
          ) : (
            <iframe
              src={transakUrl}
              style={{ width: '100%', height: '100%', border: 'none' }}
              allow="camera;microphone;payment"
              title="Transak — Comprar crypto"
            />
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title="Comprar crypto" onBack={onBack}/>
      <StepIndicator steps={2} current={1}/>
      <div style={{ flex: 1, padding: '0 20px', overflowY: 'auto' }}>

        {/* Asset selector */}
        <p style={{ fontSize: fs.base, fontWeight: 600, color: T.w, margin: '16px 0 12px' }}>¿Qué quieres comprar?</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
          {ASSET_SYMBOLS.map(sym => (
            <button
              key={sym}
              onClick={() => setAsset(sym)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '10px 14px', borderRadius: 12,
                border: `1.5px solid ${asset === sym ? T.gold : T.brd}`,
                background: asset === sym ? T.goldD : T.w04,
                cursor: 'pointer',
              }}
            >
              <AssetIcon symbol={sym} size={22}/>
              <div style={{ textAlign: 'left' }}>
                <p style={{ fontSize: fs.sm, fontWeight: 700, color: asset === sym ? T.gold : T.w, margin: 0 }}>{sym}</p>
                <p style={{ fontSize: 9, color: T.w40, margin: 0 }}>${(ASSETS[sym].priceUSD ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Fiat currency */}
        <p style={{ fontSize: fs.base, fontWeight: 600, color: T.w, margin: '0 0 10px' }}>¿En qué moneda pagas?</p>
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {FIAT_CURRENCIES.map(c => (
            <button
              key={c.code}
              onClick={() => setFiatCur(c.code)}
              style={{
                flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
                padding: '10px 8px', borderRadius: 12,
                border: `1.5px solid ${fiatCur === c.code ? T.gold : T.brd}`,
                background: fiatCur === c.code ? T.goldD : T.w04,
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: 20, marginBottom: 4 }}>{c.flag}</span>
              <span style={{ fontSize: fs.xs, fontWeight: 700, color: fiatCur === c.code ? T.gold : T.w }}>{c.code}</span>
            </button>
          ))}
        </div>

        {/* Amount */}
        <p style={{ fontSize: fs.base, fontWeight: 600, color: T.w, margin: '0 0 8px' }}>Monto a pagar</p>
        <div style={{ position: 'relative', marginBottom: 8 }}>
          <input
            value={fiatAmt}
            onChange={e => setFiatAmt(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="50000"
            style={{
              width: '100%', padding: `15px 64px 15px 16px`,
              background: T.bg3, border: `1px solid ${T.brd}`,
              borderRadius: br.md, fontSize: 24, fontWeight: 300,
              color: T.w, outline: 'none', boxSizing: 'border-box' as const,
              fontFamily: 'inherit',
            }}
          />
          <span style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', fontSize: fs.base, fontWeight: 700, color: T.gold }}>{fiatCur}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 20 }}>
          {['10000','25000','50000','100000'].map(v => (
            <button
              key={v}
              onClick={() => setFiatAmt(v)}
              style={{ flex: 1, padding: '6px 0', borderRadius: 8, border: `1px solid ${T.brd}`, background: fiatAmt === v ? T.goldD : T.w04, color: fiatAmt === v ? T.gold : T.w40, fontSize: 9, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              {(parseInt(v)/1000).toFixed(0)}K
            </button>
          ))}
        </div>

        {/* Estimate */}
        {parseFloat(fiatAmt) > 0 && (
          <div style={{ background: T.bg3, borderRadius: 12, padding: '14px 16px', border: `1px solid ${T.brd}`, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: fs.sm, color: T.w40 }}>Recibirás aprox.</span>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: 18, fontWeight: 600, color: T.green, margin: 0 }}>{estCrypto} {asset}</p>
                <p style={{ fontSize: 10, color: T.w40, margin: '2px 0 0' }}>
                  TRM: {rate.toLocaleString('es-CO', { maximumFractionDigits: 2 })} {fiatCur}/USD
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Info */}
        <div style={{ background: `${T.blue}10`, borderRadius: 12, padding: '10px 14px', border: `1px solid ${T.blue}25`, marginBottom: 20 }}>
          <p style={{ fontSize: fs.xs, color: T.blue, margin: 0, lineHeight: 1.5 }}>
            ℹ️ Operado por <strong>Transak</strong> — acepta PSE Colombia, tarjetas débito/crédito y transferencias. El pago se procesa de forma segura fuera de la app. Activos llegan a tu wallet en Polygon en 5–15 minutos.
          </p>
        </div>

        <Button
          label="Continuar con Transak"
          disabled={!fiatAmt || parseFloat(fiatAmt) <= 0}
          onClick={() => setStep(2)}
        />
        <div style={{ height: 20 }}/>
      </div>
    </div>
  )
}
