import { ReceiveScreen as LegacyReceiveScreen } from './OtherScreens'
import { useWalletStore } from '@/store/walletStore'
import { InfoBox, ScreenHeader } from '@/components/ui/primitives'
import { T, fs } from '@/components/ui/tokens'

interface Props { onBack: () => void }

/**
 * Canonical receive boundary.
 *
 * The current CTG One wallet identity contract certifies the verified primary
 * Privy EVM address for the Polygon runtime. Other network selectors remain
 * portfolio/watch-only UX and must not turn a locally persisted BTC address or
 * a generic EVM address into an advertised deposit rail.
 */
export default function ReceiveScreen({ onBack }: Props) {
  const activeChain = useWalletStore(s => s.activeChain)

  if (activeChain !== 'polygon') {
    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
        <ScreenHeader title="Recibir" onBack={onBack}/>
        <div style={{ flex:1, padding:'12px 20px 24px', overflowY:'auto' }}>
          <InfoBox color={T.amber}>
            Recibir está habilitado únicamente sobre la red Polygon certificada por la identidad canónica CTG One.
          </InfoBox>
          <div style={{ marginTop:16, border:`1px solid ${T.brd}`, borderRadius:16, background:T.bg3, padding:18 }}>
            <p style={{ margin:0, fontSize:fs.sm, color:T.w60, lineHeight:1.65 }}>
              Cambia la red activa a Polygon desde Inicio. Las vistas Bitcoin, Ethereum y BNB permanecen informativas/watch-only hasta que CTG One publique y verifique una capability específica para recibir en esas redes.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return <LegacyReceiveScreen onBack={onBack}/>
}
