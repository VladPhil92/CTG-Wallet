import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchIdentityBoundary,
  IdentityBoundaryFetchError,
} from '../identityBoundaryFetch'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('identity boundary transport', () => {
  it('aborts a hung request at the configured deadline without replaying it', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => (
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        }, { once: true })
      })
    ))
    vi.stubGlobal('fetch', fetchMock)

    const request = fetchIdentityBoundary('/identity', {}, {
      timeoutMs: 50,
      maxAttempts: 2,
      retryDelayMs: 1,
      retryStatuses: new Set([503]),
    })
    const assertion = expect(request).rejects.toMatchObject<Partial<IdentityBoundaryFetchError>>({
      kind: 'timeout',
    })

    await vi.advanceTimersByTimeAsync(50)
    await assertion
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('replays one pre-response network failure then returns the successful response', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const request = fetchIdentityBoundary('/identity', {}, {
      timeoutMs: 1_000,
      maxAttempts: 2,
      retryDelayMs: 25,
      retryStatuses: new Set([503]),
    })

    await vi.advanceTimersByTimeAsync(25)
    const response = await request
    expect(response.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('replays one explicit transient HTTP status but not a terminal decision', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'UNAVAILABLE' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const request = fetchIdentityBoundary('/identity', {}, {
      timeoutMs: 1_000,
      maxAttempts: 2,
      retryDelayMs: 10,
      retryStatuses: new Set([502, 503, 504]),
    })
    await vi.advanceTimersByTimeAsync(10)
    expect((await request).status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const terminalFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'CONFLICT' }), { status: 409 }),
    )
    vi.stubGlobal('fetch', terminalFetch)
    const terminal = await fetchIdentityBoundary('/identity', {}, {
      timeoutMs: 1_000,
      maxAttempts: 2,
      retryDelayMs: 10,
      retryStatuses: new Set([502, 503, 504]),
    })
    expect(terminal.status).toBe(409)
    expect(terminalFetch).toHaveBeenCalledTimes(1)
  })

  it('propagates caller cancellation distinctly from an internal timeout', async () => {
    const external = new AbortController()
    external.abort('cancelled')
    vi.stubGlobal('fetch', vi.fn())

    await expect(fetchIdentityBoundary('/identity', {}, {
      timeoutMs: 100,
      signal: external.signal,
    })).rejects.toMatchObject<Partial<IdentityBoundaryFetchError>>({
      kind: 'aborted',
    })
    expect(fetch).not.toHaveBeenCalled()
  })
})
