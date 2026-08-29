/**
 * NetworkSelector — Phase 3
 * Bottom-sheet modal to switch between blockchain networks.
 * Shows each chain with its color, icon, asset count, and total USD value.
 */

import React from 'react'
import { T, fs } from './tokens'
import { CHAIN_CONFIG, CHAIN_ASSETS } from '@/constants'
import type { ChainId, AssetBalance, AssetSymbol } from '@/types'

interface Props {
  activeChain: ChainId
  balances:    Record<AssetSymbol, AssetBalance>
  onSelect:    (chain: ChainId) => void
  onClose:     () => void
}

const CHAINS: ChainId[] = ['polygon', 'ethereum', 'bnb', 'bitcoin']

export const NetworkSelector: React.FC<Props> = ({ activeChain, balances, onSelect, onClose }) => {
  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0,
          background: 'rgba(0,0,0,0.65)',
          zIndex: 200,
        }}
      />

      {/* Bottom sheet */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        background: T.bg1,
        borderRadius: '24px 24px 0 0',
        padding: '20px 20px 44px',
        zIndex: 201,
        maxHeight: '80vh',
        overflowY: 'auto',
      }}>
        {/* Handle */}
        <div style={{
          width: 40, height: 4, borderRadius: 2,
          background: T.brd, margin: '0 auto 20px',
        }} />

        <p style={{ fontSize: fs.base, fontWeight: 700, color: T.w, margin: '0 0 16px' }}>
          Seleccionar red
        </p>

        {CHAINS.map(chain => {
          const cfg    = CHAIN_CONFIG[chain]
          const assets = CHAIN_ASSETS[chain]
          // Sum USD value of assets on this chain
          const chainTotal = assets.reduce(
            (sum, sym) => sum + (balances[sym]?.balanceUSD ?? 0), 0
          )
          const isActive = chain === activeChain

          return (
            <button
              key={chain}
              onClick={() => { onSelect(chain); onClose() }}
              style={{
                display: 'flex', alignItems: 'center', gap: 14,
                width: '100%',
                padding: '14px 16px',
                background: isActive ? `${cfg.color}18` : T.bg3,
                border: `1.5px solid ${isActive ? cfg.color + '60' : T.brd}`,
                borderRadius: 16,
                marginBottom: 10,
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'opacity 0.15s',
              }}
            >
              {/* Chain icon badge */}
              <div style={{
                width: 44, height: 44, borderRadius: '50%', flexShrink: 0,
                background: `${cfg.color}22`,
                border: `2px solid ${cfg.color}55`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20, color: cfg.color, fontWeight: 700,
              }}>
                {cfg.icon}
              </div>

              {/* Chain info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: fs.base, fontWeight: 600, color: T.w, margin: 0 }}>
                  {cfg.name}
                </p>
                <p style={{ fontSize: fs.xs, color: T.w40, margin: '2px 0 0' }}>
                  {assets.length} activo{assets.length !== 1 ? 's' : ''}
                </p>
              </div>

              {/* Value + active indicator */}
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <p style={{ fontSize: fs.sm, fontWeight: 600, color: T.w, margin: 0 }}>
                  ${chainTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                {isActive ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 3 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: T.green }} />
                    <span style={{ fontSize: 9, color: T.green, fontWeight: 600 }}>Activa</span>
                  </div>
                ) : (
                  <span style={{ fontSize: 9, color: T.w25, marginTop: 3, display: 'block' }}>Toca para cambiar</span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </>
  )
}
