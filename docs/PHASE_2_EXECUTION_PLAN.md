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
| 1. Protección de `master` | Propietario del repositorio (rol de administrador) | _por asignar_ | #85 | GitHub reporta `master` protegido y los checks se exigen |
| 2. Migración de identidad autenticada | Propietario, con acceso de administrador a CTG One y a Privy | _por asignar_ | #16 | Evidencia con identidades controladas, sin condiciones de parada |
| 3. Funciones nativas móviles | Propietario, con un iPhone y un Android (el código lo puede escribir Claude; la prueba en teléfono no) | _por asignar_ | — | Pruebas en dispositivos reales y revisión de privacidad |
| 4. SLOs, simulacros y guardias | Propietario (quien responde cuando algo falla) | _por asignar_ | — | SLOs acordados y simulacros ejecutados con registro |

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
    "strict": false,
    "contexts": ["Lint, typecheck, tests and build", "Browser E2E"]
  },
  "enforce_admins": true,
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

Valores elegidos y por qué (ambos los puede cambiar el propietario):

- `enforce_admins: true`. La sesión de Claude actúa con la cuenta del propietario, que es
  administradora. Con `false`, la protección no frenaría una fusión con el CI en rojo hecha
  desde esa cuenta, ni por error ni por una sesión automatizada. Con `true` los checks se
  exigen también a los administradores. Si hay una emergencia, se desactiva un momento en
  *Settings → Branches*.
- `strict: false`. Con `true`, cada PR debe estar actualizado con `master` antes de
  fusionarse, lo que rehace el CI con cada fusión previa. Con un solo mantenedor es fricción
  sin beneficio proporcional. Es la única decisión que baja el nivel de seguridad: un PR
  verde contra una base vieja puede fallar al combinarse; el CI de `master` lo detecta
  después de la fusión, no antes.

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

## Lista manual del propietario (orden recomendado)

Todo esto exige acceso que la sesión de Claude no tiene. Está ordenado por riesgo
reducido por minuto invertido. Después de cada paso, Claude puede verificar desde fuera
lo que sea público (producción, el atestado de ejecución y el CI de `master`).

| # | Qué | Dónde | Tiempo | Qué verifica Claude después |
| --- | --- | --- | --- | --- |
| 1 | ✅ **Corregir el DSN de Sentry** (hecho el 24 de diciembre; ver hallazgo más abajo) | Vercel → proyecto `ctg-one-wallet` → *Settings → Environment Variables* → `VITE_SENTRY_DSN` (Production); luego *Deployments → ⋯ → Redeploy*. Si el mismo valor está en el secreto de GitHub `VITE_SENTRY_DSN`, corregirlo también | 10 min | Que el paquete publicado contenga un DSN con forma `https://<clave>@<host>/<id>` (sin imprimir la clave) |
| 2 | **Proteger `master`** (#85) | *Settings → Branches*, o el comando de la pista 1 con la CLI de `gh` autenticada como administrador | 10 min | `gh api repos/VladPhil92/CTG-Wallet/branches/master --jq .protected` debe dar `true` |
| 3 | **Cerrar o actualizar #146** | Issue #146: el bloqueo de Actions que describía se resolvió el 21 de diciembre | 2 min | — |
| 4 | **Presupuesto y uso de Actions** | *Billing → Usage → Group by Repository*; poner alertas de presupuesto | 15 min | — |
| 5 | **Decidir el riesgo de `semver`** (#123) | `SECURITY.md` ya trae una propuesta de aceptación con plazo | 10 min | Que el plazo y la decisión queden en `SECURITY.md` |
| 6 | **Aprobar metas de SLO y nombrar guardia** | Tabla de la pista 4 | 30 min | — |
| 7 | **Evidencia de identidad** (#16) | Pista 2, con cuentas controladas de CTG One y Privy | 1–2 h | Que la evidencia registrada no contenga datos personales |
| 8 | **Recargar créditos de Codex** | Cuenta de Codex. Hasta el 25 de diciembre no revisa PR | — | — |
| 9 | **Probar en teléfonos reales** | Un iPhone y un Android: bloqueo automático, "Cerrar sesión" y reinstalación | 1 h | — |

La Fase 3 (canary con dinero real, #27) no está en esta lista a propósito: exige una
autorización escrita aparte y Claude no la inicia.

## Hallazgos de esta sesión que afectan a la Fase 2

- **#146 sigue abierto**, pero el bloqueo de Actions que describía se resolvió el
  21 de diciembre de 2026 (ver evaluación §2). Conviene cerrarlo o actualizarlo.
- **Gasto de Actions:** unos $369 de uso bruto en diciembre sin explicar. Identificar el
  origen en *Billing → Usage → Group by Repository* y poner alertas de presupuesto.
- **Telemetría en producción: el DSN publicado estaba incompleto (verificado el
  23 de diciembre de 2026 sobre `ab67828`; corregido y reverificado el 24 de diciembre
  sobre `e4d2874`, ver evaluación §20).** `vercel.json` no define `VITE_SENTRY_DSN`, así
  que la web de producción lo toma de las variables del proyecto de Vercel. Descargué el
  paquete publicado y el valor que contiene tiene 29 caracteres: el esquema `https://` y una
  clave de 21 hexadecimales, **sin** `@<host>` ni `/<id de proyecto>`. Un DSN válido de Sentry
  tiene la forma `https://<clave>@<organización>.ingest.sentry.io/<id>`, así que ese valor
  parece truncado al copiarlo. Lo esperable es que el SDK lo rechace y no envíe nada, pero
  **no he enviado un evento de prueba**: no está comprobado que no llegue telemetría, solo
  que el valor no tiene la forma de un DSN. Si es así, los *spans* `ctg.wallet.<stage>` que
  alimentan los SLOs de la pista 4 no están llegando hoy. Es un valor público por diseño
  (va en el cliente), pero conviene copiar el DSN completo desde *Sentry → Project Settings
  → Client Keys (DSN)*.
- **Riesgo de `semver`:** la propuesta de aceptación con plazo está en `SECURITY.md` y
  espera decisión del propietario (#123).

## Qué no hace este documento

- No certifica ninguna pista como cumplida.
- No autoriza el canary de Polygon ni ningún `broadcast=true` (Fase 3, #27).
- No sustituye la revisión de seguridad independiente ni la legal.
