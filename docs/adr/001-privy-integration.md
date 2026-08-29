# ADR-001: Privy como proveedor de autenticación y wallets embebidos

**Fecha:** 2025-06  
**Estado:** Aceptado  
**Autor:** CTG One Corporation

---

## Contexto

CTG Wallet necesita un sistema de autenticación que permita a usuarios no-cripto crear wallets en Polygon sin instalar extensiones de navegador ni manejar claves privadas directamente.

### Requisitos clave

- Login social (Google, Apple) y email
- Creación automática de wallet al primer login
- Firmado de transacciones sin exponer claves privadas
- Soporte para Polygon (PoS) como red principal
- UX mobile-first en español

## Decisión

Usamos **Privy** (`@privy-io/react-auth`) como proveedor de autenticación y wallets embebidos.

### Alternativas evaluadas

1. **Web3Auth** — SDK complejo, documentación fragmentada, pricing menos predecible.
2. **Magic Link** — Solo email, sin login social nativo integrado.
3. **Wallet directo (MetaMask/WalletConnect)** — Requiere extensión o app externa, barrera alta para usuarios no-cripto.
4. **Privy** ✅ — Login social + email, wallet embebido automático, SDK bien documentado, soporte Polygon.

## Arquitectura de integración

```
App.tsx
  └── PrivyProvider (config: Polygon, dark theme)
        └── AuthGate
              ├── WelcomeScreen (no autenticado)
              ├── PinScreen (bloqueado)
              └── MainApp (autenticado + desbloqueado)
```

### Archivos principales

- `src/providers/PrivyProvider.tsx` — Configuración de Privy (appId, chains, UI)
- `src/services/authService.ts` — Hooks: `useAuth()`, `useWalletSigner()`, `useOnboardingStatus()`
- `src/screens/WelcomeScreen.tsx` — Pantalla de onboarding con login
- `src/store/walletStore.ts` — Estado global con acción `logout()` que limpia todo

### Flujo de autenticación

1. Usuario abre la app → ve `WelcomeScreen`
2. Toca "Comenzar" → Privy muestra modal de login
3. Login exitoso → Privy crea wallet embebido automáticamente
4. App detecta usuario → guarda en `walletStore` → muestra PIN setup
5. PIN configurado → acceso a MainApp

### Firma de transacciones

Privy expone un `EIP-1193 provider` desde el wallet embebido. Lo envolvemos con `ethers.BrowserProvider` para compatibilidad con el resto del código que usa ethers.js v6.

```typescript
const ethereumProvider = await wallet.getEthereumProvider();
const provider = new BrowserProvider(ethereumProvider);
const signer = await provider.getSigner();
```

## Consecuencias

### Positivas
- UX simple: usuario no necesita saber qué es una wallet
- Seguridad: claves privadas nunca expuestas al frontend
- Flexibilidad: soporte multi-método de login

### Negativas / Riesgos
- Dependencia de servicio externo (Privy)
- Costo por usuario activo (plan gratuito tiene límites)
- Si Privy cae, usuarios no pueden firmar transacciones

### Mitigación
- Monitorear status de Privy
- Plan de contingencia: migración a Web3Auth como backup
- Cache local de datos de usuario para modo offline parcial

## Configuración requerida

1. Crear app en [dashboard.privy.io](https://dashboard.privy.io)
2. Configurar `VITE_PRIVY_APP_ID` en `.env.local`
3. Habilitar métodos de login: Google, Apple, Email
4. Configurar Polygon como chain soportada

---

*CTG One Corporation — Cartagena, Colombia — 2025*
