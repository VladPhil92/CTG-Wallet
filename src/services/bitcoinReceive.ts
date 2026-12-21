import { getCtgOneBaseUrl } from '@/config/ctgOne'

export interface BitcoinReceiveAddress {
  version: 'ctg-bitcoin-receive-v1'
  ownerId: string
  asset: 'BTC'
  network: 'bitcoin-mainnet'
  address: string
}

export async function fetchBitcoinReceiveAddress(
  token: string, ownerId: string, signal?: AbortSignal,
): Promise<BitcoinReceiveAddress> {
  if (!token.trim() || !ownerId) throw new Error('BITCOIN_SESSION_REQUIRED')
  const response = await fetch(`${getCtgOneBaseUrl()}/api/wallet/receive/bitcoin`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'omit', cache: 'no-store', signal,
  })
  if (!response.ok) throw new Error('BITCOIN_RECEIVE_UNAVAILABLE')
  const data = await response.json() as Partial<BitcoinReceiveAddress>
  if (data.version !== 'ctg-bitcoin-receive-v1' || data.ownerId !== ownerId ||
      data.asset !== 'BTC' || data.network !== 'bitcoin-mainnet' ||
      typeof data.address !== 'string' || !/^bc1[023456789acdefghjklmnpqrstuvwxyz]{11,87}$/.test(data.address)) {
    throw new Error('BITCOIN_RECEIVE_CONTRACT_INVALID')
  }
  return data as BitcoinReceiveAddress
}
