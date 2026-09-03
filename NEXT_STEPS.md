# 🚀 Next Steps - CTG Wallet Development

> **⚠️ Nota de estado (obsoleta, no reflejar el estado actual del proyecto)**
> Este documento es una foto de una sola sesión de trabajo, fechada el 20 de
> febrero de 2026, cuando el proyecto era un shell local sin Privy integrado.
> La Fase 2 ("Integrar Privy para wallet management") descrita abajo ya está
> completa: existen `PrivyProvider`, `CanonicalAuthProvider`,
> `CanonicalWalletIdentityGate` y el puente de identidad canónica con
> `ctgone.com` (ver `src/hooks/useCanonicalWalletIdentityLink.ts` y
> `src/services/canonicalWalletApi.ts`). Ninguna de las secciones de abajo
> describe el estado real del código ni el roadmap vigente. Se conserva
> como registro histórico.

**Última actualización**: 20 de febrero de 2026  
**Estado actual**: Phase 1 Complete, Ready for Phase 2

---

## ✅ Lo que Tenemos Ahora

### Infrastructure ✅
- [x] Git repository inicializado
- [x] Branch strategy (master + develop)
- [x] 4 commits con trabajo profesional
- [x] .gitignore configurado
- [x] Node.js v24.12.0 + npm v11.6.2

### Testing ✅
- [x] 110 tests (100% passing)
- [x] Vitest configurado
- [x] Playwright configurado
- [x] Coverage reporting setup
- [x] Test mocks funcionando

### CI/CD ✅
- [x] GitHub Actions workflows (ci.yml, deploy-staging.yml)
- [x] PR template
- [x] Dependabot configurado
- [x] Build automation

### Documentation ✅
- [x] README.md completo
- [x] CONTRIBUTING.md
- [x] SECURITY.md
- [x] PROGRESO_COMPLETADO.md
- [x] Technical analysis docs

### Configuration ✅
- [x] ESLint configurado
- [x] TypeScript configurado
- [x] Vite configurado
- [x] .env.local creado

---

## ⚠️ Pending Issues (Quick Fixes)

### 1. TypeScript Warnings 🔧
**Priority**: Medium  
**Time**: 2-3 hours

Resolver warnings de TypeScript antes de production:

#### Unused Imports
```typescript
// Remover imports no usados en:
- src/components/ui/AssetIcon.tsx (br, Badge, statusColors)
- src/components/ui/PinScreen.tsx (useRef)
- src/screens/*.tsx (varios)
- src/services/*.ts (Transaction import)
- src/test/setup.ts (expect)
```

#### Asset Type Definition
```typescript
// Agregar campo faltante en src/types/index.ts
export interface Asset {
  symbol: AssetSymbol
  name: string
  color: string
  bgColor: string
  decimals: number
  network: 'Polygon'
  contractAddress: string
  coingeckoId: string
  isStable: boolean
  phase: 1 | 2
  priceUSD?: number  // ← Agregar este campo opcional
}
```

#### Props Type Consistency
```typescript
// En screens, usar tipo consistente para onNavigate
interface ScreenProps {
  onNavigate: (screen: string) => void  // ← Cambiar de ScreenId a string
}
```

### 2. Build Verification ✅
Después de resolver TypeScript warnings:
```bash
npm run type-check  # Debe pasar sin errores
npm run build       # Debe completar exitosamente
npm run preview     # Verificar que corra
```

---

## 🎯 Immediate Next Steps (This Week)

### Step 1: Push to Remote Repository ⏭️

```bash
# 1. Crear repositorio en GitHub
# Ir a: https://github.com/new
# Nombre: ctg-wallet
# Privado: Yes
# No inicializar con README (ya tenemos)

# 2. Agregar remote
git remote add origin https://github.com/ctg-one/ctg-wallet.git

# 3. Push branches
git push -u origin master
git push origin develop

# 4. Configurar branch protection en GitHub
# Settings → Branches → Add rule
# Branch name pattern: master
# - Require pull request before merging
# - Require approvals: 2
# - Require status checks to pass: CI
```

### Step 2: Configure GitHub Secrets ⏭️

Ir a: `Settings → Secrets and variables → Actions → New repository secret`

Agregar:
```
VERCEL_TOKEN          = [obtener de vercel.com/account/tokens]
VERCEL_ORG_ID         = [obtener de vercel.com/teams/settings]
VERCEL_PROJECT_ID     = [crear proyecto en Vercel primero]
CODECOV_TOKEN         = [opcional, de codecov.io]
```

### Step 3: Obtener API Keys para Desarrollo ⏭️

#### Alchemy (RPC Provider)
1. Ir a: https://alchemy.com
2. Sign up / Log in
3. Create App → "CTG Wallet Mumbai"
4. Network: Polygon Mumbai
5. Copiar API Key
6. Editar `.env.local`:
   ```
   VITE_POLYGON_TESTNET_RPC_URL=https://polygon-mumbai.g.alchemy.com/v2/YOUR_KEY
   ```

#### CoinGecko (Price Feeds)
1. Ir a: https://www.coingecko.com/en/api
2. Free tier: 30 calls/min (suficiente para dev)
3. Copiar API Key
4. Editar `.env.local`:
   ```
   VITE_COINGECKO_API_KEY=YOUR_KEY
   ```

### Step 4: Fix TypeScript Issues ⏭️

```bash
# Crear branch para fixes
git checkout develop
git checkout -b fix/typescript-warnings

# Arreglar issues (ver sección "Pending Issues" arriba)

# Verificar
npm run type-check
npm run build

# Commit y PR
git add .
git commit -m "fix: Resolve TypeScript warnings"
git push origin fix/typescript-warnings

# Crear PR en GitHub: fix/typescript-warnings → develop
```

---

## 📅 Phase 2 Planning (Next 2 Weeks)

### Week 1: Security Foundation

#### Day 1-2: Privy Integration
- [ ] Create Privy account (privy.io)
- [ ] Install Privy SDK (`npm install @privy-io/react-auth`)
- [ ] Replace mock user with Privy auth
- [ ] Implement onboarding flow
  - [ ] Login with Google/Email
  - [ ] Auto-create wallet
  - [ ] Import wallet option

#### Day 3-4: Error Handling
- [ ] Install Sentry (`npm install @sentry/react`)
- [ ] Configure error boundaries
- [ ] Add retry logic to services (axios-retry)
- [ ] Improve error messages for users

#### Day 5: Testing
- [ ] Write tests for Privy integration
- [ ] Test error boundaries
- [ ] E2E test for auth flow

### Week 2: Smart Contract

#### Day 1-3: CTG Token Development
```bash
# Crear proyecto Hardhat separado
mkdir ctg-token-contract
cd ctg-token-contract
npm init -y
npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox
npx hardhat
```

Contract template:
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract CTGToken is ERC20, Ownable {
    constructor(uint256 initialSupply) ERC20("CTG One Token", "CTG") {
        _mint(msg.sender, initialSupply * 10 ** decimals());
    }
}
```

#### Day 4: Deploy to Mumbai Testnet
```bash
# Install dependencies
npm install @openzeppelin/contracts

# Deploy script
npx hardhat run scripts/deploy.js --network mumbai

# Verify on PolygonScan
npx hardhat verify --network mumbai DEPLOYED_ADDRESS
```

#### Day 5: Update App with Real Contract
- [ ] Update `VITE_CTG_TOKEN_ADDRESS` in `.env.local`
- [ ] Test balance fetching with real contract
- [ ] Test token transfers

---

## 🔍 Quality Checklist Before Production

### Code Quality
- [ ] All TypeScript errors resolved
- [ ] ESLint warnings < 10
- [ ] No console.logs in production code
- [ ] All TODOs addressed or documented

### Testing
- [ ] Test coverage > 80% in services
- [ ] All E2E tests passing
- [ ] Manual testing completed
- [ ] Load testing done (if applicable)

### Security
- [ ] No secrets in code
- [ ] All env vars documented
- [ ] Security audit scheduled (CertiK)
- [ ] Penetration testing scheduled

### Performance
- [ ] Bundle size < 500KB
- [ ] First Contentful Paint < 3s
- [ ] Time to Interactive < 5s
- [ ] Lighthouse score > 90

### Documentation
- [ ] README up to date
- [ ] API docs complete
- [ ] Deployment guide tested
- [ ] Runbook for incidents

---

## 📚 Resources & Links

### Services to Setup
1. **Privy** - https://privy.io (Wallet management)
2. **Alchemy** - https://alchemy.com (RPC provider)
3. **Vercel** - https://vercel.com (Hosting)
4. **Sentry** - https://sentry.io (Error tracking)
5. **Codecov** - https://codecov.io (Coverage reports)

### Documentation
- Privy Docs: https://docs.privy.io
- Alchemy Docs: https://docs.alchemy.com
- Hardhat Docs: https://hardhat.org/docs
- OpenZeppelin: https://docs.openzeppelin.com

### Tools
- GitHub Actions: https://docs.github.com/actions
- Vitest: https://vitest.dev
- Playwright: https://playwright.dev

---

## 🎓 Learning Resources

### Smart Contracts
- OpenZeppelin Wizard: https://wizard.openzeppelin.com
- Solidity by Example: https://solidity-by-example.org
- Hardhat Tutorial: https://hardhat.org/tutorial

### Web3 Development
- Ethereum Dev Docs: https://ethereum.org/developers
- Polygon Docs: https://docs.polygon.technology
- ethers.js Docs: https://docs.ethers.org

---

## 📞 Support & Help

### Technical Questions
- Discord: [CTG One Discord] (crear)
- Email: dev@ctgone.com
- GitHub Issues: Use para reportar bugs

### External Support
- Privy Discord: https://discord.gg/privy
- Polygon Discord: https://discord.gg/polygon
- Alchemy Discord: https://discord.gg/alchemy

---

## ✅ Quick Commands Reference

```bash
# Development
npm run dev              # Start dev server
npm run test             # Run tests
npm run lint             # Lint code
npm run type-check       # Check types
npm run build            # Build for production

# Git Workflow
git checkout develop                    # Switch to develop
git pull origin develop                 # Update
git checkout -b feature/your-feature    # New feature
git add .                               # Stage changes
git commit -m "feat: description"       # Commit
git push origin feature/your-feature    # Push
# Create PR on GitHub

# Testing
npm run test:ui          # Tests with UI
npm run test:coverage    # Coverage report
npm run test:e2e         # E2E tests

# Production
npm run build            # Build
npm run preview          # Preview build
```

---

## 🎯 Success Metrics

### Development (Current)
- ✅ Test coverage: 65%
- ✅ Tests passing: 100%
- ✅ CI/CD: Configured
- ⏳ TypeScript: Warnings pending

### Phase 2 Goals (2 weeks)
- [ ] Privy integrated: 100%
- [ ] CTG Token deployed: Mumbai
- [ ] Test coverage: > 75%
- [ ] E2E tests: Auth flow covered

### Phase 3 Goals (4 weeks)
- [ ] All APIs: Production
- [ ] Test coverage: > 85%
- [ ] Performance: Lighthouse > 85
- [ ] Security: Audit scheduled

---

**Next immediate action**: 
1. Create GitHub repository
2. Push code
3. Configure CI/CD secrets
4. Fix TypeScript warnings

**Estimated time to production-ready**: 6-8 weeks from now

---

**Last updated**: 20 Feb 2026, 19:20  
**Document owner**: CTG One Development Team
