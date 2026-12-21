# Fase 2 — plan de ejecución (acciones del equipo)

**Estado:** paquete de preparación. Ninguna acción de esta fase la ejecuta la sesión de
Claude: cada pista necesita un responsable humano, un dispositivo o un acceso que la
sesión no tiene. Este documento fija qué hay que hacer, con qué criterio se cierra y
qué evidencia hay que guardar. Origen: `docs/READINESS_ASSESSMENT_2026-12-20.md` §5.

**Principio:** nada aquí habilita capacidades financieras. `VITE_CANONICAL_WALLET_BROADCAST_ENABLED`
sigue en `false` y los gates de canary siguen cerrados hasta la Fase 3, que exige
autorización explícita (#27).

## Responsables y fechas (por asignar)

| Pista | Responsable | Fecha objetivo | Issue | Cierra cuando |
| --- | --- | --- | --- | --- |
| 1. Protección de `master` | _por asignar_ (administrador del repositorio) | _por asignar_ | #85 | GitHub reporta `master` protegido y los checks se exigen |
| 2. Migración de identidad autenticada | _por asignar_ (CTG One + Wallet) | _por asignar_ | #16 | Evidencia con identidades controladas, sin condiciones de parada |
| 3. Funciones nativas móviles | _por asignar_ (móvil) | _por asignar_ | — | Pruebas en dispositivos reales y revisión de privacidad |
| 4. SLOs, simulacros y guardias | _por asignar_ (SRE) | _por asignar_ | — | SLOs acordados y simulacros ejecutados con registro |

## Pista 1 — Proteger `master` (#85)

La sesión no puede leer ni cambiar las reglas de rama (la API responde 403), así que lo
aplica un administrador.

**Atención al check de identidad.** El issue pide exigir
`Certify CTG One production identity boundary` "cuando aplique". Ese job solo se ejecuta
en PRs que tocan `scripts/verify-production-identity-boundary.mjs`,
`.github/workflows/deploy-production.yml` o su propio workflow. Un check requerido que no
se ejecuta nunca se reporta, y el PR queda bloqueado para siempre. Exíjalo solo si se
configura de forma que no bloquee los demás PRs; si no, déjelo fuera de los obligatorios.
Los dos que siempre corren (sin filtro de rutas) son seguros de exigir:

- `Lint, typecheck, tests and build`
- `Browser E2E`

Configuración equivalente a lo pedido en #85 (PR obligatorio sin número mínimo de
revisores, para no bloquear el flujo de un solo mantenedor; sin force-push ni borrado):

```bash
gh api -X PUT repos/VladPhil92/CTG-Wallet/branches/master/protection --input - <<'JSON'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["Lint, typecheck, tests and build", "Browser E2E"]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

Verificación (debe imprimir `true`):

```bash
gh api repos/VladPhil92/CTG-Wallet/branches/master --jq .protected
```

Nota: con `strict: true` cada PR debe estar actualizado con `master` antes de fusionarse.
Si no se quiere esa fricción, ponga `strict` en `false`. `enforce_admins: false` deja que
un administrador fusione sin pasar los checks; póngalo en `true` si se quiere cerrar esa
vía. Ambas decisiones son del propietario.

**Evidencia:** salida del comando de verificación y captura de *Settings → Branches*.

## Pista 2 — Evidencia de migración de identidad (#16)

El código y las pruebas unitarias del puente ya existen
(`src/services/__tests__/legacyIdentityContinuity.test.ts`,
`canonicalWalletIdentityLink.test.ts`, `canonicalLegacyWalletClaimApi.test.ts` y otros;
ceremonia en `docs/identity/privy-legacy-convergence-v2.md` y
`docs/CONTROLLED_IDENTITY_ACTIVATION_V1.md`). Lo que falta es **evidencia con
identidades reales controladas**, que no se puede simular con estado local.

Lo que debe hacer una persona con acceso a CTG One y a Privy:

1. Elegir cuentas de prueba controladas (usuario CTG One con wallet embebida de Privy
   preexistente).
2. Ejecutar la ceremonia documentada y confirmar que se conserva la **misma** dirección
   embebida, sin crear una wallet nueva.
3. Verificar las tres condiciones de parada de #16; si alguna ocurre, detener y pedir
   revisión del operador:
   - un usuario Privy heredado corresponde a más de un usuario CTG;
   - una dirección es reclamada por más de un usuario CTG;
   - el enlace devuelve una wallet distinta de la dirección heredada registrada.
4. Registrar la evidencia **sin datos personales**: huella corta del identificador
   (primeros 16 hex de SHA-256), resultado de cada paso, SHA del build y hora. No guardar
   direcciones completas, tokens ni correos en el repositorio.

No hay cambio de autenticación en producción hasta que el puente del lado web esté
revisado y desplegado (#16).

## Pista 3 — Funciones nativas móviles

Estado verificado en `package.json`: el único plugin de Capacitor instalado además del
núcleo es `@capacitor/splash-screen`. No hay almacenamiento seguro, biometría, notificaciones
push ni enlaces profundos. Además, `authenticateWithBiometric` genera el desafío en el
cliente y no verifica la respuesta, así que hoy solo sirve como desbloqueo local, no como
autenticación (ya documentado en la evaluación).

Qué decide el equipo móvil antes de escribir código:

- **Almacenamiento seguro** (Keychain/Keystore) para el material que hoy vive en
  almacenamiento web.
- **Biometría** ligada al almacén seguro, no a un desafío local sin verificar.
- **Push** y **enlaces profundos** con su configuración de iOS y Android.
- Elección de plugins: cada dependencia nueva pasa la política de cadena de suministro
  (`npm run test:supply-chain`) y requiere revisión.

Criterios de cierre: matriz de dispositivos reales probada (iOS y Android, versiones
mínima y reciente), pruebas de bloqueo automático y recuperación tras reinstalación,
y revisión de privacidad de las tiendas. Un resultado en emulador no cierra esta pista.

## Pista 4 — SLOs, simulacros y guardias

Los datos para medir ya existen: spans `ctg.wallet.<stage>` con la huella de correlación
(ver `docs/WALLET_PRODUCTION_OBSERVABILITY.md` y `docs/WALLET_CORRELATION_OPERATIONS.md`).
Los registros de `broadcast` y `submit` se conservan al 100 %.

**Propuesta de SLOs (borrador; los números los acuerda el equipo operador, no están
aprobados):**

| Indicador | Propuesta inicial |
| --- | --- |
| Disponibilidad de la pantalla pública | 99,9 % mensual |
| Lectura de saldo canónico | p95 por debajo de 2 s, errores 5xx por debajo de 0,5 % |
| Intent en estado `submitted` sin reconciliar | ninguno por más de 15 minutos |
| Frescura de la paridad con producción | verificación en verde en las últimas 2 horas |

**Simulacros mínimos, con registro de tiempos y decisiones:**

1. Caída de CTG One (5xx sostenido): la wallet debe fallar cerrada y mostrar estado degradado.
2. Intent atascado en `submitted`: seguirlo por la huella y reconciliar.
3. Reporte de saldo incorrecto: confirmar la fuente canónica y escalar.
4. Telemetría ausente (`VITE_SENTRY_DSN` sin configurar): detectar y corregir.
5. Reversión de un despliegue de Vercel al SHA anterior y verificación de paridad.

**Copias de seguridad y restauración:** el repositorio de la wallet no guarda estado
financiero autoritativo (la base de CTG One es dueña del ledger y Privy de las claves).
La evidencia de respaldo y restauración debe venir del lado de CTG One y de Privy.

**Guardias:** nombrar responsable de turno, canal de escalamiento y tiempos de respuesta
antes de cualquier tráfico real.

## Hallazgos de esta sesión que afectan a la Fase 2

- **#146 sigue abierto**, pero el bloqueo de Actions que describía se resolvió el
  21 de diciembre de 2026 (ver evaluación §2). Conviene cerrarlo o actualizarlo.
- **Gasto de Actions:** unos $369 de uso bruto en diciembre sin explicar. Identificar el
  origen en *Billing → Usage → Group by Repository* y poner alertas de presupuesto.
- **Telemetría en producción:** `vercel.json` no define `VITE_SENTRY_DSN`; confirmar que el
  proyecto de Vercel lo tenga.
- **Riesgo de `semver`:** la propuesta de aceptación con plazo está en `SECURITY.md` y
  espera decisión del propietario (#123).

## Qué no hace este documento

- No certifica ninguna pista como cumplida.
- No autoriza el canary de Polygon ni ningún `broadcast=true` (Fase 3, #27).
- No sustituye la revisión de seguridad independiente ni la legal.
