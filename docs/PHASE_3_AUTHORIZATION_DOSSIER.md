# Fase 3 — expediente de autorización (borrador para decisión humana)

**Este documento no autoriza nada.** La Fase 3 es la que mueve dinero real
(`docs/READINESS_ASSESSMENT_2026-12-20.md` §5; #27). La sesión de Claude no la inicia, no
construye un artefacto con `broadcast=true`, no lanza los flujos de candidato o promoción y
no toca CTG One. El Plan Maestro es explícito: un canary de dinero real exige aprobación del
operador, listas de permitidos y límites del lado del servidor, destino, activo y monto
revisados, y un preflight autenticado. Aquí se reúne lo que quien autorice necesita ver y
decidir.

## 1. Precondiciones y estado conocido

Estado según lo que esta sesión pudo verificar. "Sin verificar" no es "cumplido".

| Precondición | Estado | Fuente |
| --- | --- | --- |
| `master` protegido con checks obligatorios | **Sin verificar**: la sesión no puede leer las reglas | #85, `PHASE_2_EXECUTION_PLAN.md` |
| CI, Browser E2E y contratos de plataforma en verde en `master` | Cumplido en las ejecuciones revisadas el 21 de diciembre de 2026; volver a comprobar sobre el SHA exacto | CI de GitHub |
| Producción sirve el SHA revisado con `broadcast=false` | Verificado el 20 de diciembre de 2026 en `fe7c876`; **repetir** antes de decidir | `/wallet-runtime.json` |
| Identidad CTG One + Privy con cuenta controlada, misma wallet embebida | **Sin evidencia** | #16, Fase 2 pista 2 |
| Evidencia histórica de dinero real vinculada | **No existe**: ninguna transacción verificada registrada | #166, `HISTORICAL_REAL_MONEY_EVIDENCE.md` |
| Congelación de promoción cliente/servidor | Verificador y pruebas en el repositorio; el issue sigue abierto | #167, `PROMOTION_CLIENT_FREEZE_CONTRACT.md` |
| Esquema y operaciones de conciliación del servidor (website #288 y #291) | **Fuera de este repositorio; no verificable aquí** | #27 |
| SLOs, simulacros y guardias acordados | **Pendiente** | Fase 2 pista 4 |
| Revisión de seguridad independiente | **Pendiente** | sección 4 |
| Revisión legal y de cumplimiento por jurisdicción | **Pendiente** | sección 4 |

Las funciones nativas móviles (Fase 2 pista 3) no bloquean un canary web, pero sí cualquier
despliegue móvil.

## 2. Decisiones que debe fijar quien autoriza

Complételas por escrito, con fecha y nombre. Los valores del servidor **no** se guardan en
este repositorio, ni en variables Vite, manifiestos o artefactos.

| Decisión | Valor |
| --- | --- |
| Persona que autoriza y fecha | |
| SHA exacto de `master` del candidato | |
| Activo (`WALLET_CRYPTO_SEND_CANARY_ASSET_SYMBOL`: POL, CTG, USDC o USDT) | |
| Monto máximo en unidades base (`..._MAX_AMOUNT_BASE_UNITS`) | |
| Dirección de destino revisada (`..._DESTINATION_ADDRESS`) | |
| Cuenta canary y wallet de origen | |
| Reserva de gas | |
| Ventana de ejecución y operador responsable | |
| Responsable de reversión y de comunicación | |

## 3. Secuencia operativa (del contrato de promoción)

Resumen de `docs/WALLET_CANARY_PROMOTION.md` y `docs/WALLET_CANARY_LIFECYCLE_V1.md`.
Cada paso lo ejecuta un operador; ninguno autoriza el siguiente.

1. Mantener cerrado el envío ordinario: `broadcast=false` en producción y
   `WALLET_CRYPTO_SEND_EXECUTION_MODE=disabled` en el servidor.
2. Construir el **candidato sin broadcast** (flujo manual, desde `master` revisado) y revisar
   su manifiesto V3, la salud de CTG One y el inventario SHA-256.
3. **Promoción** con el mismo commit: exige el identificador del candidato y la frase
   `I_UNDERSTAND_REAL_POLYGON_BROADCAST`. Vuelve a atestar CTG One y rechaza si algo cambió
   (congelación de ejecución). Si `master` o el backend cambian, se descarta y se reconstruye.
4. El artefacto es solo de descarga; **no se despliega automáticamente**.
5. Activación deliberada del servidor, preflight autenticado en
   `/api/wallet/canary/preflight` y revalidación inmediata antes de firmar.
6. **Una** transacción acotada. Autorización → confirmación explícita → firma de Privy y
   envío → registro duradero del mismo hash → conciliación y finalidad en el servidor.
7. Observación acotada: siete intentos con intervalos crecientes (de 3 a 30 segundos). Si no
   llega a estado terminal, queda segura y recuperable con la conciliación manual del mismo hash.
8. Verificación automática de la evidencia terminal y **exportación explícita** del paquete.
9. Registrar la transacción como evidencia histórica solo tras revisar el recibo de Polygon
   (hash exacto, referencia canónica, cadena 137, estado confirmado, al menos 12
   confirmaciones) (#166).

Nunca se reenvía una transacción con estado incierto: tras la existencia de un hash, la
recuperación usa solo ese hash.

## 4. Revisiones externas

**Revisión de seguridad independiente.** Superficies que el alcance debería cubrir, según lo
documentado en el repositorio: frontera de identidad CTG One ↔ Privy y su ceremonia de
enlace, frontera de firma y de intents, congelación de promoción y atestaciones, manejo de
tokens y de telemetría (sin datos sensibles), cadena de suministro y el aviso transitivo de
`semver` (#123), y las pantallas autenticadas, que la sesión no pudo auditar.

**Revisión legal y de cumplimiento por jurisdicción.** Preguntas para el equipo jurídico: si
la wallet es de custodia o no, obligaciones de KYC y AML, regla de viaje en transferencias,
protección de datos y retención, requisitos de las tiendas de aplicaciones y comunicaciones
al usuario. Los países objetivo los define el negocio.

**Pruebas de carga y abuso.** Proponer objetivos con el equipo operador (por ejemplo,
usuarios concurrentes y tasa de intents) y ejecutarlos **en un entorno de pruebas**, no
contra producción de CTG One, salvo autorización expresa. Incluir límites de tasa, intents
repetidos o concurrentes, y fallos del proveedor.

## 5. Criterios de aborto

Detener, deshabilitar la capacidad afectada, conservar la evidencia y usar el camino de
recuperación documentado si ocurre cualquiera de estas:

- Desajuste de identidad (un usuario heredado con más de un usuario CTG, una dirección
  reclamada por varios o una wallet distinta de la registrada).
- Deriva de conciliación o saldo inexplicable.
- Incidente de seguridad.
- Incumplimiento de un SLO acordado.
- Cualquier intento de reenviar una transacción con estado incierto.
- Hash o monto que no coincide con lo autorizado.

## 6. Despliegue por cohortes (propuesta, sin aprobar)

| Cohorte | Quién | Para avanzar |
| --- | --- | --- |
| 0 | Una cuenta canary y una transacción | Evidencia terminal verificada y revisada |
| 1 | Equipo interno | Sin criterios de aborto durante el período acordado |
| 2 | Grupo reducido por invitación | SLOs cumplidos, reversión ensayada |
| 3 | Despliegue gradual por porcentaje | Revisiones externas cerradas y guardia activa |

Los tamaños, plazos y umbrales los define el equipo operador. Cada cohorte necesita su
propia aprobación; ninguna autoriza la siguiente.

## 7. Lo que este documento no hace

- No certifica ninguna precondición como cumplida ni cambia ningún valor de configuración.
- No sustituye la autorización del operador ni las revisiones independiente y legal.
- No declara la wallet lista para despliegue masivo.
