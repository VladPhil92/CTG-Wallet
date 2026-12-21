import { AssetIcon } from '@/components/ui/AssetIcon'
import { Badge, Button, ScreenHeader } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'
import { LanguageSelector } from '@/components/LanguageSelector'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useWalletStore } from '@/store/walletStore'

interface Props { onNavigate: (s: string) => void }

function formatCents(amountCents: number, currency: string): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    minimumFractionDigits: currency === 'COP' ? 0 : 2,
    maximumFractionDigits: currency === 'COP' ? 0 : 2,
  }).format(amountCents / 100)
}

export default function ProfileScreen({ onNavigate }: Props) {
  const user = useWalletStore(s => s.user)
  const lock = useWalletStore(s => s.lock)
  const unreadCount = useWalletStore(s => s.unreadCount)
  const markAllRead = useWalletStore(s => s.markAllRead)
  const canonical = useCanonicalWalletOverview()
  const data = canonical.data

  const settings = [
    { label:'Ecosistema CTG One', sub:'Staking · Rewards · Bookings', screen:'ecosystem' },
    { label:'Seguridad y PIN', sub:'Cuenta · MFA · PIN · Biometría', screen:'security' },
    { label:'Alertas de precio', sub:'Notificaciones de mercado', screen:'alerts' },
    { label:'Cuentas bancarias', sub:'Configuración para futuras capacidades', screen:'fiataccounts' },
    { label:'Notificaciones', sub:'Eventos y confirmaciones', screen:'notifications' },
  ]

  return (
    <div style={{ flex:1, overflowY:'auto' }}>
      <ScreenHeader title="Perfil" right={
        unreadCount > 0
          ? <button onClick={markAllRead} style={{ background:T.redD, border:`1px solid ${T.red}30`, borderRadius:br.full, padding:'3px 8px', cursor:'pointer', fontSize:9, fontWeight:700, color:T.red }}>
              {unreadCount} nuevo{unreadCount > 1 ? 's' : ''}
            </button>
          : <div style={{ width:30 }}/>
      }/>

      <div style={{ padding:'20px', maxWidth:680, margin:'0 auto' }}>
        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', marginBottom:16, padding:'14px 0' }}>
          <div style={{ width:56, height:56, borderRadius:'50%', background:T.goldD, border:`2px solid ${T.gold}`, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:12, overflow:'hidden' }}>
            {user?.avatarUrl
              ? <img src={user.avatarUrl} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }}/>
              : <AssetIcon symbol="CTG" size={56}/>
            }
          </div>
          <p style={{ fontSize:16, fontWeight:700, color:T.w, margin:'0 0 2px' }}>{user?.displayName ?? 'Usuario CTG'}</p>
          <p style={{ fontSize:11, color:T.w40, margin:'0 0 10px' }}>{user?.username ?? '@usuario'} · {user?.ecosystemRole ?? 'CTG One Member'}</p>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap', justifyContent:'center' }}>
            <Badge label={data?.user.kycStatus === 'verified' ? 'KYC Verificado' : `KYC ${data?.user.kycStatus ?? 'sincronizando'}`} variant={data?.user.kycStatus === 'verified' ? 'green' : undefined}/>
            <Badge label="CTG One canonical"/>
          </div>
        </div>

        <section style={{ background:'linear-gradient(120deg, #182b2b, #152128)', borderRadius:16, padding:16, border:`1px solid ${T.brd}`, marginBottom:14 }}>
          <p style={{ margin:0, fontSize:9, color:T.w25, textTransform:'uppercase', letterSpacing:'.14em' }}>Resumen de cuenta</p>
          <div style={{ display:'flex', justifyContent:'space-between', gap:12, marginTop:12 }}>
            <div>
              <p style={{ margin:0, color:T.w40, fontSize:10 }}>Saldo CTG One</p>
              <p style={{ margin:'5px 0 0', color:T.w, fontSize:18, fontWeight:700 }}>
                {data ? formatCents(data.balance.availableBalanceCents, data.balance.currency) : '—'}
              </p>
            </div>
            <div style={{ textAlign:'right' }}>
              <p style={{ margin:0, color:T.w40, fontSize:10 }}>Polygon</p>
              <p style={{ margin:'5px 0 0', color:T.gold, fontSize:18, fontWeight:700 }}>
                {data?.blockchain?.positions.length ?? '—'}
              </p>
            </div>
          </div>
          <p style={{ margin:'10px 0 0', color:T.w25, fontSize:9, lineHeight:1.5 }}>
            El saldo de cuenta y los activos de Polygon se muestran por separado.
          </p>
        </section>

        {settings.map(item => (
          <button
            key={item.screen}
            type="button"
            onClick={() => onNavigate(item.screen)}
            style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, padding:'14px 0', border:'none', borderBottom:`1px solid ${T.w04}`, background:'transparent', cursor:'pointer', textAlign:'left' }}
          >
            <div>
              <p style={{ fontSize:fs.base, fontWeight:500, color:T.w, margin:0 }}>{item.label}</p>
              <p style={{ fontSize:10, color:T.w40, margin:'2px 0 0' }}>{item.sub}</p>
            </div>
            <span style={{ color:T.w25, fontSize:16 }}>›</span>
          </button>
        ))}

        <div style={{ background:T.bg3, borderRadius:16, padding:16, border:`1px solid ${T.brd}`, marginTop:14, marginBottom:14 }}>
          <p style={{ fontSize:11, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 12px' }}>Idioma / Language</p>
          <LanguageSelector />
        </div>

        <Button label="Bloquear Wallet" onClick={lock} variant="ghost"/>
        <p style={{ fontSize:9, color:T.w15, textAlign:'center', marginTop:16 }}>CTG One Wallet · Canonical financial surface</p>
      </div>
    </div>
  )
}
