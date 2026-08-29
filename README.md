# CTG Wallet 💰

**Multi-asset crypto wallet for the CTG One ecosystem**

Modern, secure, and user-friendly wallet built for CTG One Corporation's integrated business ecosystem.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.3-61dafb)](https://reactjs.org/)

---

## ✨ Features

- 🔐 **Secure Wallet Management** - PIN protection, auto-lock, biometric support
- 💱 **Multi-Asset Support** - CTG, USDC, USDT, POL, WETH, WBTC on Polygon Network
- 🔄 **Instant Swaps** - Best rates via 0x Protocol aggregator (QuickSwap, Uniswap v3)
- 🏦 **Fiat Off-Ramp** - Direct bank transfers (PSE Colombia, COP/USD/EUR/MXN)
- 🌍 **Multi-Currency** - Display in COP, USD, EUR, MXN
- 📊 **Portfolio Tracking** - Real-time prices, charts, full transaction history
- 🌐 **CTG Ecosystem Dashboard** - Staking, rewards tiers, bookings (on-chain, Polygon)
- 🔔 **Notifications** - Confirmed txs, price alerts, commissions
- 🗺️ **i18n** - Español / English (auto-detect + manual selector)
- 📱 **Mobile-First UI** - Optimized for seamless mobile experience

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 20+ ([Download](https://nodejs.org/))
- **pnpm** 10+ — gestor de paquetes recomendado: `npm install -g pnpm`
- **Git** ([Download](https://git-scm.com/))

### Installation

```bash
# Clonar el repositorio
git clone https://github.com/VladPhil92/CTG-Wallet.git
cd CTG-Wallet

# Instalar dependencias (usar pnpm, no npm)
pnpm install

# Copiar plantilla de variables de entorno
copy .env.example .env.local   # Windows
# cp .env.example .env.local   # Mac/Linux

# Editar .env.local con tus API keys
# Ver sección "Environment Variables" abajo

# Iniciar servidor de desarrollo
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 18 + TypeScript 5.3 |
| **Build Tool** | Vite 5.1 |
| **Blockchain** | Ethers.js v6 (Polygon) |
| **State** | Zustand 4.5 |
| **Routing** | React Router v6 |
| **Data Fetching** | TanStack Query v5 |
| **Styling** | Custom design tokens + CSS-in-JS |
| **Charts** | Recharts 2.12 |
| **Forms** | Native + validation utils |
| **QR Codes** | qrcode.react |
| **Notifications** | react-hot-toast |

---

## 📁 Project Structure

```
ctg-wallet/
├── src/
│   ├── components/          # Reusable UI components
│   │   └── ui/              # Design system primitives
│   │       ├── tokens.ts    # Design tokens (colors, spacing)
│   │       ├── primitives.tsx  # Button, Input, Badge, etc.
│   │       ├── PinScreen.tsx   # PIN entry modal
│   │       └── AssetIcon.tsx   # Asset icons, tx rows, navbar
│   ├── screens/             # App screens (pages)
│   │   ├── HomeScreen.tsx   # Main dashboard
│   │   ├── SwapScreen.tsx   # Token swap interface
│   │   ├── OffRampScreen.tsx  # Fiat withdrawal (3 steps)
│   │   ├── SendScreen.tsx   # Send tokens
│   │   ├── ReceiveScreen.tsx  # Receive tokens (QR)
│   │   ├── PortfolioScreen.tsx  # Full portfolio view
│   │   └── ProfileScreen.tsx    # User settings
│   ├── services/            # Business logic & external APIs
│   │   ├── blockchainService.ts  # Ethers.js, balances, tx
│   │   ├── priceService.ts       # CoinGecko price feeds
│   │   ├── swapService.ts        # 0x Protocol integration
│   │   ├── offRampService.ts     # Transak fiat gateway
│   │   └── securityService.ts    # PIN, auto-lock, auth
│   ├── store/               # Global state (Zustand)
│   │   └── walletStore.ts   # Wallet state + persistence
│   ├── hooks/               # Custom React hooks
│   │   └── index.ts         # usePrices, useBalanceSync, etc.
│   ├── types/               # TypeScript type definitions
│   │   └── index.ts         # Asset, Transaction, User types
│   ├── constants/           # App constants & configs
│   │   └── index.ts         # Assets, fees, networks
│   ├── utils/               # Helper functions
│   │   └── index.ts         # Formatting, validation
│   ├── App.tsx              # Root component + routing
│   └── main.tsx             # Entry point
├── public/                  # Static assets
├── .env.example             # Environment variables template
├── package.json             # Dependencies & scripts
├── tsconfig.json            # TypeScript config
├── vite.config.ts           # Vite config
└── DEPLOYMENT.md            # Deployment guide
```

---

## 🔧 Available Scripts

```bash
# Desarrollo
pnpm dev              # Servidor de desarrollo (http://localhost:3000)

# Build
pnpm build            # Build de producción → /dist
pnpm preview          # Preview del build local

# Calidad de código
pnpm lint             # ESLint
pnpm type-check       # TypeScript

# Tests
pnpm test             # Vitest (watch mode)
pnpm test -- --run    # Vitest (una sola pasada)
pnpm test:coverage    # Reporte de cobertura
pnpm test:e2e         # E2E con Playwright
```

---

## 🌐 Environment Variables

Create a `.env.local` file based on `.env.example`:

### Required for Development (Mock Mode)
```env
VITE_NETWORK=mumbai
VITE_POLYGON_TESTNET_RPC_URL=https://polygon-mumbai.g.alchemy.com/v2/YOUR_KEY
```

### Full Production Setup
```env
# Blockchain
VITE_POLYGON_RPC_URL=                 # Alchemy/Infura Polygon Mainnet
VITE_CTG_TOKEN_ADDRESS=               # CTG Token contract address
VITE_POLYGON_TESTNET_RPC_URL=         # Mumbai testnet RPC

# Prices
VITE_COINGECKO_API_KEY=               # CoinGecko API key
VITE_COINGECKO_API_URL=https://api.coingecko.com/api/v3

# Fiat On/Off-Ramp
VITE_TRANSAK_API_KEY=                 # Transak API key
VITE_TRANSAK_ENV=STAGING              # STAGING | PRODUCTION
VITE_TRANSAK_URL=https://staging-global.transak.com

# Swap
VITE_ZEROEX_API_URL=https://polygon.api.0x.org
VITE_ZEROEX_API_KEY=                  # 0x Protocol API key

# Exchange Rates
VITE_EXCHANGE_RATE_API_URL=           # ExchangeRate-API endpoint

# Backend
VITE_API_BASE_URL=https://api.ctgone.com/v1
VITE_API_KEY=                         # CTG One backend API key

# Auth (coming soon)
VITE_PRIVY_APP_ID=                    # Privy embedded wallets

# WalletConnect
VITE_WALLETCONNECT_PROJECT_ID=        # WalletConnect v2 project ID
```

### API Keys - Where to Get Them

| Service | Purpose | Link | Cost |
|---------|---------|------|------|
| **Alchemy** | Polygon RPC | [alchemy.com](https://alchemy.com) | Free tier available |
| **CoinGecko** | Price feeds | [coingecko.com/api](https://www.coingecko.com/en/api) | Free / $129/mo Pro |
| **Transak** | Fiat on/off-ramp | [transak.com](https://transak.com) | 0.7% per transaction |
| **0x Protocol** | Swap aggregator | [0x.org](https://0x.org) | Free |
| **ExchangeRate-API** | Fiat rates | [exchangerate-api.com](https://www.exchangerate-api.com/) | Free (1500 req/mo) |
| **Privy** | Wallet management | [privy.io](https://privy.io) | $0.05/wallet/mo |

---

## 🏗️ Development Workflow

### Branch Strategy
- `main` - Production (protected)
- `develop` - Development (default branch)
- `feature/*` - New features
- `fix/*` - Bug fixes
- `hotfix/*` - Critical production fixes

### Commit Conventions
```
feat: Add swap price impact warning
fix: Resolve balance refresh issue
docs: Update README with new env vars
test: Add tests for swapService
chore: Update dependencies
```

### Pull Request Process
1. Create feature branch from `develop`
2. Write tests for new code
3. Ensure all checks pass (lint, type-check, tests)
4. Request review from 2 team members
5. Merge after approval

---

## 🧪 Testing

### Unit Tests (Services & Utils)
```bash
npm run test
```

### Integration Tests (Components)
```bash
npm run test -- src/screens
```

### E2E Tests (User Flows)
```bash
npm run test:e2e
```

**Coverage Goals:**
- Services: >80%
- Components: >60%
- E2E: Critical paths (send, swap, off-ramp)

---

## 🔐 Security

### Key Management
- ⚠️ **IMPORTANT**: Never commit `.env.local` or `.env.production`
- Private keys are managed via **Privy** (embedded wallets with MPC)
- PIN is hashed with SHA-256 + device-specific salt
- Auto-lock after 5 minutes of inactivity
- Biometric authentication support (Face ID, Touch ID)

### Reporting Vulnerabilities
**Do NOT open public issues for security bugs.**

Email: security@ctgone.com  
Expected response: 48 hours

---

## 🚀 Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions.

### Deploy a Vercel

1. Conecta el repositorio en [vercel.com](https://vercel.com)
2. Agrega todas las variables de entorno en **Settings > Environment Variables**
3. El archivo `vercel.json` ya configura los rewrites SPA y headers de caché
4. Deploy automático en cada push a `master`

```bash
# O deploy manual:
pnpm build
vercel deploy
```

### Instalación manual de paquetes bloqueados por red

Si `pnpm add` falla por timeout, usa npm con legacy deps:

```bash
# Privy (autenticación con wallet embebida MPC)
npm install @privy-io/react-auth viem --legacy-peer-deps

# Sentry (monitoreo de errores en producción)
npm install @sentry/react --legacy-peer-deps
```

Tras instalar Sentry, inicializa en `src/main.tsx`:
```ts
import * as Sentry from '@sentry/react'
Sentry.init({ dsn: import.meta.env.VITE_SENTRY_DSN })
```

### Production Checklist
- [ ] Todas las variables de entorno configuradas en Vercel
- [ ] CTG Token V4 upgrade completado (Timelock programado)
- [ ] `@privy-io/react-auth` instalado y auth real activa
- [ ] `@sentry/react` instalado y DSN configurado
- [ ] Transak cuenta de producción activada (KYC)
- [ ] Tests pasando (>80% cobertura)
- [ ] Audit de seguridad completado

---

## 📊 Roadmap

### Phase 1: Core Wallet ✅ Completado
- [x] Funcionalidad core (send, receive, swap, off-ramp)
- [x] Multi-asset support (CTG, USDC, USDT, POL, WETH, WBTC)
- [x] Swap 0x Protocol · Off-ramp Transak + PSE Colombia
- [x] Portfolio con gráficas, historial de transacciones
- [x] Seguridad: PIN, auto-lock, ErrorBoundary

### Phase 2: Auth SDK ⚠️ Pendiente (instalación manual)
- [ ] `@privy-io/react-auth` — auth con wallet embebida MPC
- [ ] WalletConnect v2 (conectar MetaMask, etc.)

### Phase 3: CTG Ecosystem ✅ Completado
- [x] `ctgEcosystemService.ts` — ABIs para 5 contratos on-chain
- [x] 8 hooks de React Query (staking, rewards, bookings, overview)
- [x] `EcosystemScreen` — dashboard on-chain con 4 tabs
- [x] Compatibilidad CTGOneV3 / V4

### Phase 4: Production Ready ✅ Completado
- [x] i18n ES/EN con react-i18next + LanguageSelector
- [x] `NotificationsScreen` y `HistoryScreen`
- [x] QR Code real (qrcode.react)
- [x] `vercel.json` con SPA rewrites + cache headers
- [x] `.env.example` documentado
- [ ] `@sentry/react` — instalar manualmente (ver Deployment)

---

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

### Development Setup
```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Run tests
npm run test

# Build for production
npm run build
```

---

## 📄 License

MIT License - see [LICENSE](./LICENSE) file for details.

---

## 👥 Team

**CTG One Corporation**  
Founded 2024 | Cartagena, Colombia

- Website: [ctgone.com](https://ctgone.com)
- Email: contact@ctgone.com
- Twitter: [@CTGOneCorp](https://twitter.com/CTGOneCorp)

---

## 📞 Support

- 📚 Documentation: [docs.ctgone.com/wallet](https://docs.ctgone.com/wallet)
- 💬 Discord: [discord.gg/ctgone](https://discord.gg/ctgone)
- 📧 Email: support@ctgone.com

---

## 🙏 Acknowledgments

- [Polygon](https://polygon.technology/) - Layer 2 scaling solution
- [0x Protocol](https://0x.org/) - Swap aggregation
- [Transak](https://transak.com/) - Fiat gateway
- [Privy](https://privy.io/) - Embedded wallet infrastructure
- [Alchemy](https://alchemy.com/) - Blockchain infrastructure

---

**Built with ❤️ in Cartagena, Colombia**
