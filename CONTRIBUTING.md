# Contributing to CTG Wallet

Thank you for your interest in contributing to CTG Wallet! This document provides guidelines and instructions for contributing to the project.

---

## 📋 Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Coding Standards](#coding-standards)
- [Testing Guidelines](#testing-guidelines)
- [Commit Message Guidelines](#commit-message-guidelines)
- [Pull Request Process](#pull-request-process)
- [Project Structure](#project-structure)

---

## 📜 Code of Conduct

### Our Standards

- **Be respectful** and inclusive
- **Provide constructive feedback**
- **Focus on what's best** for the project and community
- **Show empathy** towards other contributors
- **Accept responsibility** for mistakes

### Unacceptable Behavior

- Harassment, discrimination, or offensive comments
- Trolling, insulting, or derogatory remarks
- Public or private harassment
- Publishing others' private information
- Any conduct inappropriate in a professional setting

---

## 🚀 Getting Started

### Prerequisites

- Node.js 20+
- Node.js 24.20.0 (see `.nvmrc`) (which bundles npm 11). npm 10 cannot install the committed lockfile (`npm ci` reports `Missing: @noble/hashes` from lock file); `engine-strict` now rejects it with a clear message.
- Git
- Code editor (VS Code recommended)

### Setup

1. **Fork the repository** on GitHub
2. **Clone your fork**:
   ```bash
   git clone https://github.com/YOUR_USERNAME/ctg-wallet.git
   cd ctg-wallet
   ```
3. **Add upstream remote**:
   ```bash
   git remote add upstream https://github.com/ctg-one/ctg-wallet.git
   ```
4. **Install dependencies**:
   ```bash
   npm ci
   ```
5. **Create `.env.local`**:
   ```bash
   cp .env.example .env.local
   # Edit with your API keys for local development
   ```
6. **Start development server**:
   ```bash
   npm run dev
   ```

---

## 🔄 Development Workflow

### Branch Strategy

```
main           ← Production (protected, requires reviews)
  ↑
develop        ← Development (default branch)
  ↑
feature/xyz    ← New features
fix/abc        ← Bug fixes
hotfix/urgent  ← Critical production fixes
```

### Creating a Feature Branch

```bash
# Update your local develop branch
git checkout develop
git pull upstream develop

# Create feature branch
git checkout -b feature/your-feature-name

# Work on your changes...

# Push to your fork
git push origin feature/your-feature-name
```

### Keeping Your Branch Updated

```bash
# While on your feature branch
git fetch upstream
git rebase upstream/develop

# If conflicts occur, resolve them and:
git rebase --continue
```

---

## 📝 Coding Standards

### TypeScript

- **Strict mode enabled** - no `any` types unless absolutely necessary
- Use **interfaces** for object shapes
- Use **type aliases** for unions/primitives
- Export types from `src/types/index.ts`

**Example:**
```typescript
// ✅ Good
interface UserProfile {
  id: string
  name: string
  email: string
}

// ❌ Avoid
const user: any = { /* ... */ }
```

### React Components

- **Functional components** with hooks (no class components)
- Use **TypeScript** for prop types
- Keep components **small and focused** (<300 lines)
- Extract complex logic to **custom hooks**

**Example:**
```typescript
interface ButtonProps {
  label: string
  onClick: () => void
  disabled?: boolean
}

export const Button: React.FC<ButtonProps> = ({ label, onClick, disabled = false }) => {
  return (
    <button onClick={onClick} disabled={disabled}>
      {label}
    </button>
  )
}
```

### File Naming

- **Components**: PascalCase (e.g., `SwapScreen.tsx`)
- **Utilities**: camelCase (e.g., `formatCurrency.ts`)
- **Hooks**: camelCase starting with `use` (e.g., `usePrices.ts`)
- **Types**: PascalCase interfaces (e.g., `Transaction`, `AssetBalance`)

### Code Organization

```typescript
// 1. Imports (external, then internal)
import React, { useState } from 'react'
import { useWalletStore } from '@/store/walletStore'

// 2. Types/Interfaces
interface ComponentProps {
  // ...
}

// 3. Component definition
export const Component: React.FC<ComponentProps> = (props) => {
  // 4. Hooks
  const state = useWalletStore(s => s.someState)
  const [localState, setLocalState] = useState(0)

  // 5. Event handlers
  const handleClick = () => {
    // ...
  }

  // 6. Render
  return (
    <div>{/* ... */}</div>
  )
}
```

### Style Guidelines

- Use **inline styles** with design tokens from `src/components/ui/tokens.ts`
- Avoid hardcoded values (colors, spacing, font sizes)
- Mobile-first responsive design

**Example:**
```typescript
import { T, fs, br } from '@/components/ui/tokens'

<div style={{
  background: T.bg2,
  padding: '16px',
  borderRadius: br.md,
  fontSize: fs.base,
  color: T.w
}}>
  Content
</div>
```

---

## 🧪 Testing Guidelines

### Test Coverage Requirements

- **Services**: >80% coverage (critical business logic)
- **Components**: >60% coverage
- **Utils**: >90% coverage
- **E2E**: All critical user flows

### Writing Tests

#### Unit Tests (Vitest)

```typescript
// src/services/__tests__/blockchainService.test.ts
import { describe, it, expect } from 'vitest'
import { isValidPolygonAddress, shortenAddress } from '../blockchainService'

describe('blockchainService', () => {
  describe('isValidPolygonAddress', () => {
    it('should validate correct address', () => {
      expect(isValidPolygonAddress('0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1')).toBe(true)
    })

    it('should reject invalid address', () => {
      expect(isValidPolygonAddress('invalid')).toBe(false)
    })
  })

  describe('shortenAddress', () => {
    it('should shorten address with default chars', () => {
      expect(shortenAddress('0x742d35Cc6634C0532925a3b8D4C9E5d4b2C1a8F1'))
        .toBe('0x742d...a8F1')
    })
  })
})
```

#### Component Tests

```typescript
// src/screens/__tests__/HomeScreen.test.tsx
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import HomeScreen from '../HomeScreen'

describe('HomeScreen', () => {
  it('should render portfolio total', () => {
    render(<HomeScreen onNavigate={() => {}} />)
    expect(screen.getByText(/Portafolio Total/i)).toBeInTheDocument()
  })
})
```

### Running Tests

```bash
# Run all tests
npm run test

# Watch mode
npm run test -- --watch

# Coverage report
npm run test:coverage

# E2E tests
npm run test:e2e
```

---

## 💬 Commit Message Guidelines

We follow [Conventional Commits](https://www.conventionalcommits.org/) specification.

### Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, no logic change)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks (dependencies, configs)
- `perf`: Performance improvements

### Examples

```bash
# Feature
feat(swap): add price impact warning for large trades

# Bug fix
fix(balance): resolve race condition in balance refresh

# Documentation
docs(readme): update environment variables section

# Test
test(security): add tests for PIN verification

# Chore
chore(deps): update ethers.js to v6.11.1
```

### Commit Message Rules

- Use **present tense** ("add feature" not "added feature")
- Use **imperative mood** ("move cursor to..." not "moves cursor to...")
- First line should be **<72 characters**
- Reference issues/PRs in footer: `Fixes #123` or `Closes #456`

---

## 🔀 Pull Request Process

### Before Submitting

- [ ] Code follows project style guidelines
- [ ] Tests added/updated and passing
- [ ] Documentation updated (if needed)
- [ ] No lint errors (`npm run lint`)
- [ ] Type checking passes (`npm run type-check`)
- [ ] Builds successfully (`npm run build`)

### Creating a PR

1. **Push your branch** to your fork
2. **Open a PR** against `develop` branch (not `main`)
3. **Fill out the PR template**:
   - Description of changes
   - Related issues
   - Screenshots (for UI changes)
   - Testing notes
4. **Request reviews** from 2 team members
5. **Address feedback** promptly

### PR Title Format

```
<type>: <short description>
```

Examples:
- `feat: Add staking screen with APY calculator`
- `fix: Resolve transaction status polling issue`
- `docs: Add API integration guide`

### Review Process

- **2 approvals** required to merge
- **All CI checks** must pass
- **No merge conflicts** with target branch
- **Reviewer checklist**:
  - Code quality and style
  - Tests coverage and quality
  - Security considerations
  - Performance implications

### After Approval

1. **Squash and merge** (preferred) or **Rebase and merge**
2. **Delete branch** after merging
3. **Update related issues** (close, reference PR)

---

## 📂 Project Structure

### Key Directories

```
src/
├── components/ui/       # Design system & reusable UI
├── screens/             # Page components (routes)
├── services/            # Business logic & API calls
├── store/               # Global state management
├── hooks/               # Custom React hooks
├── types/               # TypeScript type definitions
├── constants/           # Config & constants
└── utils/               # Helper functions
```

### Adding New Files

#### New Screen
```typescript
// src/screens/NewScreen.tsx
import React from 'react'

interface NewScreenProps {
  onNavigate: (screen: string) => void
}

export default function NewScreen({ onNavigate }: NewScreenProps) {
  return <div>New Screen</div>
}

// Add lazy load in App.tsx:
const NewScreen = React.lazy(() => import('./screens/NewScreen'))
```

#### New Service
```typescript
// src/services/newService.ts
import axios from 'axios'

export async function fetchData(): Promise<Data> {
  const { data } = await axios.get('/api/endpoint')
  return data
}

// Add tests:
// src/services/__tests__/newService.test.ts
```

#### New Hook
```typescript
// src/hooks/useNewHook.ts
import { useEffect, useState } from 'react'

export function useNewHook() {
  const [data, setData] = useState(null)
  
  useEffect(() => {
    // Logic here
  }, [])
  
  return data
}

// Export from index:
// src/hooks/index.ts
export { useNewHook } from './useNewHook'
```

---

## 🐛 Reporting Bugs

### Before Reporting

- Check existing issues
- Verify it's reproducible
- Test on latest `develop` branch

### Bug Report Template

```markdown
**Describe the bug**
Clear description of what the bug is.

**To Reproduce**
1. Go to '...'
2. Click on '...'
3. See error

**Expected behavior**
What you expected to happen.

**Screenshots**
If applicable.

**Environment:**
- OS: [e.g., Windows 11]
- Browser: [e.g., Chrome 120]
- Wallet Version: [e.g., 1.0.0]

**Additional context**
Any other relevant information.
```

---

## 💡 Feature Requests

### Feature Request Template

```markdown
**Is your feature request related to a problem?**
Clear description of the problem.

**Describe the solution you'd like**
Clear description of what you want to happen.

**Describe alternatives you've considered**
Any alternative solutions or features.

**Additional context**
Mockups, examples, or other information.
```

---

## 🔐 Security Issues

**DO NOT** open public issues for security vulnerabilities.

Email: security@ctgone.com

Include:
- Description of vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

Expected response: 48 hours

---

## 📞 Getting Help

- 💬 **Discord**: [discord.gg/ctgone](https://discord.gg/ctgone)
- 📧 **Email**: dev@ctgone.com
- 📚 **Documentation**: [docs.ctgone.com/wallet](https://docs.ctgone.com/wallet)

---

## 🙏 Thank You!

Your contributions make CTG Wallet better for everyone. We appreciate your time and effort!

---

**Happy coding! 🚀**
