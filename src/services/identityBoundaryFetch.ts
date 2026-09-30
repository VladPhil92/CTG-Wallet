export type IdentityBoundaryFailureKind = 'timeout' | 'network' | 'aborted'

export class IdentityBoundaryFetchError extends Error {
  constructor(public readonly kind: IdentityBoundaryFailureKind) {
    super(`IDENTITY_BOUNDARY_${kind.toUpperCase()}`)
    this.name = 'IdentityBoundaryFetchError'
  }
}

export type IdentityBoundaryFetchOptions = {
  timeoutMs: number
  maxAttempts?: number
  retryDelayMs?: number
  retryStatuses?: ReadonlySet<number>
  signal?: AbortSignal
}

function wait(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function discardResponse(response: Response): Promise<void> {
  try {
    await response.body?.cancel()
  } catch {
    // Best-effort cleanup before a bounded replay.
  }
}

/**
 * Bounded transport for identity-critical HTTP boundaries.
 *
 * A timeout is deliberately not replayed because mutation state can be
 * ambiguous after the browser stops waiting. Explicit transient HTTP responses
 * and pre-response transport failures may be replayed within maxAttempts.
 */
export async function fetchIdentityBoundary(
  input: RequestInfo | URL,
  init: RequestInit,
  options: IdentityBoundaryFetchOptions,
): Promise<Response> {
  const timeoutMs = Math.max(1, options.timeoutMs)
  const maxAttempts = Math.max(1, options.maxAttempts ?? 1)
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 0)
  const retryStatuses = options.retryStatuses ?? new Set<number>()

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (options.signal?.aborted) {
      throw new IdentityBoundaryFetchError('aborted')
    }

    const controller = new AbortController()
    let timedOut = false
    const onExternalAbort = () => controller.abort(options.signal?.reason)
    options.signal?.addEventListener('abort', onExternalAbort, { once: true })

    const timeoutId = setTimeout(() => {
      timedOut = true
      controller.abort(new DOMException('Identity boundary timed out', 'TimeoutError'))
    }, timeoutMs)

    try {
      const response = await fetch(input, {
        ...init,
        signal: controller.signal,
      })

      if (retryStatuses.has(response.status) && attempt + 1 < maxAttempts) {
        await discardResponse(response)
        await wait(retryDelayMs)
        continue
      }

      return response
    } catch (error) {
      if (options.signal?.aborted) {
        throw new IdentityBoundaryFetchError('aborted')
      }
      if (timedOut) {
        throw new IdentityBoundaryFetchError('timeout')
      }
      if (attempt + 1 >= maxAttempts) {
        throw new IdentityBoundaryFetchError('network')
      }
      await wait(retryDelayMs)
    } finally {
      clearTimeout(timeoutId)
      options.signal?.removeEventListener('abort', onExternalAbort)
    }
  }

  throw new IdentityBoundaryFetchError('network')
}
