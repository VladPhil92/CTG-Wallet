/* eslint-disable react-refresh/only-export-components -- This boundary intentionally co-locates runtime error utilities. */
/**
 * Error Boundary
 *
 * Screen-level failures must not strand the authenticated wallet. In particular,
 * a tab that remains open across a Vercel deployment can still hold an older
 * entry bundle and later request a lazy chunk that no longer exists on the
 * active deployment. Those stale-chunk failures are safe to recover with a
 * single route-preserving reload; ordinary render failures remain contained and
 * require an explicit retry/navigation change.
 */

import { Component, type ReactNode, type ErrorInfo } from 'react'
import * as Sentry from '@sentry/react'
import { T, fs } from '@/components/ui/tokens'
import { Button } from '@/components/ui/primitives'

const CHUNK_RECOVERY_STORAGE_KEY = 'ctg.wallet.chunk-recovery.v1'
const CHUNK_RECOVERY_TTL_MS = 2 * 60 * 1000

export type RuntimeErrorClassification = 'chunk_load' | 'render'

interface Props {
  children: ReactNode
  /** Optional fallback UI. If not provided, uses the production recovery screen. */
  fallback?: ReactNode
  /** Called when an error is caught */
  onError?: (error: Error, errorInfo: ErrorInfo) => void
  /** Context label for error reporting (e.g. current semantic screen). */
  context?: string
  /** Changing this value clears a screen-local failure instead of pinning the whole wallet. */
  resetKey?: string
}

interface State {
  hasError: boolean
  error: Error | null
  classification: RuntimeErrorClassification | null
  incidentId: string | null
  autoRecovering: boolean
}

interface ChunkRecoveryMarker {
  path: string
  attemptedAt: number
}

function safeWindowPath(): string {
  if (typeof window === 'undefined') return '/'
  return `${window.location.pathname}${window.location.search}${window.location.hash}`
}

function createLocalIncidentId(): string {
  try {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const values = new Uint32Array(2)
      globalThis.crypto.getRandomValues(values)
      return `local-${values[0].toString(16)}${values[1].toString(16)}`
    }
  } catch {
    // Fall through to the timestamp-based non-sensitive identifier.
  }
  return `local-${Date.now().toString(36)}`
}

export function isChunkLoadError(error: unknown): boolean {
  const candidate = error instanceof Error ? error : new Error(String(error))
  const message = `${candidate.name} ${candidate.message}`.toLowerCase()

  return [
    'chunkloaderror',
    'loading chunk',
    'failed to fetch dynamically imported module',
    'failed to load module script',
    'importing a module script failed',
    'error loading dynamically imported module',
    'expected a javascript-or-wasm module script',
    'mime type of text/html',
    "unexpected token '<'",
  ].some(pattern => message.includes(pattern))
}

function readChunkRecoveryMarker(): ChunkRecoveryMarker | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RECOVERY_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ChunkRecoveryMarker>
    if (typeof parsed.path !== 'string' || typeof parsed.attemptedAt !== 'number') return null
    return { path: parsed.path, attemptedAt: parsed.attemptedAt }
  } catch {
    return null
  }
}

function armOneShotChunkRecovery(now = Date.now()): boolean {
  if (typeof window === 'undefined') return false
  const path = safeWindowPath()
  const previous = readChunkRecoveryMarker()

  if (previous && previous.path === path && now - previous.attemptedAt >= 0 && now - previous.attemptedAt <= CHUNK_RECOVERY_TTL_MS) {
    return false
  }

  try {
    window.sessionStorage.setItem(CHUNK_RECOVERY_STORAGE_KEY, JSON.stringify({ path, attemptedAt: now }))
    return true
  } catch {
    return false
  }
}

function clearExpiredChunkRecoveryMarker(now = Date.now()) {
  if (typeof window === 'undefined') return
  const marker = readChunkRecoveryMarker()
  if (!marker || now - marker.attemptedAt > CHUNK_RECOVERY_TTL_MS || marker.attemptedAt > now) {
    try {
      window.sessionStorage.removeItem(CHUNK_RECOVERY_STORAGE_KEY)
    } catch {
      // sessionStorage can be unavailable in hardened/private browser contexts.
    }
  }
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
      classification: null,
      incidentId: null,
      autoRecovering: false,
    }
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error }
  }

  componentDidMount() {
    clearExpiredChunkRecoveryMarker()
  }

  componentDidUpdate(prevProps: Props) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({
        hasError: false,
        error: null,
        classification: null,
        incidentId: null,
        autoRecovering: false,
      })
    }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const classification: RuntimeErrorClassification = isChunkLoadError(error) ? 'chunk_load' : 'render'
    let incidentId = createLocalIncidentId()

    try {
      Sentry.withScope(scope => {
        scope.setTag('ctg.wallet.error_boundary', this.props.context ?? 'unknown')
        scope.setTag('ctg.wallet.runtime_error_class', classification)
        scope.setContext('ctg.wallet.runtime', {
          screen: this.props.context ?? 'unknown',
          path: safeWindowPath(),
        })
        incidentId = Sentry.captureException(error)
      })
    } catch {
      // The local incident ID still gives support a stable correlation handle.
    }

    console.error(`[ErrorBoundary${this.props.context ? `:${this.props.context}` : ''}]`, error, errorInfo)
    this.props.onError?.(error, errorInfo)

    const autoRecovering = classification === 'chunk_load' && armOneShotChunkRecovery()
    this.setState({ classification, incidentId, autoRecovering }, () => {
      if (autoRecovering && typeof window !== 'undefined') {
        // Semantic routing preserves the exact screen while the reload acquires
        // the newest entry bundle and lazy-chunk manifest.
        window.setTimeout(() => window.location.reload(), 80)
      }
    })
  }

  handleRetry = () => {
    if (this.state.classification === 'chunk_load' && typeof window !== 'undefined') {
      window.location.reload()
      return
    }

    this.setState({
      hasError: false,
      error: null,
      classification: null,
      incidentId: null,
      autoRecovering: false,
    })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback

      const chunkFailure = this.state.classification === 'chunk_load'
      const title = chunkFailure
        ? this.state.autoRecovering ? 'Actualizando CTG Wallet' : 'No se pudo cargar esta pantalla'
        : 'Algo salió mal'
      const detail = chunkFailure
        ? this.state.autoRecovering
          ? 'Detectamos una versión anterior de la aplicación abierta durante un despliegue. Estamos cargando la versión vigente sin cambiar tu ruta.'
          : 'La aplicación cambió mientras esta sesión estaba abierta. Actualiza una vez para cargar los módulos vigentes; tu ruta se conservará.'
        : 'Esta pantalla presentó un error aislado. Puedes reintentar o cambiar de sección; el resto de la Wallet permanece contenido.'

      return (
        <div style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
          gap: 16,
        }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%',
            background: T.redD, display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width={28} height={28} viewBox="0 0 24 24" fill="none"
              stroke={T.red} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="15" y1="9" x2="9" y2="15"/>
              <line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
          </div>

          <p style={{ fontSize: 16, fontWeight: 600, color: T.w, margin: 0, textAlign: 'center' }}>
            {title}
          </p>
          <p style={{ fontSize: fs.sm, color: T.w40, margin: 0, textAlign: 'center', maxWidth: 280, lineHeight: 1.55 }}>
            {detail}
          </p>

          {this.state.incidentId && (
            <p style={{ fontSize: 9, color: T.w25, margin: 0, textAlign: 'center', fontFamily: 'monospace', wordBreak: 'break-all' }}>
              Referencia: {this.state.incidentId.slice(0, 16)}
            </p>
          )}

          {!this.state.autoRecovering && (
            <Button
              label={chunkFailure ? 'Actualizar y continuar' : 'Reintentar'}
              onClick={this.handleRetry}
              variant="ghost"
              fullWidth={false}
              style={{ padding: '12px 36px', marginTop: 8 }}
            />
          )}
        </div>
      )
    }

    return this.props.children
  }
}

/**
 * Async operation wrapper with retry logic and error handling.
 * Use for blockchain operations, API calls, etc.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: {
    retries?: number
    delay?: number
    backoff?: number
    onRetry?: (attempt: number, error: Error) => void
  } = {},
): Promise<T> {
  const { retries = 3, delay = 1000, backoff = 2, onRetry } = options

  let lastError: Error = new Error('Unknown error')
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      if (attempt < retries) {
        const waitTime = delay * Math.pow(backoff, attempt)
        onRetry?.(attempt + 1, lastError)
        await new Promise(resolve => setTimeout(resolve, waitTime))
      }
    }
  }

  throw lastError
}

/** Maps blockchain/API errors to user-friendly messages in Spanish. */
export function friendlyError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error)
  const lower = msg.toLowerCase()

  if (lower.includes('insufficient funds') || lower.includes('saldo insuficiente')) return 'Saldo insuficiente para completar la operación.'
  if (lower.includes('user rejected') || lower.includes('user denied')) return 'Operación cancelada por el usuario.'
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout')) return 'Error de conexión. Verifica tu internet e intenta de nuevo.'
  if (lower.includes('nonce')) return 'Error de secuencia en la transacción. Intenta de nuevo en unos segundos.'
  if (lower.includes('gas')) return 'No hay suficiente POL para pagar el gas de la transacción.'
  if (lower.includes('reverted')) return 'La transacción fue revertida por el contrato. Verifica los parámetros.'
  if (lower.includes('invalid address') || lower.includes('dirección')) return 'Dirección de destino inválida.'
  if (lower.includes('rate limit') || lower.includes('429')) return 'Demasiadas solicitudes. Espera un momento e intenta de nuevo.'

  return 'Ha ocurrido un error inesperado. Intenta de nuevo.'
}
