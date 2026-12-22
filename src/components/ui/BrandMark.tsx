/**
 * The CTG One brand mark. Brand rule: always the solid gold coin from
 * /logo-ctg.png, as on the physical cards. Never recolour it, put a filter on it
 * or swap it for an outline/monochrome version.
 */
export function BrandMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <img src="/logo-ctg.png" alt="" aria-hidden="true" width={size} height={size} className={className}
      style={{ width: size, height: size, objectFit: 'contain', display: 'block', flexShrink: 0 }} />
  )
}
