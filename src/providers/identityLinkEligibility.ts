import { createContext, useContext } from 'react'

/**
 * Whether the server lets this account start the wallet identity linking
 * ceremony. It narrows the UI only: the link and legacy-claim endpoints enforce
 * the same rule themselves.
 */
export const IdentityLinkEligibilityContext = createContext(true)

export function useIdentityLinkAllowed(): boolean {
  return useContext(IdentityLinkEligibilityContext)
}
