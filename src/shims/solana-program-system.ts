/**
 * Privy Vite compatibility shim for applications that do not enable Solana.
 *
 * Privy's React SDK exposes optional Solana functionality. Vite/Rolldown may
 * resolve that optional peer during production bundling even when CTG One
 * Wallet is configured for EVM networks only. This shim follows Privy's
 * documented Vite workaround and fails closed if a Solana transfer path is
 * ever invoked accidentally.
 */
export function getTransferSolInstruction(): never {
  throw new Error(
    'Solana is not enabled in CTG One Wallet. Install and review Privy Solana peer dependencies before enabling this capability.',
  )
}
