# Security Policy

## 🔐 Reporting Security Vulnerabilities

**We take security seriously.** If you discover a security vulnerability in CTG Wallet, please follow responsible disclosure practices.

### ⚠️ DO NOT

- **DO NOT** open public GitHub issues for security vulnerabilities
- **DO NOT** disclose vulnerabilities publicly before we've had a chance to address them
- **DO NOT** exploit vulnerabilities beyond what's necessary to demonstrate the issue

### ✅ DO

- **Email us privately** at: **security@ctgone.com**
- **Provide detailed information** about the vulnerability
- **Give us reasonable time** to respond and fix the issue (typically 90 days)
- **Follow coordinated disclosure** practices

---

## 📧 Security Contact

**Primary Contact**: security@ctgone.com  
**Expected Response Time**: 48 hours  
**PGP Key**: [Available on request]

---

## 📋 What to Include in Your Report

To help us address the issue quickly, please include:

1. **Description of the vulnerability**
   - Type of issue (e.g., XSS, SQL injection, authentication bypass)
   - Impact assessment (low, medium, high, critical)

2. **Steps to reproduce**
   - Detailed, step-by-step instructions
   - Code snippets or proof-of-concept (if applicable)
   - Screenshots or screen recordings

3. **Affected components**
   - Specific files, functions, or modules affected
   - Version numbers (commit hash or release version)

4. **Potential impact**
   - What data or functionality is at risk?
   - How many users could be affected?

5. **Suggested fix** (optional)
   - If you have ideas on how to remediate the issue

6. **Your information**
   - Name (or pseudonym)
   - Contact email
   - Whether you want public acknowledgment

---

## 🛡️ Supported Versions

We provide security updates for the following versions:

| Version | Supported          | Status |
| ------- | ------------------ | ------ |
| 1.x.x   | :white_check_mark: | Active development |
| 0.x.x   | :x:                | Beta - no security updates |

**Note**: Only the latest major version receives security updates.

---

## 🔒 Security Measures in Place

### Key Management
- ✅ Private keys managed via **Privy** (MPC embedded wallets)
- ✅ No private keys stored client-side
- ✅ PIN hashed with **SHA-256 + device-specific salt**
- ✅ Auto-lock after **5 minutes** of inactivity
- 🔜 Biometric authentication (Face ID, Touch ID)

### Data Protection
- ✅ **HTTPS only** in production
- ✅ Sensitive data encrypted at rest
- ✅ Environment variables for secrets (never committed)
- ✅ CSP (Content Security Policy) headers
- ✅ No sensitive data in logs

### Smart Contract Security
- ✅ ERC-20 standard (OpenZeppelin)
- 🔜 External audit (CertiK/OpenZeppelin)
- 🔜 Bug bounty program (Immunefi)
- ✅ Multi-sig for treasury (Gnosis Safe)

### API Security
- ✅ Rate limiting on all endpoints
- ✅ Input validation and sanitization
- ✅ CORS policies configured
- ✅ API keys rotated regularly

### Frontend Security
- ✅ No inline scripts (CSP compliance)
- ✅ XSS protection via React (escaping by default)
- ✅ Dependency scanning (npm audit)
- ✅ Regular security updates

---

## 🔍 Security Audit History

| Date | Auditor | Scope | Status | Report |
|------|---------|-------|--------|--------|
| Q2 2026 | CertiK | Smart Contract | 🔜 Planned | - |
| Q3 2026 | OWASP ZAP | Web App | 🔜 Planned | - |

---

## 📦 Dependency Advisory Register (production)

Source: `npm audit --omit=dev`, reviewed 2026-12-22. Re-run on every release.

| Advisory | Package / path | Severity | Reachability | Disposition |
|----------|----------------|----------|--------------|-------------|
| [GHSA-6746-99mh-37fc](https://github.com/advisories/GHSA-6746-99mh-37fc) (prototype pollution in `fetch` signal cleanup) | `axios@1.20.0`, a direct dependency | High | Direct runtime dependency of the price, swap and off-ramp services. | **Fixed 2026-12-22:** `axios` and its override raised to `^1.23.0` (1.23.0 installed). Published after the previous green CI on `master`; found by the `Production dependency audit` step. |
| [GHSA-mc5p-3gj7-h877](https://github.com/advisories/GHSA-mc5p-3gj7-h877) (`es-toolkit` `compat.template` code injection) | `es-toolkit@1.44.0` and `1.45.1` ← `@walletconnect/core` / `universal-provider` ← `@privy-io/react-auth@3.54.0` | High | Requires attacker-controlled options passed to `compat.template`. We never call it and the WalletConnect packages use other helpers. | **Fixed 2026-12-22:** `overrides` pin `es-toolkit` to `^1.54.0` (same major). The only automatic fix, downgrading Privy to 3.4.1, is rejected. Re-check when WalletConnect ships a patched range and drop the override. |
| [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) (ReDoS in range parsing) | `semver@7.7.2` ← `@reown/appkit@1.8.19` ← `@walletconnect/ethereum-provider@2.26.0` ← `@privy-io/react-auth@3.54.0` | Moderate (reported as 4 findings, one root cause) | Exploitation requires attacker-controlled semver range strings. The string `semver` is not present in the `vite build` output. | **Proposed: time-limited acceptance, pending owner decision (tracking: #123).** `npm audit fix --force` would downgrade Privy to 3.4.1 and is rejected. Re-evaluate when `@reown/appkit` ships a patched `semver`. |

An accepted risk is not final until the repository owner records the decision and
an expiry date here.

---

## 🎯 Bug Bounty Program

### Coming Soon

We're planning to launch a bug bounty program on **Immunefi** in Q2 2026.

### Preliminary Rewards

| Severity | Reward Range |
|----------|--------------|
| Critical | $5,000 - $20,000 |
| High     | $2,000 - $5,000  |
| Medium   | $500 - $2,000    |
| Low      | $100 - $500      |

### In Scope

- CTG Token smart contract
- Wallet frontend application
- Backend APIs (when available)
- Authentication/authorization flows
- Data leakage vulnerabilities

### Out of Scope

- Third-party services (Privy, Transak, Alchemy, etc.)
- DDoS attacks
- Social engineering
- Physical security
- Issues requiring MITM or physical access

---

## 🚨 Known Security Considerations

### Current Limitations (Pre-Production)

⚠️ **The wallet is currently in development. The following are known limitations:**

1. **Wallet Management**
   - Mock user authentication (Privy integration pending)
   - No real private key management yet

2. **Testing**
   - Limited security testing coverage
   - No penetration testing yet

3. **Compliance**
   - KYC/AML procedures not fully implemented
   - Regulatory compliance under review

**These will be addressed before production launch.**

---

## 🛠️ Security Best Practices for Developers

### Code Review
- [ ] All PRs require 2 approvals
- [ ] Security-focused review for sensitive changes
- [ ] No secrets committed to repository
- [ ] Dependencies regularly updated

### Testing
- [ ] Security tests for authentication flows
- [ ] Fuzz testing for user inputs
- [ ] Penetration testing before major releases

### Deployment
- [ ] Secrets managed via environment variables
- [ ] Production keys rotated regularly
- [ ] Monitoring and alerting configured
- [ ] Rollback plan for security incidents

---

## 📚 Security Resources

### For Developers
- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Web3 Security Best Practices](https://github.com/Consensys/smart-contract-best-practices)
- [React Security](https://reactjs.org/docs/dom-elements.html#dangerouslysetinnerhtml)

### For Users
- **Never share your recovery phrase** with anyone
- **Verify URLs** before entering sensitive information
- **Use strong PINs** (avoid 1234, 0000, etc.)
- **Enable auto-lock** to protect your wallet
- **Keep your device secure** with OS updates

---

## 🕒 Incident Response Plan

### In Case of Security Breach

1. **Detection** (Immediate)
   - Alert received via monitoring/report
   - Triage and assess severity

2. **Containment** (Within 1 hour)
   - Isolate affected systems
   - Prevent further damage
   - Preserve evidence

3. **Investigation** (Within 24 hours)
   - Determine root cause
   - Identify affected users
   - Assess data exposure

4. **Remediation** (Within 48 hours)
   - Deploy fix
   - Verify effectiveness
   - Run security scans

5. **Communication** (Within 72 hours)
   - Notify affected users
   - Public disclosure (if warranted)
   - Coordinate with partners

6. **Post-Incident Review** (Within 1 week)
   - Document lessons learned
   - Update security measures
   - Improve detection systems

---

## 🔗 Security-Related Links

- **Security Policy**: This document
- **Privacy Policy**: [ctgone.com/privacy](https://ctgone.com/privacy)
- **Terms of Service**: [ctgone.com/terms](https://ctgone.com/terms)
- **Bug Bounty** (coming soon): [immunefi.com/ctg-wallet](https://immunefi.com/ctg-wallet)

---

## ✅ Security Checklist (Pre-Production)

### Smart Contract
- [ ] Audit by CertiK or OpenZeppelin
- [ ] Bug bounty program launched
- [ ] Multi-sig for admin functions
- [ ] Emergency pause mechanism
- [ ] Upgrade path defined

### Infrastructure
- [ ] Privy integration completed
- [ ] All API keys in secure vault
- [ ] Rate limiting configured
- [ ] DDoS protection enabled
- [ ] Backup and disaster recovery tested

### Application
- [ ] Security headers configured (CSP, HSTS, etc.)
- [ ] XSS and CSRF protections verified
- [ ] Input validation comprehensive
- [ ] Error messages don't leak sensitive info
- [ ] Logging doesn't expose PII

### Compliance
- [ ] Privacy policy reviewed by legal
- [ ] Terms of service finalized
- [ ] GDPR compliance (if applicable)
- [ ] Local regulations reviewed (Colombia)
- [ ] User data handling documented

---

## 📞 Contact

For non-security issues:
- **General Support**: support@ctgone.com
- **Development**: dev@ctgone.com
- **Business**: contact@ctgone.com

For security issues:
- **Security Team**: security@ctgone.com

---

## 🙏 Acknowledgments

We'd like to thank the following security researchers who have helped improve CTG Wallet:

*No vulnerabilities have been reported yet.*

---

**Last Updated**: February 20, 2026  
**Version**: 1.0
