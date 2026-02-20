# CTG One Wallet — Guía de Despliegue
## Para el equipo de desarrollo

---

## Requisitos del sistema
- Node.js 20+
- npm 10+ o pnpm 9+
- Git

---

## 1. Setup local (5 minutos)

```bash
# Clonar / copiar el proyecto
cd ctg-wallet

# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env.local
# → Editar .env.local con tus claves reales

# Correr en desarrollo
npm run dev
# Abre http://localhost:3000
```

---

## 2. Variables de entorno requeridas

### Mínimo para desarrollo (mock mode):
```
VITE_NETWORK=mumbai
VITE_POLYGON_TESTNET_RPC_URL=https://polygon-mumbai.g.alchemy.com/v2/TU_CLAVE
```

### Para producción completa:
```
VITE_POLYGON_RPC_URL=            # Alchemy/Infura — Polygon Mainnet
VITE_CTG_TOKEN_ADDRESS=          # Dirección del contrato CTG en Polygon
VITE_COINGECKO_API_KEY=          # CoinGecko (gratis en coingecko.com)
VITE_TRANSAK_API_KEY=            # Transak (registro en transak.com)
VITE_ZEROEX_API_KEY=             # 0x Protocol (registro en 0x.org)
VITE_EXCHANGE_RATE_API_URL=      # ExchangeRate-API (gratis)
VITE_API_BASE_URL=               # Tu backend CTG One
VITE_WALLETCONNECT_PROJECT_ID=   # WalletConnect (registro en cloud.walletconnect.com)
```

---

## 3. Proveedores a contratar (antes del launch)

| Servicio | Para qué | Costo estimado | URL |
|----------|----------|----------------|-----|
| **Alchemy** | RPC Polygon | $0-49/mes | alchemy.com |
| **CoinGecko** | Precios cripto | Gratis (demo) / $129/mes (pro) | coingecko.com |
| **Transak** | Off-ramp COP/USD | 0.7% por transacción | transak.com |
| **0x Protocol** | Swap aggregator | $0 (gratis) | 0x.org |
| **ExchangeRate-API** | TRM diaria | Gratis (1500 req/mes) | exchangerate-api.com |
| **Privy** | Wallets embebidas (sin seed phrase) | $0.05/wallet/mes | privy.io |
| **WalletConnect** | Conexión a dApps | Gratis | walletconnect.com |

**Total mínimo mensual: ~$50-200 USD en infraestructura**

---

## 4. Contrato CTG Token (deploy)

El CTG Token debe desplegarse en Polygon como ERC-20 estándar:

```bash
# Instalar Hardhat en proyecto separado
npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox

# Contrato mínimo (OpenZeppelin ERC20)
# Ver: https://docs.openzeppelin.com/contracts/5.x/erc20
```

Parámetros sugeridos:
- **Name:** CTG One Token
- **Symbol:** CTG
- **Decimals:** 18
- **Initial supply:** TBD (por tokenomics)
- **Network:** Polygon Mainnet (chainId: 137)

---

## 5. Estructura del proyecto

```
ctg-wallet/
├── src/
│   ├── components/
│   │   ├── ui/
│   │   │   ├── tokens.ts          ← Design tokens (colores, espaciado)
│   │   │   ├── primitives.tsx     ← Button, Badge, Input, Row...
│   │   │   ├── PinScreen.tsx      ← PIN + ConfirmTxModal
│   │   │   └── AssetIcon.tsx      ← AssetIcon, TxRow, NavBar
│   ├── hooks/
│   │   └── index.ts               ← usePrices, useBalanceSync, etc.
│   ├── screens/
│   │   ├── HomeScreen.tsx         ← Pantalla principal
│   │   ├── SwapScreen.tsx         ← Motor de swap
│   │   ├── OffRampScreen.tsx      ← Retiro a banco (3 pasos)
│   │   ├── SendScreen.tsx         ← Envío de tokens
│   │   └── OtherScreens.tsx       ← Receive, Portfolio, Profile
│   ├── services/
│   │   ├── blockchainService.ts   ← ethers.js, balances, transacciones
│   │   ├── priceService.ts        ← CoinGecko API
│   │   ├── swapService.ts         ← 0x Protocol
│   │   ├── offRampService.ts      ← Transak + TRM
│   │   └── securityService.ts     ← PIN hash, auto-lock
│   ├── store/
│   │   └── walletStore.ts         ← Zustand (estado global)
│   ├── types/
│   │   └── index.ts               ← TypeScript interfaces
│   ├── constants/
│   │   └── index.ts               ← Contratos, assets, fees
│   ├── utils/
│   │   └── index.ts               ← Formateo, validación
│   ├── App.tsx                    ← Router + providers
│   └── main.tsx                   ← Entry point
├── .env.example                   ← Template de variables
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 6. Build para producción

```bash
# Type check
npm run type-check

# Build optimizado
npm run build

# Preview local del build
npm run preview
```

El build genera `/dist` — deploy en:
- **Vercel:** `vercel deploy` (recomendado, CI/CD automático)
- **Netlify:** drag & drop la carpeta `/dist`
- **AWS S3 + CloudFront:** para escala enterprise

---

## 7. Próximos pasos técnicos (roadmap)

### Semana 1-2: Blockchain real
- [ ] Conectar Alchemy RPC en `.env.local`
- [ ] Deployar CTG Token en Mumbai testnet
- [ ] Testear `fetchAllBalances()` con wallet real
- [ ] Integrar Privy para auth sin seed phrase

### Semana 3-4: Pagos reales
- [ ] Cuenta Transak (KYC empresarial: ~3-5 días hábiles)
- [ ] Configurar PSE para Colombia
- [ ] Testear off-ramp completo en staging

### Semana 5-6: Swap real
- [ ] Registrar en 0x Protocol API
- [ ] Testear `getSwapQuote()` con cantidades reales
- [ ] Conectar `executeSwap()` con signer real

### Semana 7-8: Notificaciones + Analytics
- [ ] WebSocket para transacciones en tiempo real
- [ ] Push notifications (Firebase Cloud Messaging)
- [ ] Dashboard admin para monitoreo

---

## 8. Seguridad antes del launch

- [ ] Audit del contrato CTG Token (Certik, OpenZeppelin)
- [ ] Penetration test del backend API
- [ ] Implementar rate limiting en todos los endpoints
- [ ] Multi-sig para treasury (Gnosis Safe)
- [ ] Bug bounty program (Immunefi)

---

## Contacto técnico
Proyecto: CTG One Corporation
Repositorio: [configurar en GitHub/GitLab privado]
