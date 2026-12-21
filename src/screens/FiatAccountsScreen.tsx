import { useWalletStore } from '@/store/walletStore'
import { ScreenHeader, SectionHeader } from '@/components/ui/primitives'
import { AssetIcon } from '@/components/ui/AssetIcon'
import { T, fs } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { fmtCrypto } from '@/utils'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { buildCopTopUpReadiness } from '@/services/copTopUpReadiness'

interface Props {
  onBack: () => void
  onNavigate: (s: string) => void
}

function ActionBtn({ icon, label, onClick, disabled = false }: {
  icon: string
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5,
        background: 'none', border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
        padding: '4px 8px', opacity: disabled ? 0.4 : 1,
      }}
    >
      <div style={{ width: 44, height: 44, borderRadius: '50%', background: T.w04, border: `1px solid ${T.brd}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
        {icon}
      </div>
      <span style={{ fontSize: fs.xs, color: T.w40, fontWeight: 600 }}>{label}</span>
    </button>
  )
}

function formatCopFromCents(cents: number) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(cents / 100)
}

function formatAsOf(value?: string) {
  if (!value) return 'Sin sincronizar'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Sincronizado'
  return new Intl.DateTimeFormat('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export default function FiatAccountsScreen({ onBack, onNavigate }: Props) {
  const balances = useWalletStore(s => s.balances)
  const fiatRates = useWalletStore(s => s.fiatRates)
  const totalUSD = useWalletStore(s => s.totalUSD())
  const canonical = useCanonicalWalletOverview()

  const overview = canonical.data
  const copAccount = overview?.copAccount
  const financing = overview?.financialIntegration?.privateFinancing
  const cards = overview?.financialIntegration?.cards
  const copBalance = overview?.balance.currency === 'COP'
    ? overview.balance.availableBalanceCents
    : null
  const topUpReadiness = buildCopTopUpReadiness(overview ?? null)
  const topUpUrl = topUpReadiness.handoffUrl
  const stablecoins = (['USDC', 'USDT'] as const)
    .map((sym) => ({
      sym,
      balance: parseFloat(balances[sym]?.balance ?? '0'),
      usd: balances[sym]?.balanceUSD ?? 0,
    }))
    .filter((row) => row.usd >= 0.01)

  const openTopUp = () => {
    if (!topUpUrl) return
    window.open(topUpUrl, '_blank', 'noopener,noreferrer')
  }

  const kycLabel = overview?.user.kycStatus === 'verified'
    ? 'KYC verificado'
    : overview?.user.kycStatus === 'pending'
      ? 'KYC en revisión'
      : overview?.user.kycStatus === 'rejected'
        ? 'KYC requiere corrección'
        : 'KYC pendiente'

  const firstTopUpBlocker = topUpReadiness.checks.find(check => check.status === 'blocked')

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title="Saldos y equivalencias" onBack={onBack} />

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <div style={{ padding: '8px 20px 18px' }}>
          <SectionHeader title="Saldo canónico CTG One" />
          <div style={{
            padding: '18px',
            borderRadius: 18,
            border: `1px solid ${T.gold}45`,
            background: `linear-gradient(135deg, ${T.goldD}, ${T.bg3})`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <p style={{ margin: 0, fontSize: fs.xs, color: T.w40, textTransform: 'uppercase', letterSpacing: '0.11em' }}>Pesos colombianos</p>
                <p style={{ margin: '6px 0 2px', fontSize: 32, lineHeight: 1.1, color: T.w, fontWeight: 650 }}>
                  {canonical.isLoading
                    ? 'Sincronizando…'
                    : copBalance === null
                      ? 'No disponible'
                      : formatCopFromCents(copBalance)}
                </p>
                <p style={{ margin: 0, fontSize: fs.xs, color: T.w40 }}>
                  {overview ? `CTG One · ${formatAsOf(overview.balance.updatedAt)}` : 'Fuente financiera canónica'}
                </p>
              </div>
              <div style={{ fontSize: 34 }}>🇨🇴</div>
            </div>

            {copAccount && (
              <div style={{ marginTop: 14, borderTop: `1px solid ${T.w08}`, paddingTop: 12, display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: T.w40, fontSize: fs.xs }}>
                  <span>Saldo reservado</span><span>No habilitado</span>
                </div>
                <details style={{ fontSize: fs.xs, color: T.w }}>
                  <summary style={{ cursor: 'pointer' }}>Últimos movimientos confirmados</summary>
                  {copAccount.recentPosted.length === 0 ? <p style={{ color: T.w40 }}>No hay movimientos contabilizados.</p> : (
                    <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
                      {copAccount.recentPosted.map(item => (
                        <li key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '8px 0', borderTop: `1px solid ${T.w08}` }}>
                          <span>{item.direction === 'credit' ? 'Abono' : 'Cargo'} · {new Date(item.occurredAt).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}</span>
                          <span style={{ whiteSpace: 'nowrap' }}>{item.direction === 'credit' ? '+' : '−'}{new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.amountCents / 100)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              </div>
            )}

            <div style={{ height: 1, background: T.w08, margin: '16px 0 12px' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
              <span style={{ fontSize: fs.xs, color: overview?.user.kycStatus === 'verified' ? T.green : T.w40 }}>{kycLabel}</span>
              <button
                onClick={openTopUp}
                disabled={!topUpUrl}
                aria-describedby="cop-topup-readiness-detail"
                style={{
                  border: `1px solid ${topUpUrl ? T.gold : T.brd}`,
                  borderRadius: 10,
                  padding: '9px 12px',
                  background: topUpUrl ? T.gold : T.w04,
                  color: topUpUrl ? '#050505' : T.w25,
                  fontWeight: 700,
                  fontSize: fs.xs,
                  cursor: topUpUrl ? 'pointer' : 'not-allowed',
                }}
              >
                {topUpUrl ? 'Recargar COP' : 'Recarga no habilitada'}
              </button>
            </div>

            <div
              id="cop-topup-readiness-detail"
              data-cop-topup-readiness={topUpReadiness.version}
              data-cop-topup-ready={topUpReadiness.ready ? 'true' : 'false'}
              style={{
                marginTop: 12,
                paddingTop: 12,
                borderTop: `1px solid ${T.w08}`,
                display: 'grid',
                gap: 4,
              }}
            >
              <span style={{ fontSize: fs.xs, color: topUpReadiness.ready ? T.green : T.w40, fontWeight: 700 }}>
                {topUpReadiness.ready ? 'Piloto de recarga listo' : 'Piloto de recarga protegido'}
              </span>
              <span style={{ fontSize: fs.xs, color: T.w40, lineHeight: 1.5 }}>
                {topUpReadiness.ready
                  ? `Handoff seguro a CTG One Web · ${topUpReadiness.rails.join(' + ')}`
                  : firstTopUpBlocker?.detail ?? 'Esperando validación canónica.'}
              </span>
            </div>
          </div>

          {canonical.isError && (
            <p role="alert" style={{ margin: '10px 2px 0', color: T.red, fontSize: fs.xs, lineHeight: 1.5 }}>
              No fue posible validar el saldo CTG One. No se mostrará un saldo local como sustituto.
            </p>
          )}
        </div>

        {overview && (
          <div style={{ padding: '0 20px 18px', display: 'grid', gap: 12 }}>
            <SectionHeader title="Inversiones y tarjetas" />
            <div style={{ padding: 16, background: T.bg3, borderRadius: 16, border: `1px solid ${T.brd}` }}>
              <strong style={{ fontSize: fs.sm, color: T.w }}>Financiamiento privado · PISÁO</strong>
              {financing?.state === 'ready' ? (
                <>
                  <p style={{ color: T.w40, fontSize: fs.xs }}>Capital pendiente de devolución</p>
                  <strong style={{ color: T.w, fontSize: fs.base }}>{formatCopFromCents(financing.outstandingCents)}</strong>
                  <p style={{ color: T.w40, fontSize: fs.xs }}>Intereses registrados como pagados</p>
                  <strong style={{ color: T.w, fontSize: fs.base }}>{formatCopFromCents(financing.interestPaidCents)}</strong>
                </>
              ) : <p style={{ color: T.w40, fontSize: fs.xs }}>Inversiones no disponibles.</p>}
              <p style={{ color: T.w40, fontSize: fs.xs, lineHeight: 1.5 }}>Los valores contractuales no aumentan el saldo disponible sin conciliación.</p>
            </div>
            <div style={{ padding: 16, background: T.bg3, borderRadius: 16, border: `1px solid ${T.brd}` }}>
              <strong style={{ color: T.w, fontSize: fs.sm }}>Tarjetas CTG One</strong>
              <p style={{ color: T.w40, fontSize: fs.xs, lineHeight: 1.5 }}>{cards?.state === 'waitlist' ? cards.joined ? 'Estás en la lista de espera.' : 'Lista de espera disponible en CTG One Web.' : 'Estado de lista de espera no disponible.'}</p>
              <p style={{ color: T.w40, fontSize: fs.xs }}>Emisión y pagos aún no habilitados.</p>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 16, padding: '0 20px 20px', borderBottom: `1px solid ${T.brd}` }}>
          <ActionBtn icon="↑" label="Enviar" onClick={() => onNavigate('send')} />
          <ActionBtn icon="↓" label="Recibir" onClick={() => onNavigate('receive')} />
          <ActionBtn icon="📋" label="Actividad" onClick={() => onNavigate('history')} />
          <ActionBtn icon="💱" label="Swap" onClick={() => onNavigate('swap')} />
        </div>

        <div style={{ padding: '18px 20px 0' }}>
          <SectionHeader title="Equivalentes estimados del portafolio" />
          <div style={{ background: T.bg3, borderRadius: 16, border: `1px solid ${T.brd}`, overflow: 'hidden' }}>
            {([
              ['USD', '$', 1, '🇺🇸'],
              ['COP', '$', fiatRates.COP?.rate ?? 0, '🇨🇴'],
              ['EUR', '€', fiatRates.EUR?.rate ?? 0, '🇪🇺'],
              ['MXN', '$', fiatRates.MXN?.rate ?? 0, '🇲🇽'],
            ] as const).map(([code, symbol, rate, flag]) => (
              <div key={code} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 16px', borderBottom: `1px solid ${T.w04}` }}>
                <span style={{ fontSize: 24 }}>{flag}</span>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontSize: fs.sm, color: T.w }}>{code}</p>
                  <p style={{ margin: '2px 0 0', fontSize: fs.xs, color: T.w25 }}>Valor de referencia, no saldo depositado</p>
                </div>
                <p style={{ margin: 0, fontSize: fs.base, color: T.w, fontWeight: 650 }}>
                  {rate > 0 ? `${symbol}${Math.round(totalUSD * rate).toLocaleString('es-CO')}` : '—'}
                </p>
              </div>
            ))}
          </div>
        </div>

        {stablecoins.length > 0 && (
          <div style={{ padding: '18px 20px 0' }}>
            <SectionHeader title="Activos digitales estables" />
            <div style={{ background: T.bg3, borderRadius: 16, border: `1px solid ${T.brd}`, overflow: 'hidden' }}>
              {stablecoins.map(({ sym, balance, usd }) => (
                <div key={sym} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderBottom: `1px solid ${T.w04}` }}>
                  <AssetIcon symbol={sym} size={34} />
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: fs.sm, fontWeight: 600, color: T.w, margin: 0 }}>{ASSETS[sym].name}</p>
                    <p style={{ fontSize: fs.xs, color: T.w40, margin: '2px 0 0' }}>Activo blockchain · no depósito en divisas</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontSize: fs.base, fontWeight: 600, color: T.w, margin: 0 }}>{fmtCrypto(balance, 2)} {sym}</p>
                    <p style={{ fontSize: fs.xs, color: T.w40, margin: '2px 0 0' }}>≈ ${usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ margin: '18px 20px 32px', padding: '12px 14px', background: `${T.blue}10`, borderRadius: 12, border: `1px solid ${T.blue}25` }}>
          <p style={{ fontSize: fs.xs, color: T.blue, margin: 0, lineHeight: 1.6 }}>
            ℹ El saldo COP proviene del libro canónico de CTG One. Las demás monedas son equivalencias de mercado del portafolio y no representan cuentas bancarias ni captación de divisas. USDC/USDT son activos digitales en blockchain.
          </p>
        </div>
      </div>
    </div>
  )
}
