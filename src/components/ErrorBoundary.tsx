/* eslint-disable react-refresh/only-export-components -- This legacy boundary module intentionally co-locates non-component error utilities. */
/**
 * Error Boundary
 * Catches rendering errors in child components and shows a fallback UI.
 * Prevents the entire app from crashing when a single screen fails.
 */

import { Component, type ReactNode, type ErrorInfo } from 'react'
import { T, fs } from '@/components/ui/tokens'
import { Button } from '@/components/ui/primitives'

interface Props {
  children: ReactNode
  /** Optional fallback UI. If not provided, uses the default error screen. */
  fallback?: ReactNode
  /** Called when an error is caught */
  onError?: (error: Error, errorInfo: ErrorInfo) => void
  /** Context label for error reporting (e.g. "HomeScreen", "SwapFlow") */
  context?: string
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`[ErrorBoundary${this.props.context ? `:${this.props.context}` : ''}]`, error, errorInfo)

    // Report to external service (Sentry, etc.) when configured
    this.props.onError?.(error, errorInfo)
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback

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
            Algo salió mal
          </p>
          <p style={{ fontSize: fs.sm, color: T.w40, margin: 0, textAlign: 'center', maxWidth: 260 }}>
            Ha ocurrido un error inesperado. Intenta de nuevo o contacta soporte si el problema persiste.
          </p>

          {process.env.NODE_ENV === 'development' && this.state.error && (
            <div style={{
              background: T.bg3, borderRadius: 8, padding: '8px 12px',
              border: `1px solid ${T.red}30`, width: '100%', maxWidth: 300,
            }}>
              <p style={{ fontSize: 9, color: T.red, margin: 0, fontFamily: 'monospace', wordBreak: 'break-all' }}>
                {this.state.error.message}
              </p>
            </div>
          )}

          <Button
            label="Reintentar"
            onClick={this.handleRetry}
            variant="ghost"
            fullWidth={false}
            style={{ padding: '12px 36px', marginTop: 8 }}
          />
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
  } = {}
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

/**
 * Maps blockchain/API errors to user-friendly messages in Spanish.
 */
export function friendlyError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error)
  const lower = msg.toLowerCase()

  if (lower.includes('insufficient funds') || lower.includes('saldo insuficiente'))
    return 'Saldo insuficiente para completar la operación.'
  if (lower.includes('user rejected') || lower.includes('user denied'))
    return 'Operación cancelada por el usuario.'
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout'))
    return 'Error de conexión. Verifica tu internet e intenta de nuevo.'
  if (lower.includes('nonce'))
    return 'Error de secuencia en la transacción. Intenta de nuevo en unos segundos.'
  if (lower.includes('gas'))
    return 'No hay suficiente POL para pagar el gas de la transacción.'
  if (lower.includes('reverted'))
    return 'La transacción fue revertida por el contrato. Verifica los parámetros.'
  if (lower.includes('invalid address') || lower.includes('dirección'))
    return 'Dirección de destino inválida.'
  if (lower.includes('rate limit') || lower.includes('429'))
    return 'Demasiadas solicitudes. Espera un momento e intenta de nuevo.'

  return 'Ha ocurrido un error inesperado. Intenta de nuevo.'
}
