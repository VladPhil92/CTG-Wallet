/**
 * Ecosystem Screen
 * On-chain dashboard for the CTG One ecosystem:
 * staking positions, rewards profile, travel benefits, booking history.
 * Powered by ctgEcosystemService + Phase 3 hooks.
 */

import { useState } from 'react'
import { ScreenHeader } from '@/components/ui/primitives'
import { T, fs, br } from '@/components/ui/tokens'
import { useWalletStore } from '@/store/walletStore'
import {
  useEcosystemOverview,
  useStakingInfo,
  useStakingPools,
  useStakingStats,
  useRewardsProfile,
  useUserBookings,
  useTokenStatus,
} from '@/hooks'

interface Props { onBack: () => void }

// ── Helpers ─────────────────────────────────────────────────

function LoadingCard({ label }: { label: string }) {
  return (
    <div style={{ background: T.bg3, borderRadius: br.lg, padding: 16, border: `1px solid ${T.brd}`, marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="spin" style={{ width: 14, height: 14, border: `2px solid ${T.gold}30`, borderTopColor: T.gold, borderRadius: '50%', display: 'inline-block' }}/>
        <span style={{ fontSize: fs.sm, color: T.w40 }}>{label}</span>
      </div>
    </div>
  )
}

function ErrorCard({ label }: { label: string }) {
  return (
    <div style={{ background: `${T.red}08`, borderRadius: br.lg, padding: 14, border: `1px solid ${T.red}20`, marginBottom: 12 }}>
      <p style={{ fontSize: fs.xs, color: T.red, margin: 0 }}>⚠ No se pudo cargar {label}. Verifica tu conexión a Polygon.</p>
    </div>
  )
}

function StatRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: `1px solid ${T.w04}` }}>
      <span style={{ fontSize: fs.xs, color: T.w40 }}>{label}</span>
      <span style={{ fontSize: fs.xs, fontWeight: 600, color: color ?? T.w }}>{value}</span>
    </div>
  )
}

function SectionTitle({ title, icon }: { title: string; icon: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, marginTop: 4 }}>
      <span style={{ fontSize: 16 }}>{icon}</span>
      <p style={{ fontSize: fs.sm, fontWeight: 700, color: T.w60, textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>{title}</p>
    </div>
  )
}

const TIER_LABELS = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'] as const
const TIER_COLORS: Record<string, string> = {
  BRONZE:   '#CD7F32',
  SILVER:   '#C0C0C0',
  GOLD:     '#D4AF37',
  PLATINUM: '#E5E4E2',
  DIAMOND:  '#B9F2FF',
}

// ── Tab navigation ───────────────────────────────────────────
type Tab = 'overview' | 'staking' | 'rewards' | 'bookings'
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview',  icon: '🌐' },
  { id: 'staking',  label: 'Staking',   icon: '🔒' },
  { id: 'rewards',  label: 'Rewards',   icon: '⭐' },
  { id: 'bookings', label: 'Bookings',  icon: '🏨' },
]

// ── Sections ─────────────────────────────────────────────────

function OverviewSection() {
  const { data: overview, isLoading, isError } = useEcosystemOverview()
  const { data: tokenStatus } = useTokenStatus()

  if (isLoading) return <LoadingCard label="cargando datos del ecosistema…" />
  if (isError)   return <ErrorCard  label="ecosistema" />

  return (
    <div>
      {/* Token Status */}
      <div style={{ background: T.bg3, borderRadius: br.lg, padding: 16, border: `1px solid ${T.brd}`, marginBottom: 12 }}>
        <SectionTitle title="Token CTG One" icon="🪙" />
        <StatRow label="Versión contrato" value={tokenStatus?.version ?? overview?.token?.version ?? 'CTGOneV3'} />
        <StatRow label="Estado"           value={tokenStatus?.paused ? '⏸ Pausado' : '✅ Activo'} color={tokenStatus?.paused ? T.amber : T.green} />
        {overview?.token?.balance && (
          <StatRow label="Tu balance CTG" value={`${parseFloat(overview.token.balance).toLocaleString('en-US', { maximumFractionDigits: 4 })} CTG`} color={T.gold} />
        )}
        <StatRow label="Comisión de tx"  value={overview?.token?.feeConfig ? `${overview.token.feeConfig.feePercentage}%` : '—'} />
        <StatRow label="Red"              value="Polygon Mainnet" />
        <StatRow label="Contrato proxy"   value="0xe4200d…5132" />
        {overview?.token?.accountStatus && (
          <StatRow label="Estado cuenta"  value={overview.token.accountStatus.isBlacklisted ? '�ude4b Bloqueado' : '✅ Normal'}
            color={overview.token.accountStatus.isBlacklisted ? T.red : T.green} />
        )}
      </div>

      {/* Global Staking */}
      {overview?.staking?.globalStats && (
        <div style={{ background: T.bg3, borderRadius: br.lg, padding: 16, border: `1px solid ${T.brd}`, marginBottom: 12 }}>
          <SectionTitle title="Staking Global" icon="📊" />
          <StatRow
            label="Total bloqueado (TVL)"
            value={`${parseFloat(overview.staking.globalStats.totalValueLocked).toLocaleString('en-US', { maximumFractionDigits: 2 })} CTG`}
            color={T.gold}
          />
          <StatRow label="Stakers únicos"           value={Number(overview.staking.globalStats.totalUniqueStakers).toLocaleString()} />
          <StatRow label="Recompensas distribuidas"  value={`${parseFloat(overview.staking.globalStats.totalRewardsDistributed).toLocaleString('en-US', { maximumFractionDigits: 2 })} CTG`} />
        </div>
      )}

      {/* Ecosystem Contracts */}
      <div style={{ background: T.bg3, borderRadius: br.lg, padding: 16, border: `1px solid ${T.brd}`, marginBottom: 12 }}>
        <SectionTitle title="Contratos del Ecosistema" icon="🏗️" />
        {[
          { label: 'CTGRewards',    addr: '0x2A44D8…0148' },
          { label: 'CTGStaking',    addr: '0x53c654…d75b8' },
          { label: 'CTGBooking',    addr: '0x8A119…dEd4F' },
          { label: 'CTGAccounting', addr: '0xfc65eA…332d1B' },
          { label: 'Timelock',      addr: '0x716C59…d336C' },
        ].map(c => (
          <StatRow key={c.label} label={c.label} value={c.addr} />
        ))}
      </div>
    </div>
  )
}

function StakingSection() {
  const { data: info, isLoading, isError } = useStakingInfo()
  const { data: pools, isLoading: poolsLoading } = useStakingPools()
  const { data: stats } = useStakingStats()
  const user = useWalletStore(s => s.user)

  if (!user?.address) return (
    <div style={{ textAlign: 'center', padding: '40px 20px' }}>
      <p style={{ fontSize: fs.base, color: T.w40 }}>Conecta tu wallet para ver tu staking.</p>
    </div>
  )

  if (isLoading) return <LoadingCard label="cargando posición de staking…" />
  if (isError)   return <ErrorCard  label="staking" />

  const stakedCTG    = info ? Number(info.totalStaked) / 1e18 : 0
  const pendingCTG   = info ? parseFloat(info.pendingRewards) : 0
  const activeStakes = info?.activeStakeIds?.length ?? 0

  return (
    <div>
      {/* My position */}
      <div style={{ background: stakedCTG > 0 ? `${T.gold}0D` : T.bg3, borderRadius: br.lg, padding: 16, border: `1px solid ${stakedCTG > 0 ? T.gold + '40' : T.brd}`, marginBottom: 12 }}>
        <SectionTitle title="Mi posición" icon="🔒" />
        {stakedCTG > 0 ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
              <div>
                <p style={{ fontSize: 28, fontWeight: 200, color: T.w, margin: 0 }}>{stakedCTG.toLocaleString('en-US', { maximumFractionDigits: 4 })}</p>
                <p style={{ fontSize: 10, color: T.w40, margin: '2px 0 0' }}>CTG stakeados</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: 18, fontWeight: 600, color: T.green, margin: 0 }}>+{pendingCTG.toLocaleString('en-US', { maximumFractionDigits: 6 })}</p>
                <p style={{ fontSize: 10, color: T.w40, margin: '2px 0 0' }}>CTG pendientes</p>
              </div>
            </div>
            <StatRow label="Tier actual"    value={info?.tierLabel ?? '—'} color={T.gold} />
            <StatRow label="Stakes activos" value={`${activeStakes} stake${activeStakes !== 1 ? 's' : ''}`} />
            <StatRow label="Ganado total"   value={`${(Number(info?.totalRewardsEarned ?? 0n) / 1e18).toLocaleString('en-US', { maximumFractionDigits: 4 })} CTG`} color={T.green} />
            {info?.benefits && (
              <StatRow label="Descuento viaje" value={`${Number(info.benefits.discountPercentage) / 100}%`} color={T.teal} />
            )}
            {info?.benefits?.loungeAccess && (
              <StatRow label="Acceso lounge"   value="✅ Incluido" color={T.teal} />
            )}
          </>
        ) : (
          <p style={{ fontSize: fs.sm, color: T.w40, margin: '4px 0 0' }}>No tienes CTG stakeados actualmente.</p>
        )}
      </div>

      {/* Pools disponibles */}
      <SectionTitle title="Pools disponibles" icon="🏊" />
      {poolsLoading ? <LoadingCard label="cargando pools…" /> : (
        pools && pools.length > 0 ? (
          (pools as any[]).map((pool: any, i: number) => (
            <div key={i} style={{ background: T.bg3, borderRadius: br.md, padding: '12px 14px', border: `1px solid ${T.brd}`, marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: fs.sm, fontWeight: 600, color: T.w }}>{pool.name || `Pool #${pool.poolId ?? i}`}</span>
                <span style={{ fontSize: fs.sm, fontWeight: 700, color: T.green }}>{pool.totalAPYPercent ?? pool.baseAPYPercent ?? 0}% APY</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' as const }}>
                {Number(pool.lockDuration ?? 0) > 0 && (
                  <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 10, background: `${T.amber}15`, color: T.amber, fontWeight: 700 }}>
                    {Math.round(Number(pool.lockDuration) / 86400)}d lock
                  </span>
                )}
                <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 10, background: `${T.teal}15`, color: T.teal, fontWeight: 700 }}>
                  Min: {(Number(pool.minStake ?? 0) / 1e18).toLocaleString()} CTG
                </span>
                <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 10, background: T.w04, color: T.w40, fontWeight: 600 }}>
                  {pool.poolTypeLabel ?? 'FLEXIBLE'}
                </span>
                {!pool.isActive && (
                  <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 10, background: `${T.red}15`, color: T.red, fontWeight: 700 }}>Cerrado</span>
                )}
              </div>
            </div>
          ))
        ) : (
          <p style={{ fontSize: fs.sm, color: T.w40 }}>No hay pools activos en este momento.</p>
        )
      )}

      {stats && (
        <p style={{ fontSize: 9, color: T.w25, textAlign: 'center', marginTop: 12 }}>
          {Number(stats.totalUniqueStakers).toLocaleString()} stakers · {parseFloat(stats.totalValueLocked).toLocaleString(undefined, { maximumFractionDigits: 0 })} CTG bloqueados
        </p>
      )}
    </div>
  )
}

function RewardsSection() {
  const { data: profile, isLoading, isError } = useRewardsProfile()
  const user = useWalletStore(s => s.user)

  if (!user?.address) return (
    <div style={{ textAlign: 'center', padding: '40px 20px' }}>
      <p style={{ fontSize: fs.base, color: T.w40 }}>Conecta tu wallet para ver tus rewards.</p>
    </div>
  )

  if (isLoading) return <LoadingCard label="cargando perfil de rewards…" />
  if (isError)   return <ErrorCard  label="rewards" />

  const tierNum   = profile?.tier ?? 0
  const tierName  = TIER_LABELS[tierNum] ?? 'BRONZE'
  const tierColor = TIER_COLORS[tierName] ?? T.gold
  const points    = profile ? Number(profile.totalPoints).toLocaleString() : '0'
  const available = profile ? Number(profile.availablePoints).toLocaleString() : '0'

  return (
    <div>
      {/* Tier card */}
      <div style={{ background: `${tierColor}10`, borderRadius: br.lg, padding: 16, border: `1px solid ${tierColor}40`, marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div>
            <p style={{ fontSize: 11, fontWeight: 700, color: T.w40, textTransform: 'uppercase', letterSpacing: '0.1em', margin: '0 0 4px' }}>Tu tier</p>
            <p style={{ fontSize: 26, fontWeight: 700, color: tierColor, margin: 0 }}>
              {profile?.tierLabel ?? tierName} {profile?.isVIP ? '⭐' : ''}
            </p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: 11, color: T.w40, margin: '0 0 4px' }}>Puntos disponibles</p>
            <p style={{ fontSize: 22, fontWeight: 700, color: tierColor, margin: 0 }}>{available}</p>
          </div>
        </div>
        <StatRow label="Puntos totales"  value={points}  color={tierColor} />
        <StatRow label="Puntos lifetime" value={profile ? Number(profile.lifetimePoints).toLocaleString() : '0'} />
        <StatRow label="Total reservas" value={profile ? Number(profile.totalBookings).toLocaleString() : '0'} />
        {profile?.tierExpiryDate !== undefined && Number(profile.tierExpiryDate) > 0 && (
          <StatRow label="Tier expira" value={new Date(Number(profile.tierExpiryDate) * 1000).toLocaleDateString('es-CO')} />
        )}
      </div>

      {/* Tier progression */}
      <div style={{ background: T.bg3, borderRadius: br.lg, padding: 16, border: `1px solid ${T.brd}`, marginBottom: 12 }}>
        <SectionTitle title="Progresión de Tiers" icon="🏆" />
        {TIER_LABELS.map((t) => (
          <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: `1px solid ${T.w04}` }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: TIER_COLORS[t] ?? T.gold, flexShrink: 0 }}/>
            <span style={{ fontSize: fs.xs, fontWeight: tierName === t ? 700 : 400, color: tierName === t ? TIER_COLORS[t] : T.w40, flex: 1 }}>{t}</span>
            {tierName === t && <span style={{ fontSize: 9, fontWeight: 700, color: TIER_COLORS[t], padding: '2px 8px', background: `${TIER_COLORS[t]}15`, borderRadius: 10 }}>Actual</span>}
          </div>
        ))}
      </div>
    </div>
  )
}

function BookingsSection() {
  const { data: bookings, isLoading, isError } = useUserBookings()
  const user = useWalletStore(s => s.user)

  if (!user?.address) return (
    <div style={{ textAlign: 'center', padding: '40px 20px' }}>
      <p style={{ fontSize: fs.base, color: T.w40 }}>Conecta tu wallet para ver tus reservas.</p>
    </div>
  )

  if (isLoading) return <LoadingCard label="cargando reservas…" />
  if (isError)   return <ErrorCard  label="reservas" />

  const STATUS_LABELS: Record<number, { label: string; color: string }> = {
    0: { label: 'Pendiente',   color: T.amber },
    1: { label: 'Confirmada',  color: T.green },
    2: { label: 'Completada',  color: T.teal  },
    3: { label: 'Cancelada',   color: T.red   },
    4: { label: 'Reembolsada', color: T.blue  },
  }

  return (
    <div>
      {(!bookings || (bookings as any[]).length === 0) ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 260, gap: 12 }}>
          <div style={{ fontSize: 44 }}>🏨</div>
          <p style={{ fontSize: fs.base, color: T.w40, margin: 0 }}>Sin reservas activas</p>
          <p style={{ fontSize: fs.xs, color: T.w25, margin: 0, textAlign: 'center' }}>
            Tus reservas de viaje a través de CTG One<br/>aparecerán aquí.
          </p>
        </div>
      ) : (
        (bookings as any[]).map((b: any, i: number) => {
          const status   = STATUS_LABELS[b.status as number] ?? STATUS_LABELS[0]
          const checkIn  = b.checkInDate  ? new Date(Number(b.checkInDate)  * 1000).toLocaleDateString('es-CO') : '—'
          const checkOut = b.checkOutDate ? new Date(Number(b.checkOutDate) * 1000).toLocaleDateString('es-CO') : '—'

          return (
            <div key={i} style={{ background: T.bg3, borderRadius: br.lg, padding: '14px 16px', border: `1px solid ${T.brd}`, marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                  <p style={{ fontSize: fs.sm, fontWeight: 600, color: T.w, margin: 0 }}>{b.serviceTypeLabel ?? 'Reserva'} #{b.bookingId?.toString() ?? i}</p>
                  <p style={{ fontSize: fs.xs, color: T.w40, margin: '2px 0 0' }}>{checkIn} → {checkOut}</p>
                </div>
                <span style={{ fontSize: 9, fontWeight: 700, padding: '3px 9px', borderRadius: 20, background: `${status.color}15`, color: status.color, border: `1px solid ${status.color}30` }}>
                  {status.label}
                </span>
              </div>
              <StatRow label="Monto CTG" value={b.amountFormatted ? `${b.amountFormatted} CTG` : `${(Number(b.amount ?? 0) / 1e18).toFixed(4)} CTG`} color={T.gold} />
              {b.bookingReference && <StatRow label="Referencia" value={b.bookingReference} />}
            </div>
          )
        })
      )}
    </div>
  )
}

// ── Main Screen ──────────────────────────────────────────────

export default function EcosystemScreen({ onBack }: Props) {
  const [tab, setTab] = useState<Tab>('overview')

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader title="Ecosistema CTG One" onBack={onBack} />

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: `1px solid ${T.brd}`, background: T.bg }}>
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              flex: 1, padding: '10px 4px 9px',
              background: 'none',
              border: 'none',
              borderBottom: `2px solid ${tab === t.id ? T.gold : 'transparent'}`,
              cursor: 'pointer',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
            }}
          >
            <span style={{ fontSize: 14 }}>{t.icon}</span>
            <span style={{ fontSize: 9, fontWeight: tab === t.id ? 700 : 400, color: tab === t.id ? T.gold : T.w40, letterSpacing: '0.04em' }}>
              {t.label}
            </span>
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 20px 24px' }}>
        {tab === 'overview' && <OverviewSection />}
        {tab === 'staking'  && <StakingSection />}
        {tab === 'rewards'  && <RewardsSection />}
        {tab === 'bookings' && <BookingsSection />}
      </div>

      {/* Footer */}
      <div style={{ padding: '8px 20px 10px', borderTop: `1px solid ${T.brd}` }}>
        <p style={{ fontSize: 9, color: T.w15, textAlign: 'center', margin: 0 }}>
          Datos en tiempo real desde Polygon Mainnet · CTG One Corporation © 2025
        </p>
      </div>
    </div>
  )
}
