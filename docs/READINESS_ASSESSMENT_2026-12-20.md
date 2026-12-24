# CTG One Wallet — Evaluación de estado y siguiente fase

**Fecha:** 2026-12-20 · **Commit evaluado:** `fe7c876` (master) · **Plan rector:** [`MASTER_DEVELOPMENT_PLAN.md`](./MASTER_DEVELOPMENT_PLAN.md)

## 1. Veredicto

La base de ingeniería es sólida y reproducible. La wallet **no está lista para
despliegue masivo** y este documento no lo declara: el Plan Maestro exige
evidencia en las etapas C–H que hoy no existe. Lo que sí está listo es el
terreno para ejecutar la siguiente fase sin abrir ninguna capacidad financiera.

| Etapa del Plan Maestro | Estado | Evidencia / bloqueo |
| --- | --- | --- |
| A. Línea base de ingeniería | **Cumplida** | CI verde en el SHA exacto; verificación local abajo |
| B. Ensayo de candidato | **Cumplida** (no-broadcast) | Rehearsal y freeze integrados (#181–#185) |
| C. Gobernanza y seguridad | **Bloqueada / sin verificar** | #85 y #123 abiertos; protección de `master` no verificable desde esta sesión (HTTP 403) |
| D. Convergencia de identidad | Parcial | #16 abierto; falta evidencia de migración autenticada |
| E. Canary Polygon controlado | **No iniciada** | Requiere C/D y autorización humana explícita (#27, #166, #167) |
| F. Preparación operativa | Parcial (diseño y contratos) | Sin evidencia de simulacros de incidente, backup/restore, on-call |
| G. Preparación de producto | Parcial | Ver §3 |
| H. Lanzamiento comercial | **No iniciada** | Requiere revisión de seguridad independiente, legal/compliance, pruebas de carga, SLOs |

## 2. Verificación realizada en esta sesión

| Comprobación | Resultado |
| --- | --- |
| `tsc --noEmit` | Sin errores |
| `eslint --max-warnings 0` | Sin avisos |
| Vitest | 25 archivos, 264 pasan, 3 omitidas |
| `npm run test:platform` (38 contratos de plataforma) | Todos PASS |
| Cobertura | 69.5 % sentencias, 68.6 % ramas, 71.6 % líneas |
| `vite build` | Compila |
| CI (`ci.yml`) en `fe7c876` | Success |
| Producción (`/wallet-runtime.json`) | Sirve `fe7c876`, `broadcast=false`, `realMoneyCapable=false` |
| Verificador de fronteras de identidad CTG One (producción) | PASS (proof, link, legacy-bootstrap, canary preflight fallan cerrado) |
| `npm audit --omit=dev` | 4 avisos moderados (§4) |

### Hallazgos de salud operativa

1. **GitHub Actions estuvo bloqueado por límite de gasto (resuelto).**
   Desde 2026-12-20 08:46 UTC hasta 2026-12-21 ~11:16 UTC, `Wallet Production
   Parity` y el CI del PR #186 fallaron en segundos, con 0 pasos y sin runner. La
   anotación decía: *"The job was not started because recent account payments have
   failed or your spending limit needs to be increased."* Desde ~12:16 UTC del 21
   de diciembre las ejecuciones programadas vuelven a pasar, tras ajustes de
   presupuesto del propietario (Actions $350 → $500). Observaciones: el método de
   pago era válido y no había facturas pendientes; el uso bruto de diciembre
   sumaba ≈ $369 con $0.00 facturado, y cruzó $350 poco antes del inicio del
   bloqueo. Es consistente con que el límite se evalúe contra uso bruto, pero la
   causa exacta no está confirmada. Este repositorio explica solo una fracción
   menor del consumo (≈ 1.400 minutos de reloj en diciembre); la fuente del resto
   está en otros productos o repositorios de la cuenta. Durante el bloqueo la
   monitorización de paridad y el CI estuvieron ciegos ≈ 26 h. Pendiente:
   identificar la fuente del consumo (*Usage → Group by Repository/Product*) y
   fijar alertas de presupuesto.
2. **`npm ci` no es reproducible con npm 10.** Con Node 22 / npm 10 falla con
   `Missing: @noble/hashes@2.5.1 from lock file`. Verificado: con npm 11.21.3
   `npm ci --dry-run` resuelve el lockfile sin errores, así que el problema es la
   versión de npm, no el lockfile. Corregido en la Fase 1 (`.nvmrc`,
   `engine-strict`, `CONTRIBUTING.md`).
3. **Protección de `master` (#85) no verificable.** El token de la sesión no puede
   leer las reglas de rama. Un administrador debe confirmarlas manualmente.

## 3. Brechas de producto y plataforma (Etapa G)

- **Capacidades de dinero abiertas hoy:** solo lectura de saldo, recarga COP por
  handoff a CTG One y recepción en Polygon con cuenta Privy verificada. Envío es
  canary controlado y está cerrado en cliente. Swap es solo cotización; retiro
  bancario y compra de crypto no están disponibles. Esto es correcto según el
  Plan, pero define el techo comercial actual.
- **Nativo (Capacitor 8):** el único plugin es `splash-screen`. No hay
  almacenamiento seguro Keychain/Keystore, biometría, push, deep links /
  App Links ni bloqueo por ciclo de vida de la app. Son requisitos de la hoja
  de ruta (P1/P2) y de cualquier revisión de tiendas seria. Requieren pruebas en
  dispositivo que no se pueden hacer desde un contenedor.
- **Pruebas:** los tests de `blockchainService` (envío, estado de tx), auto-lock y
  biometría son marcadores `TODO` sin implementar. La cobertura global ronda el
  70 %; los servicios financieros críticos deberían estar por encima.
- **Hallazgos del código al escribir las pruebas:** (a) **corregido el 21 de
  diciembre de 2026:** `fetchTokenBalance` / `fetchEvmBalance` devolvían `"0"` ante un
  fallo de RPC, indistinguible de un saldo real en cero, y el sondeo de 15 s
  sobrescribía el último saldo conocido con ese cero. Ahora el fallo se propaga,
  `fetchAllBalances` omite los activos fallidos y solo rechaza si fallan todos, y
  `useBalanceSync` conserva el último valor de un activo que no se pudo leer. Tests:
  `blockchainService.test.ts` y `src/hooks/__tests__/useBalanceSync.test.tsx` (la
  prueba falla si se restaura el comportamiento anterior). Sigue sin haber un
  indicador visible de "dato desactualizado" en la interfaz.
  (b) `authenticateWithBiometric` genera el *challenge* en el cliente y no verifica
  la aserción: es solo un factor de desbloqueo local, no autenticación.
- **Accesibilidad e i18n:** existen ES/EN, pero no hay evidencia de auditoría WCAG
  ni de regresión visual (roadmap P2).
- **Carga y abuso:** no hay pruebas de carga ni SLOs numéricos acordados (exigido
  por la Etapa H).

## 4. Inventario de avisos de seguridad (insumo de #123)

`npm audit --omit=dev`: 4 avisos moderados, una sola causa raíz.

| Paquete | Ruta | Aviso |
| --- | --- | --- |
| `semver` 7.7.2 | `@privy-io/react-auth@3.54.0` → `@walletconnect/ethereum-provider@2.26.0` → `@reown/appkit@1.8.19` → `semver` | GHSA-rfgr-cjwv-66j6, ReDoS en el análisis de rangos |

Alcance: se requiere que un atacante controle una *cadena de rango* pasada a
`semver`. No se encontró la cadena `semver` en el bundle de producción generado
por `vite build`, y la dependencia directa afectada es Privy. La remediación
sugerida por `npm audit fix --force` degrada Privy a 3.4.1, que **no** es
aceptable. Disposición recomendada: aceptación con plazo, sujeta a re-auditoría
en cada release, y seguimiento de una versión de `@reown/appkit` que fije
`semver` posterior a 7.8.5 (versión corregida). La aceptación de riesgo es decisión humana (Plan Maestro,
"Automation and governance").

## 5. Siguiente fase propuesta

Principio: no abrir capacidades financieras. Cada paquete se entrega con pruebas
y evidencia, y ninguno autoriza al siguiente.

### Fase 1 — ahora, sin dependencias humanas (ingeniería)

1. ~~Diagnosticar `Wallet Production Parity`~~ — **resuelto**: límite de gasto de
   Actions (§2). Pendiente: identificar la fuente del consumo y alertas.
2. ~~Fijar el toolchain~~ — **hecho** (`.nvmrc`, `engine-strict`, docs).
3. Pruebas de servicios críticos: **hechas** para `blockchainService` y
   `securityService` (auto-lock y biometría; +14 tests) y para
   `canonicalWalletApi` (crear, autorizar, registrar y conciliar un envío; +61 tests,
   cobertura de 22,8 % a 91 %). Pendiente: meta de cobertura ≥ 85 % en el resto de
   servicios financieros (§ siguiente tabla).
4. ~~Registrar la disposición de los avisos~~ — **propuesta registrada** en
   `SECURITY.md`; la aceptación sigue siendo decisión del propietario.
5. ~~Auditoría de accesibilidad automatizada (axe en Playwright) y regresión visual~~ —
   **hechas** para la pantalla pública (§7 y §9). Las pantallas autenticadas siguen sin cubrir.
6. Telemetría con correlation IDs y alertas de reconciliación (Etapa F), con
   datos sintéticos hasta que exista tráfico real.

### Fase 2 — requiere acciones del equipo (no las puede ejecutar esta sesión)

Paquete de ejecución con criterios de cierre y evidencia: `docs/PHASE_2_EXECUTION_PLAN.md`.

1. Administrador: confirmar protección de `master` y checks requeridos (#85).
2. CTG One + Wallet: evidencia de migración de identidad autenticada (#16).
3. Móvil: implementar almacenamiento seguro, biometría, push y deep links, con
   pruebas en dispositivos reales y revisión de privacidad de tiendas.
4. SRE: acordar SLOs, simulacros de incidente, backup/restore y on-call.

### Fase 3 — decisiones humanas y externas

Expediente de decisión (no autoriza nada): `docs/PHASE_3_AUTHORIZATION_DOSSIER.md`.

1. Autorización explícita de un canary Polygon acotado con SHA exacto (#27).
2. Revisión de seguridad independiente y revisión legal/compliance por jurisdicción.
3. Pruebas de carga y abuso contra SLOs acordados.
4. Despliegue escalonado por cohortes con rollback ensayado.

## 6. Lo que este documento no afirma

- No certifica que el envío de dinero real funcione: no existe una transacción
  histórica verificada vinculada (#166).
- No sustituye la revisión de seguridad independiente ni la revisión legal.
- No verifica el estado del backend CTG One más allá de las fronteras públicas
  que fallan cerrado.

## 7. Auditoría de accesibilidad automatizada (Fase 1)

`npm run test:a11y` (`e2e/accessibility.spec.ts`, axe-core 4.14.1 vía
`@axe-core/playwright`, licencia MPL-2.0, solo desarrollo) audita la pantalla de
bienvenida pública en escritorio y móvil contra WCAG 2.1 A/AA, y se ejecuta en el
job *Browser E2E*.

- **Alcance:** solo la superficie sin autenticación. Las pantallas autenticadas
  requieren un fixture controlado de CTG One + Privy y no se han auditado.
- **Limitación de axe:** no puede decidir el contraste sobre degradados CSS y lo
  reporta como *incompleto*, no como fallo. El test mide esos nodos desde los
  píxeles renderizados y exige la razón AA. Se verificó que falla sin el arreglo.
- **Hallazgo corregido:** el texto "Usa la misma cuenta de ctgone.com" tenía
  contraste 3,12:1 (mínimo 4,5:1) y su enlace se distinguía solo por color. Ahora
  usa el token `w40` (≈ 7:1) y el enlace va subrayado.
- **Hallazgo abierto:** el token `T.w25` (`rgba(255,255,255,0.35)`, ≈ 3:1) se usa en
  59 lugares. Las pantallas autenticadas deben auditarse antes de cambiarlo.
  Además hay texto de 9 px en la pantalla de bienvenida, legal pero pequeño.
- **No cubierto:** lectores de pantalla, zoom/reflow, movimiento reducido y
  dispositivos reales. Una ejecución verde no es una declaración de conformidad.

## 8. Telemetría y correlation IDs (Fase 1)

**Estado real:** la telemetría de ciclo de vida ya existía y es más completa de lo
que el plan sugería: huella de correlación compartida con CTG One (SHA-256, 16
hex) en `authorize`, `execution_revalidation`, `client_provenance`, `broadcast`,
`submit`, `reconcile` y `evidence`; etiquetas de release/entorno/superficie
(`web`, `pwa`, `android`, `ios`); sin replay; scrubbing de usuario, request y
extras. Este paquete no reescribe nada de eso.

**Qué se añadió**

- **Pruebas de comportamiento (31):** hasta ahora solo había un script estático
  que comprueba el texto del código. Las nuevas pruebas ejecutan la capa real con
  Sentry simulado y comprueban que la huella coincide con la de CTG One (valor
  fijado), que el wrapper de `fetch` es transparente (mismos argumentos, respuesta
  sin leer), que el UUID del intent, tokens, direcciones, importes, hashes y
  mensajes de error crudos **nunca** llegan a Sentry, y que 4xx/5xx/red se
  clasifican con códigos seguros. Se verificó por mutación que fallan si se filtra
  el UUID, se cambia la longitud de la huella o se captura un 4xx.
- **Muestreo de trazas:** Sentry conservaba solo el 20 % de los spans, incluidos
  los de envío; en un canary con pocas transacciones se perdían 4 de cada 5
  registros de `broadcast`/`submit`. `walletTracesSampler` conserva el 100 % de los
  spans de ciclo de vida de envío y deja el resto al 20 %.

**Brechas abiertas (no cerrables solo con código)**

1. **`intent_create` sigue sin correlación** (por diseño: no se leen cuerpos de
   respuesta). Cerrarla requeriría un identificador de flujo aleatorio por intento
   en el cliente, que une `intent_create` con la huella al llegar a `authorize`.
   No contiene datos personales, pero toca el flujo de envío: decisión pendiente.
2. **Un `X-Request-ID` hacia CTG One no se ha añadido:** un encabezado nuevo puede
   ser rechazado por CORS y no se puede verificar el servidor desde aquí.
3. **¿Emite telemetría la web de producción?** `vercel.json` no define
   `VITE_SENTRY_DSN`; los flujos móviles, de staging y de canary sí la toman de
   secretos. **Verificado el 23 de diciembre de 2026:** el paquete de producción trae un
   DSN incompleto (esquema y clave, sin host ni id de proyecto); ver
   `docs/PHASE_2_EXECUTION_PLAN.md`, "Hallazgos".
4. **Paneles y alertas** (p50/p95 por etapa, tasa de 5xx, `submitted` atascado):
   se configuran en Sentry y en CTG One, y requieren SLOs y responsables de guardia
   acordados (Etapa F). Los datos ya existen para construirlos.

## 9. Regresión visual (Fase 1)

`npm run test:visual` compara la pantalla de bienvenida (escritorio 1280×800 y móvil
390×844) con capturas de referencia versionadas en
`e2e/visual-regression.spec.ts-snapshots/`. Se ejecuta con el resto de `test:e2e` en CI.

- **Alcance:** la pantalla pública y, desde el rediseño del 22 de diciembre (sección 15), las
  cinco pantallas principales renderizadas con datos sintéticos (sección 14). Esas referencias
  prueban maquetación y estilo, nunca saldos ni identidad; los flujos autenticados reales no se
  simulan con estado financiero local.
- **Sensibilidad verificada:** umbral por píxel 0,1 y tolerancia de 50 píxeles. Con una
  tolerancia relativa de 0,2 % el cambio de color del subtítulo pasaba sin ser
  detectado; con este umbral falla (≈ 158 píxeles distintos). Tres ejecuciones
  consecutivas sin cambios pasan.
- **Origen de las referencias:** son el render del runner de GitHub Actions, no de una
  máquina local. Las primeras, tomadas en el entorno de desarrollo, fallaron en CI con
  ≈ 3.800 píxeles distintos: la composición era idéntica y solo cambiaba el suavizado
  de los glifos. Cada entorno dibuja el texto distinto, así que `npm run test:visual`
  fuera de CI puede fallar sin que haya una regresión.
- **Actualizar una referencia:** tras un cambio visual deliberado, el job `Browser E2E`
  falla y su artefacto `playwright-report-<sha>` contiene la imagen `actual`. Revísela
  y cópiela a `e2e/visual-regression.spec.ts-snapshots/` en el mismo PR. Un cambio
  visual no explicado es una regresión, no ruido. `npm run test:visual:update` solo
  sirve para generar referencias locales de prueba.
- **Límite:** si GitHub actualiza la imagen del runner (fuentes o rasterizado), habrá que
  regenerarlas. No sustituye la revisión en dispositivos reales (Etapa G).

## 10. Cobertura del contrato de envío canónico (Fase 1)

`src/services/__tests__/canonicalWalletApi.test.ts` cubre la capa del navegador que
habla con la API de intents de CTG One. Comprueba que el cliente rechaza antes de
llamar a la red una entrada inválida (clave de idempotencia, cadena, activo, monto con
ceros a la izquierda, decimal o desbordado, destino mal formado) y que desconfía de la
respuesta del servidor: otro monto, destino, activo o wallet autorizada, un hash ya
presente antes de transmitir, un estado equivocado o un resumen de simulación mal formado.
También fija la regla de mismo hash: el registro y la conciliación fallan si el servidor
nombra un hash distinto del entregado, y un reintento reenvía exactamente el mismo.
Verificado rompiendo el código a propósito: quitar la comparación del hash al registrar,
la del monto al crear, la de la wallet al autorizar o la del hash al conciliar hace
fallar una prueba en cada caso.

Cobertura medida tras este cambio: global 66,2 % de sentencias (antes 60,8 %).
Siguen por debajo de la meta de 85 % entre los servicios con relación al dinero:
`walletSendPreflight` (≈ 39 %), `walletCanaryLifecycle` (≈ 67 %) y los servicios de
ramas de intercambio, precios y off-ramp, que son rutas legadas.

## 11. Cobertura de la simulación previa al envío (Fase 1)

`src/services/__tests__/walletSendPreflight.test.ts` ahora cubre `simulateCanonicalWalletSend`,
la lectura de solo consulta que decide si una wallet puede pagar un envío antes de firmarlo.
Antes solo estaba probada la construcción del plan, no la simulación.

Comprueba que la simulación: usa la transferencia exacta de USDC contra el contrato canónico
sin pedir nunca un firmante; reserva valor más comisión para POL nativo y solo la comisión para
tokens, con el límite exacto (un wei menos ya se rechaza); rechaza un proveedor que no está en
Polygon sin simular nada; rechaza una llamada de token que devuelve falso o datos
indecodificables; convierte cualquier fallo de RPC (llamada, estimación de gas, saldo, número de
bloque) en un código genérico; rechaza gas cero, bloque cero o no entero y una cotización de
comisión ausente o cero, con respaldo al precio de gas heredado; y produce el mismo resumen
para las mismas respuestas y otro distinto cuando cambia la evidencia.

Verificado rompiendo el código a propósito en siete puntos (reserva sin valor, comparación de
saldo, verificación de cadena, resultado `true` del token, cotización cero, respaldo de precio
de gas y gas cero): cada cambio hizo fallar al menos una prueba.

Cobertura medida: `walletSendPreflight.ts` pasa de ≈ 39 % a 91 % de sentencias; global 67,7 %.
Entre los servicios con relación al dinero queda por debajo de la meta del 85 %
`walletCanaryLifecycle` (≈ 67 %), además de las rutas legadas de intercambio, precios y off-ramp.

## 12. Cobertura del monitor de ciclo de vida del canario (Fase 1)

`src/services/__tests__/walletCanaryLifecycle.test.ts` pasa de 5 a 18 pruebas. El monitor solo
observa una transacción ya registrada; las pruebas fijan las propiedades que impiden que se
convierta en un segundo movimiento de dinero.

Comprueban que: solo `reconciled` y `failed` son terminales y `confirmed_external` sigue
observándose hasta conciliar; el presupuesto por defecto es acotado (siete observaciones, unos
80 segundos en total, con la primera inmediata y esperas que nunca se acortan); un presupuesto
vacío no llama nunca al transporte; un retraso negativo, `NaN` o infinito se rechaza antes de
esperar o consultar; un error de transporte o de la función de actualización detiene el monitor
sin reintento ciego y conserva la última observación válida; cada intento se numera para la
función de actualización y la señal de cancelación llega al transporte; una cancelación durante
la espera no emite otra consulta; y la espera por defecto respeta el retraso configurado y se
despierta al instante al cancelar, sin dejar temporizadores.

Verificado rompiendo el código a propósito en siete puntos (tratar `confirmed_external` o
`failed` como terminal distinto, reintentar tras un error, ignorar la cancelación tras la espera
o durante la espera por defecto, aceptar retraso negativo y no contar el intento antes de
actualizar): cada cambio hizo fallar al menos una prueba.

Cobertura medida: `walletCanaryLifecycle.ts` pasa de ≈ 67 % a 100 % de sentencias; global 68,2 %.
Con esto los cinco servicios financieros priorizados (`blockchainService`, `securityService`,
`canonicalWalletApi`, `walletSendPreflight` y `walletCanaryLifecycle`) quedan por encima de la meta
del 85 %. Siguen por debajo las rutas legadas de intercambio, precios y off-ramp, que no están
detrás del canario.

## 13. Cobertura de las rutas legadas: precios, intercambio, off-ramp y Bitcoin (Fase 1)

Cuatro servicios que no están detrás del canario ahora tienen pruebas propias:
`priceService`, `swapService`, `offRampService` y `bitcoinService` (80 pruebas nuevas). Medido
con la cobertura de Vitest: 97 %, 100 %, 100 % y 100 % de sentencias; global 73,2 % (antes 68,2 %).

- **Precios (`priceService`):** son estimaciones de presentación, nunca autoridad contable. Las
  pruebas fijan que solo se piden los activos con id de CoinGecko, que un precio negativo, `NaN`,
  infinito o no numérico se convierte en cero, que la caché vence al minuto exacto y que un
  fallo de transporte se propaga en vez de inventar precios.
- **Intercambio (`swapService`):** solo cotiza, y solo con sesión canónica. Se rechaza antes de
  la red una llamada sin token, un par del mismo activo, un monto no positivo y un deslizamiento
  fuera de 0 a 5. Se rechaza la respuesta con versión de contrato desconocida, una cotización
  mal formada, vencida (incluida la que vence en este instante) o que no coincide con lo pedido
  (activo, destino o monto). `executeSwap` sigue deshabilitado.
- **Off-ramp (`offRampService`):** sigue cerrado por defecto. No fabrica cotizaciones de retiro,
  URLs de proveedor ni cuentas bancarias, y una tasa fiat cero, negativa o ausente se trata como
  no disponible.
- **Bitcoin (`bitcoinService`):** validación de direcciones, suma de satoshis confirmados y en
  mempool con ocho decimales, y monto neto de una transacción.

Verificado rompiendo el código a propósito en diez puntos: nueve fueron detectados. El décimo
(`>= 0` en lugar de `> 0` al leer una tasa) es una mutación equivalente, porque con tasa cero
ambas ramas devuelven cero, así que no es un hueco de pruebas.

**Hallazgo corregido el 22 de diciembre de 2026:** `fetchBtcBalance` devolvía `"0"` ante
cualquier error del explorador, y `useBtcSync` guardaba ese valor como saldo real. Era el mismo
modo de fallo que se corrigió para los saldos de Polygon en la sección 5: una caída del explorador
se veía como un saldo en cero. Ahora toda falla rechaza: dirección inválida, error HTTP, fallo de
red, cuerpo que no es JSON, respuesta sin los totales esperados o con un total negativo. Un fallo
conserva el último saldo conocido, y un cero genuino se sigue guardando como cero. Las pruebas
cubren el servicio y el hook (`useBtcSync`); romper el arreglo en el servicio o hacer que el hook
trague el error hace fallar una prueba. Hoy nada en la interfaz llama a `setBtcAddress`, así que
el saldo solo se sincroniza si hay una dirección guardada, y `fetchBtcTransactions` sigue
devolviendo una lista vacía ante un fallo porque ningún código lo consume todavía; si se conecta a
la interfaz habrá que darle el mismo tratamiento.

## 14. Arnés de vista previa para pantallas autenticadas (22 de diciembre de 2026)

**Problema.** El CI solo podía renderizar la pantalla de bienvenida. Inicio, Portafolio, Swap,
A banco y Perfil exigen sesión, PIN y datos de CTG One, así que ninguna prueba automática las veía
y un rediseño no podía verificarse de forma objetiva.

**Qué se agregó.** Con `?preview=<pantalla>` (`home`, `portfolio`, `swap`, `offramp`, `profile`)
las pantallas **reales** se renderizan con datos **sintéticos** (`src/preview`). Los datos viven
solo en la memoria de React Query: no se escribe nada en `localStorage` ni en Zustand, y ningún
dato sale a la red por esta vía. Solo se activa con `VITE_E2E_PREVIEW_SHELL=true`, que fija
`playwright.config.ts`.

**Qué prueba y qué no.** Prueba que cada pantalla se monta sin errores y cumple WCAG 2.1 A/AA en
impactos críticos y graves (`e2e/preview-screens.spec.ts`). **No** prueba saldos, identidad ni
movimiento de dinero: los números están inventados y la identidad canónica sigue cubierta por sus
pruebas propias. Un resultado verde aquí no es evidencia financiera.

**Que no llegue a producción.** Compilar sin la variable elimina la rama completa: verifiqué que
ningún módulo de `src/preview` ni ningún dato sintético aparece en los `.js` de producción.
`scripts/test-platform-contract.mjs` ahora falla si una configuración de despliegue o de lanzamiento
define la variable, si la rama pierde su condición, o si una pantalla importa los datos sintéticos;
verifiqué ambas guardias rompiéndolas a propósito.

**Hallazgo corregido.** El primer uso del arnés encontró un defecto crítico real: el botón de
volver de `ScreenHeader` no tenía nombre accesible, así que un lector de pantalla lo anunciaba como
"botón" sin más. Afectaba a Portafolio, Swap, A banco y a todas las pantallas secundarias. Ahora
tiene `aria-label="Volver"`; sin el arreglo, tres de las cinco pantallas fallaban.

**Límite.** Las referencias de regresión visual de estas pantallas todavía no existen. Deben tomarse
del render del CI, como las de bienvenida, después del rediseño y no antes.


## 15. Rediseño de las pantallas principales (22 de diciembre de 2026)

**Qué cambió.** Inicio, Portafolio, Swap, A banco y Perfil, más el encabezado y la barra de
navegación, siguen los ocho mockups entregados: fondo azul marino `#031B2E` (degradado hasta
`#06263B`), acento menta `#62F1DA` y el logo siempre como la moneda de oro sólido de
`public/logo-ctg.png`, sin recolorear, sin disco oscuro detrás ni versión en línea. Esa regla vive
en un solo lugar (`BrandMark` y la rama `CTG` de `AssetIcon`). El dorado queda reservado para la
marca y para las pantallas secundarias, que heredan el fondo nuevo pero mantienen sus acentos
hasta que existan mockups para ellas.

**Datos reales, no los del mockup.** Nombre, saldo, activos y dirección salen del resumen canónico
y del perfil, nunca de los valores de ejemplo. El saludo usa solo el primer nombre.

**Qué no se implementó, a propósito.**
- *Escanear* (Inicio): no existe un servicio de escaneo. Se conserva *Recargar*, que sí existe.
- *Datos personales* y *Ayuda* (Perfil): no hay pantalla destino. Quedan fuera.
- *Cerrar sesión* (Perfil): no existe hoy en la interfaz y añadirlo es un cambio de comportamiento
  de autenticación, no de diseño. Se conserva *Bloquear wallet*.
- El filtro de *Activos digitales* (Portafolio): no tiene función definida.

**Ningún comportamiento financiero cambió.** Swap sigue en solo consulta. Su único botón está
permanentemente deshabilitado y sin manejador; la guardia de `test-wallet-signing-boundary.mjs`
se reescribió para comprobar el elemento completo (disabled fijo, sin `onClick`, un único botón
primario) y detecta las dos formas de romperlo que probé: añadir un `onClick` y hacer el
`disabled` condicional. La guardia de superficie financiera (`HomeScreen` no puede usar el
almacén local) sigue intacta: el saludo vive en su propio componente de identidad.

**Accesibilidad.** Pasan las pruebas WCAG 2.1 A/AA de las cinco pantallas. El rediseño introdujo y
se corrigió un fallo de "etiqueta dentro del nombre" (el avatar mostraba "JP" pero se anunciaba
"Mi perfil"). Axe no decide el contraste sobre degradados, así que lo medí aparte sobre 253 nodos en
móvil y escritorio. Resultado: las líneas decorativas de la onda bajaban el contraste de
"COP" y "Cuenta CTG One" (4,23 : 1 en escritorio); ahora la onda se desvanece detrás del texto y
el texto es más claro. Esta medición fue manual; no está automatizada en el CI.

**Límites.** Las referencias visuales las genera el runner de CI, no se pueden producir
localmente de forma fiable (sección 9). Todo esto se verificó con datos sintéticos y en un
navegador de escritorio; falta revisión en dispositivos reales (Etapa G).


## 16. Accesibilidad de las pantallas secundarias (22 de diciembre de 2026)

El arnés de la sección 14 cubría solo las cinco pantallas principales. Ahora cubre también ocho
pantallas secundarias, con datos sintéticos: Recibir, Actividad, Notificaciones, Seguridad, Alertas de
precio, Ecosistema CTG One, Saldos y equivalencias, y Comprar/Recargar. Cada una pasa la prueba
WCAG 2.1 A/AA de axe (impacto crítico o serio).

**Defecto encontrado y corregido.** Los dos códigos QR de *Recibir* (Polygon y Bitcoin) eran SVG sin
texto alternativo (`svg-img-alt`, serio): un lector de pantalla no podía saber qué eran. Ahora llevan
un título accesible. Solo el de Polygon está verificado por la prueba; el de Bitcoin recibió el mismo
cambio, pero su pantalla solo lo muestra con una sesión real y no se pudo comprobar en el arnés.

**Límites.**
- *Enviar* queda fuera: depende de un proveedor de Privy que el arnés no tiene y es la superficie
  financiera cuya ejecución sigue bloqueada.
- *Seguridad* se renderiza sin una cuenta real de CTG One: la prueba cubre su estado inicial, no los
  flujos de contraseña ni de 2FA.
- Estas pantallas **no siguen el rediseño**. Heredan el fondo y la barra de navegación nuevos, pero
  conservan los botones dorados y los avisos ámbar anteriores, porque no hay mockups para ellas.
- No hay referencias de regresión visual para estas pantallas.


## 17. Cobertura de los lectores del resumen canónico: financiamiento y saldo en pesos (23 de diciembre de 2026)

Dos lectores pequeños del resumen canónico tenían poca cobertura. Los dos validan lo que CTG One envía
y **devuelven `null` ante cualquier dato dudoso**, de modo que la pantalla no muestra nada en lugar de un
valor que no cuadre. Ahora están probados.

| Servicio | Qué valida | Cobertura de líneas |
| --- | --- | --- |
| `financialIntegration.ts` (financiamiento PISÁO y tarjetas) | Que el dato sea del mismo dueño, que el capital pendiente sea exactamente lo invertido menos lo devuelto, que los montos sean enteros seguros y no negativos, y que **ninguna** de las cinco operaciones (emisión y pagos de tarjetas, transferencias en pesos, mutuo financiado desde la wallet, pagos del mutuo a la wallet) llegue habilitada | 24 % → 100 % |
| `copAccountRead.ts` (cuenta en pesos) | Que coincidan dueño, instante y saldo con lo que el resumen ya validó, el límite de 5 movimientos, el orden del más reciente al más antiguo, sin ids repetidos ni montos en cero | 42 % → 100 % |

69 pruebas nuevas. Verifiqué con 8 mutaciones deliberadas que detectan errores reales: quitar el
cuadre del capital, la comprobación del dueño, la de operaciones deshabilitadas, aceptar montos
negativos o en cero, no comprobar el saldo esperado, quitar el límite de movimientos y aceptar ids
repetidos. Las ocho hacen fallar al menos una prueba.

**Límites.** Prueban los lectores con datos de ejemplo, no contra el servidor de CTG One. No dicen si los
montos del financiamiento son correctos, solo que el dato recibido es coherente consigo mismo y
pertenece a quien lo pide. Siguen por debajo de la meta del 85 % `ctgEcosystemService.ts` (≈ 11 %, 667
líneas, lecturas del ecosistema y *staking*) y algunos clientes de identidad.

### Textos del mutuo PISÁO en *Saldos y equivalencias*

Los textos describían el mutuo como un "financiamiento", que se lee como si PISÁO financiara a la persona.
En el mutuo la persona presta capital y PISÁO le paga intereses; a la persona no se le cobra nada. Se
ajustaron cinco textos de `FiatAccountsScreen.tsx`: "Mutuo y tarjetas", "Mutuo con interés · PISÁO",
"Capital que PISÁO debe devolverte", "Intereses pagados por PISÁO" y "Mutuo no disponible.".
No se muestra ninguna tasa ni promesa de rendimiento, y la pantalla sigue siendo de solo lectura.
**Pendiente de revisión legal y de compliance:** la redacción final de un producto financiero.


## 18. Cobertura del lector del ecosistema CTG One: token, recompensas, *staking*, reservas y contabilidad (23 de diciembre de 2026)

`ctgEcosystemService.ts` (667 líneas) lee los contratos de CTG One en Polygon y no envía ninguna
transacción. Era el servicio más grande por debajo de la meta del 85 % (≈ 11 %). Ahora está en 100 %
de líneas, ramas y funciones, con 63 pruebas.

Lo que prueban, porque es donde un error se ve como un número equivocado en pantalla:

- **Decimales:** saldos, suministro, recompensas y comisiones con 18 decimales; el valor en dólares y el
  volumen global de contabilidad con 8.
- **Puntos base:** comisión de transferencia, descuento de *staking*, APY base y total, y comisión de
  reservas se convierten a porcentaje; el APY total suma el bono.
- **Etiquetas:** niveles de membresía y de beneficio, tipo de pool, estado y tipo de reserva, con
  `UNKNOWN` fuera de rango. Los contratos entregan `bigint`, no `number`, y las pruebas usan `bigint`.
- **"No hay" se lee como `null` o lista vacía:** un vesting sin calendario, ningún pool activo.
- **Un contrato caído no apaga el resto:** el resumen del ecosistema devuelve `null` solo en la sección
  que falló, y `null` en todas si ninguna responde, sin lanzar error.
- **V3 sin `version()`:** cae a `3.0.0`.

Dieciséis mutaciones deliberadas hacen fallar al menos una prueba cada una (comisión sin convertir, 18 en vez
de 8 decimales, APY sin bono, pools inactivos listados, un contrato caído que tumba todo, etiquetas corridas,
un contrato apuntando a la dirección de otro, la caché perdida, entre otras).

**Revisión propia.** Sin revisión de Codex disponible, revisé el diff antes de fusionar y encontré un defecto en
mis propias pruebas: la de "construye cada contrato una sola vez" dependía de ser la primera en tocar el
contrato del token, porque el servicio guarda los contratos en una caché de módulo. Con orden aleatorio
fallaba en 3 de 6 ejecuciones. Ahora carga el módulo desde cero y pasa con 10 semillas distintas.

**Límites.** Las pruebas usan contratos simulados, no la red de Polygon. **No comprueban que las firmas
de funciones (los ABI) coincidan con los contratos desplegados**: si un ABI estuviera mal escrito, estas
pruebas no lo verían, y eso solo se descubre leyendo la cadena. Este servicio no pasa por el canario ni
por la autoridad canónica de CTG One; es una lectura pública de la cadena y no decide ningún saldo.
Con esto los servicios con lógica propia quedan por encima del 85 %; siguen más bajos `walletStore.ts`
(≈ 27 %) y algunos clientes de identidad.


## 19. Cobertura del almacén de estado de la wallet y dos defectos hallados (23 de diciembre de 2026)

`walletStore.ts` guarda estado de presentación y nunca es autoridad financiera ni de identidad. Estaba en
≈ 27 %. Ahora está en 100 % de líneas y de ramas, con 59 pruebas, y el total del proyecto pasa de 83,2 % a
**85,4 % de líneas**, por encima de la meta del 85 % que fijó el plan.

Lo que prueban, ordenado por riesgo:

- **Qué llega a `localStorage`:** exactamente tres preferencias (moneda, alertas de precio, cadena) y nada
  más, aunque el almacén tenga usuario, saldos, transacciones o dirección. Se comprueba también que ningún
  dato de ejemplo aparezca en el texto guardado.
- **Qué se lee de vuelta:** el almacenamiento se trata como no confiable. Moneda o cadena inválidas caen a
  `COP` y `polygon`; campos financieros o de identidad inyectados se ignoran; un registro de versión
  anterior se migra conservando solo las preferencias; un almacenamiento corrupto no rompe el arranque.
- **Cierre de sesión:** borra todo lo de la sesión (usuario, saldos, precios, transacciones, cuentas,
  notificaciones, dirección de Bitcoin), bloquea la wallet y conserva las preferencias del dispositivo.
- **Cálculos:** valor por activo (saldo por precio, cero si no hay precio), total en la moneda de
  visualización (cero ante una tasa en cero, negativa, `NaN` o infinita), topes de 200 transacciones y 50
  notificaciones, y las alertas de precio (umbral inclusivo, una sola vez, no las inactivas).

Dieciocho mutaciones deliberadas sobre el código real: diecisiete hacen fallar al menos una prueba (persistir
saldos o usuario, no filtrar moneda o cadena, no sanear al leer, logout que deja transacciones o dirección o
desbloquea, topes, tasa sin proteger, umbral estricto, alertas que se repiten, entre otras). La que sobrevive,
una `migrate` que devuelve el registro crudo, es **equivalente**: `merge` ya sanea el resultado, así que
ninguna prueba puede distinguirla. Las dos primeras versiones de mis pruebas dejaban sobrevivir otras dos
mutaciones (valor viejo de un activo sin precio y multiplicar el total en dólares por su tasa); eran huecos
míos y los cerré.

### Dos defectos reales, confirmados con una prueba (corrección propuesta en un PR de código aparte)

1. **Notificaciones con id repetido.** Dos alertas que saltan en la misma pasada reciben el mismo id
   (`notif_<milisegundo>`), lo que choca como clave de lista en React.
2. **Una alerta corrupta en `localStorage` bloquea la actualización de precios.** El saneamiento solo
   comprueba que `priceAlerts` sea una lista, no sus elementos. Con un `null` dentro, `checkPriceAlerts`
   lanza `TypeError`; como se ejecuta dentro de la consulta de precios (cada 30 s), esa consulta falla en
   cada intento, y la pantalla de alertas falla al leer `alert.asset`. Requiere que el almacenamiento del
   propio dispositivo esté corrupto o manipulado, y se arregla borrándolo, pero el usuario no tiene cómo.

Ambos tienen arreglo pequeño, pero **cambian código de producción**, por eso van en un PR aparte, que decide
el propietario.

**Corrección propuesta.** El id de la notificación incluye ahora el de la alerta. Al leer del almacenamiento,
cada alerta se valida: se conservan las que tienen un activo conocido, una condición conocida y un objetivo
finito y positivo; se rellenan los campos que una versión anterior pudo omitir (`active` solo se desactiva con
`false` explícito, `triggered` solo se activa con `true` explícito) y se descartan los campos extra y las
entradas inservibles. Una alerta descartada es una alerta que el usuario tendría que volver a crear; es el
costo de no bloquear la actualización de precios, y solo aplica a almacenamiento ya corrupto. 16 pruebas fallan
sin la corrección y 11 mutaciones deliberadas de ella hacen fallar al menos una prueba. Una versión anterior de
mis pruebas dejaba sobrevivir la de "objetivo infinito" porque `JSON.stringify` nunca escribe `Infinity`,
pero `JSON.parse` sí lo produce desde el texto `1e999`; ahora se prueba con el texto escrito a mano.

**Límites.** Las pruebas usan el almacenamiento simulado de jsdom, no un navegador real. Quedan sin cubrir
cuatro selectores que ninguna pantalla usa (`selectBalances`, `selectPrices`, `selectTransactions`,
`selectFiatRates`).

## 20. Telemetría de producción: DSN de Sentry incompleto (23 de diciembre de 2026)

Verificación hecha desde fuera, sobre producción en `ab67828` (el atestado `wallet-runtime.json` coincide
con ese SHA y confirma `broadcast: false`). Descargué `index.html` y los 13 archivos JavaScript que
referencia, y busqué la inicialización de Sentry: aparece una vez, en el paquete principal, con `dsn`
igual a un texto de 29 caracteres que contiene solo `https://` y 21 hexadecimales. Ningún archivo
contiene un DSN con forma completa (`https://<clave>@<host>/<id>`), ni un host `ingest.sentry.io`.

**Qué significa y qué no.** El valor no tiene la forma de un DSN válido, lo que sugiere que se copió
truncado a las variables del proyecto de Vercel. No envié un evento de prueba, así que no está probado que
la telemetría no llegue, solo que el valor configurado no puede ser un DSN completo. Si es así, los
*spans* de la wallet que alimentan los SLOs no llegan a Sentry. No expongo la clave en este documento.

**Qué hacer.** Es una variable de entorno de Vercel que solo el propietario puede cambiar: paso 1 de la
"Lista manual del propietario" en `docs/PHASE_2_EXECUTION_PLAN.md`. Después de redesplegar, se repite esta
verificación sobre el paquete publicado.

**Resuelto el 24 de diciembre de 2026.** El propietario copió el DSN completo desde Sentry a la variable
`VITE_SENTRY_DSN` de Vercel (ya existía, con el valor cortado) y redesplegó. Repetí la verificación sobre
el paquete publicado: producción corre `e4d2874` con `broadcast: false`, el paquete principal cambió de
nombre y ahora el `dsn` tiene 95 caracteres, con `@`, un host `ingest` de `sentry.io` y el id de
proyecto al final (`…4510942957928448`); coincide con el DSN completo, de 95 caracteres, que muestra la
página de claves del proyecto.

**Confirmado de punta a punta el 24 de diciembre de 2026.** El propietario abrió `https://wallet.ctgone.com`,
lanzó desde la consola del navegador un error de prueba inofensivo (`setTimeout(() => { throw new Error('prueba-sentry-web') })`)
y el evento llegó a Sentry como el problema `CTG-ONE-WALLET-5`: 1 evento, ambiente `production`, versión `1.2.0`,
mecanismo `auto.browser` y etiqueta `ctg.wallet.surface = web`. La telemetría de errores de la web funciona.

**Cómo distinguir la web de Android en Sentry.** Por la etiqueta `ctg.wallet.surface` (`web`, `pwa`, `android` o `ios`, según `deliverySurface` en `src/main.tsx`),
**no** por la URL: el campo `url` sale vacío y `Users` en 0 porque `beforeSend` borra `event.request` y
`event.user` antes de enviar, a propósito, para no filtrar datos personales. Los eventos que se vieron antes de la prueba (9 en el ambiente
`production`) eran del Android (`https://localhost/`).

**Qué sigue sin estar probado.** Las transacciones y los *spans* `ctg.wallet.*`: no se produjo ninguno. Las
transacciones de carga de página se muestrean al 20 % (`WALLET_DEFAULT_TRACES_SAMPLE_RATE`) y los *spans*
`ctg.wallet.*` al 100 %, pero solo existen en los flujos canónicos autenticados. Son los que alimentan los SLOs
de la pista 4, así que hay que revisarlos en *Performance* tras una sesión autenticada real. También sin probar
la trazabilidad de la versión por commit: la versión se ve como `1.2.0`.
