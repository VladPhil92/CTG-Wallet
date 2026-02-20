# CTG Wallet 💰

**Multi-asset crypto wallet for the CTG One ecosystem**

Modern, secure, and user-friendly wallet built for CTG One Corporation's integrated business ecosystem.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.3-61dafb)](https://reactjs.org/)

---

## ✨ Features

- 🔐 **Secure Wallet Management** - PIN protection, auto-lock, biometric support (coming soon)
- 💱 **Multi-Asset Support** - CTG, USDC, USDT, POL, WETH, WBTC on Polygon Network
- 🔄 **Instant Swaps** - Best rates via 0x Protocol aggregator (QuickSwap, Uniswap v3)
- 🏦 **Fiat Off-Ramp** - Direct bank transfers (PSE Colombia, wire transfers)
- 🌍 **Multi-Currency** - Display in COP, USD, EUR, MXN
- 📊 **Portfolio Tracking** - Real-time prices, charts, transaction history
- 📱 **Mobile-First UI** - Optimized for seamless mobile experience

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 20+ ([Download](https://nodejs.org/))
- **npm** 10+ (comes with Node.js)
- **Git** ([Download](https://git-scm.com/))

### Installation

```bash
# Clone the repository
git clone https://github.com/ctg-one/ctg-wallet.git
cd ctg-wallet

# Install dependencies
npm install

# Copy environment template
cp .env.example .env.local

# Edit .env.local with your API keys
# See "Environment Variables" section below

# Start development server
npm run dev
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
# Development
npm run dev              # Start dev server (http://localhost:3000)

# Building
npm run build            # Production build → /dist
npm run preview          # Preview production build locally

# Code Quality
npm run lint             # Run ESLint
npm run type-check       # TypeScript type checking

# Testing (after setup)
npm run test             # Run tests (Vitest)
npm run test:ui          # Tests with UI
npm run test:coverage    # Coverage report
npm run test:e2e         # E2E tests (Playwright)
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

### Quick Deploy to Vercel
```bash
npm run build
vercel deploy
```

### Production Checklist
- [ ] All environment variables configured
- [ ] CTG Token deployed to Polygon Mainnet
- [ ] Privy integration completed
- [ ] Transak production account activated (KYC)
- [ ] All tests passing (>80% coverage)
- [ ] Security audit completed (CertiK/OpenZeppelin)
- [ ] Lighthouse score >90 (performance, accessibility)

---

## 📊 Roadmap

### Phase 1: Launch (Current)
- [x] Core wallet functionality (send, receive)
- [x] Multi-asset support (6 tokens)
- [x] Swap integration (0x Protocol)
- [x] Off-ramp (Transak + PSE Colombia)
- [ ] Privy integration (embedded wallets)
- [ ] Test coverage >80%

### Phase 2: Growth (Q2 2026)
- [ ] WalletConnect v2 (dApp connections)
- [ ] Staking (CTG token rewards)
- [ ] Governance (DAO voting)
- [ ] NFT gallery (OpenSea API)

### Phase 3: Scale (Q3 2026)
- [ ] DeFi integrations (Aave, Compound)
- [ ] P2P transfers (@username)
- [ ] Price alerts & notifications
- [ ] Multi-language support (ES, EN, PT)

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
