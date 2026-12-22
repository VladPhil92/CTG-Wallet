import React, { CSSProperties } from 'react'
import { T, br, fs } from './tokens'

// ── BUTTON ─────────────────────────────────────────────────
interface ButtonProps {
  label:     string
  onClick?:  () => void
  disabled?: boolean
  loading?:  boolean
  variant?:  'gold' | 'ghost' | 'danger' | 'success'
  size?:     'sm' | 'md' | 'lg'
  icon?:     React.ReactNode
  fullWidth?: boolean
  style?:    CSSProperties
}

export const Button: React.FC<ButtonProps> = ({
  label, onClick, disabled, loading, variant = 'gold',
  size = 'md', icon, fullWidth = true, style,
}) => {
  const sizes = { sm: '10px 16px', md: '14px 20px', lg: '16px 24px' }
  const bgMap = {
    gold:    disabled || loading ? T.w08 : T.gold,
    ghost:   T.w04,
    danger:  T.redD,
    success: T.greenD,
  }
  const clrMap = {
    gold:    disabled || loading ? T.w25 : '#050505',
    ghost:   T.w60,
    danger:  T.red,
    success: T.green,
  }
  const brdMap = {
    gold:    'none',
    ghost:   `1px solid ${T.brd}`,
    danger:  `1px solid rgba(248,113,113,0.25)`,
    success: `1px solid rgba(74,222,128,0.25)`,
  }

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      style={{
        width:          fullWidth ? '100%' : 'auto',
        padding:        sizes[size],
        borderRadius:   br.md,
        border:         brdMap[variant],
        background:     bgMap[variant],
        color:          clrMap[variant],
        fontSize:       fs.base,
        fontWeight:     700,
        cursor:         disabled || loading ? 'not-allowed' : 'pointer',
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'center',
        gap:            '8px',
        letterSpacing:  '0.01em',
        transition:     'opacity 0.2s',
        opacity:        loading ? 0.7 : 1,
        fontFamily:     'inherit',
        ...style,
      }}
    >
      {loading
        ? <span className="spin" style={{ width:16, height:16, border:`2px solid ${T.w25}`, borderTopColor:T.w60, borderRadius:'50%', display:'inline-block' }}/>
        : icon}
      {label}
    </button>
  )
}

// ── BADGE ──────────────────────────────────────────────────
type BadgeVariant = 'gold' | 'green' | 'red' | 'blue' | 'purple' | 'teal' | 'gray'
interface BadgeProps { label: string; variant?: BadgeVariant; style?: CSSProperties }

export const Badge: React.FC<BadgeProps> = ({ label, variant = 'gold', style }) => {
  const map: Record<BadgeVariant, [string, string]> = {
    gold:   [T.gold,   T.goldD],
    green:  [T.green,  T.greenD],
    red:    [T.red,    T.redD],
    blue:   [T.blue,   T.blueD],
    purple: [T.purple, T.purpleD],
    teal:   [T.teal,   T.tealD],
    gray:   [T.w40,    T.w08],
  }
  const [color, bg] = map[variant]
  return (
    <span style={{
      fontSize: '9px', fontWeight: 700, color, background: bg,
      padding: '3px 8px', borderRadius: br.full, letterSpacing: '0.06em',
      textTransform: 'uppercase', whiteSpace: 'nowrap', ...style,
    }}>
      {label}
    </span>
  )
}

// ── INPUT ──────────────────────────────────────────────────
interface InputProps {
  value:        string
  onChange:     (v: string) => void
  placeholder?: string
  label?:       string
  rightLabel?:  string
  suffix?:      string
  numeric?:     boolean
  error?:       string
  style?:       CSSProperties
}

export const Input: React.FC<InputProps> = ({
  value, onChange, placeholder, label, rightLabel, suffix, numeric, error, style,
}) => (
  <div style={{ marginBottom: 14 }}>
    {(label || rightLabel) && (
      <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
        {label && <span style={{ fontSize: fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em' }}>{label}</span>}
        {rightLabel && <span style={{ fontSize: fs.xs, color:T.w40 }}>{rightLabel}</span>}
      </div>
    )}
    <div style={{ position:'relative' }}>
      <input
        value={value}
        onChange={e => onChange(numeric ? e.target.value.replace(/[^0-9.]/g,'') : e.target.value)}
        placeholder={placeholder}
        style={{
          width: '100%', padding: suffix ? '14px 52px 14px 16px' : '14px 16px',
          background: T.bg3, border: `1px solid ${error ? T.red : T.brd}`,
          borderRadius: br.md, fontSize: 15, color: T.w, outline: 'none',
          boxSizing: 'border-box', fontFamily: 'inherit', ...style,
        }}
      />
      {suffix && (
        <span style={{ position:'absolute', right:16, top:'50%', transform:'translateY(-50%)', fontSize: fs.base, fontWeight:700, color:T.gold }}>
          {suffix}
        </span>
      )}
    </div>
    {error && <p style={{ fontSize: fs.xs, color:T.red, margin:'4px 0 0' }}>{error}</p>}
  </div>
)

// ── ROW ────────────────────────────────────────────────────
interface RowProps { label: string; value: string; sub?: string; bold?: boolean; color?: string }
export const Row: React.FC<RowProps> = ({ label, value, sub, bold, color }) => (
  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'9px 0', borderBottom:`1px solid ${T.w04}` }}>
    <span style={{ fontSize: fs.sm, color: T.w40 }}>{label}</span>
    <div style={{ textAlign:'right' }}>
      <span style={{ fontSize: fs.sm, color: color ?? (bold ? T.gold : T.w), fontWeight: bold ? 700 : 400 }}>{value}</span>
      {sub && <p style={{ fontSize: fs.xs, color: T.w25, margin:'2px 0 0' }}>{sub}</p>}
    </div>
  </div>
)

// ── SPINNER ────────────────────────────────────────────────
export const Spinner: React.FC<{ size?: number; color?: string; style?: CSSProperties }> = ({ size=20, color=T.gold, style }) => (
  <span className="spin" style={{ width:size, height:size, border:`2px solid ${color}30`, borderTopColor:color, borderRadius:'50%', display:'inline-block', flexShrink:0, ...style }}/>
)

// ── DIVIDER ────────────────────────────────────────────────
export const Divider: React.FC<{ margin?: string }> = ({ margin='16px 0' }) => (
  <div style={{ height:1, background:T.brd, margin }}/>
)

// ── SECTION HEADER ─────────────────────────────────────────
interface SectionHeaderProps { title: string; action?: string; onAction?: () => void }
export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, action, onAction }) => (
  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
    <span style={{ fontSize: fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em' }}>{title}</span>
    {action && <button onClick={onAction} style={{ background:'none', border:'none', cursor:'pointer', fontSize: fs.sm, fontWeight:600, color:T.gold }}>{action}</button>}
  </div>
)

// ── EMPTY STATE ────────────────────────────────────────────
interface EmptyStateProps { icon: React.ReactNode; title: string; subtitle?: string }
export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, subtitle }) => (
  <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'40px 20px', gap:10 }}>
    <div style={{ fontSize:32, opacity:0.4 }}>{icon}</div>
    <p style={{ fontSize: fs.base, fontWeight:600, color:T.w40, margin:0, textAlign:'center' }}>{title}</p>
    {subtitle && <p style={{ fontSize: fs.sm, color:T.w25, margin:0, textAlign:'center' }}>{subtitle}</p>}
  </div>
)

// ── INFO BOX ───────────────────────────────────────────────
interface InfoBoxProps { children: React.ReactNode; color?: string }
export const InfoBox: React.FC<InfoBoxProps> = ({ children, color=T.blue }) => (
  <div style={{ background:`${color}10`, borderRadius:br.md, padding:'10px 14px', border:`1px solid ${color}25`, display:'flex', gap:8, alignItems:'flex-start' }}>
    <span style={{ fontSize: fs.sm, color, lineHeight:1.5 }}>{children}</span>
  </div>
)

// ── STEP INDICATOR ─────────────────────────────────────────
interface StepIndicatorProps { steps: number; current: number }
export const StepIndicator: React.FC<StepIndicatorProps> = ({ steps, current }) => (
  <div style={{ display:'flex', justifyContent:'center', gap:6, padding:'4px 0 14px' }}>
    {Array.from({ length: steps }).map((_, i) => (
      <React.Fragment key={i}>
        <div style={{ width:24, height:24, borderRadius:'50%', background:current>i?T.gold:T.w08, border:`1.5px solid ${current>i?T.gold:T.brd}`, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <span style={{ fontSize:10, fontWeight:700, color:current>i?T.bg:T.w40 }}>{i+1}</span>
        </div>
        {i < steps-1 && <div style={{ width:20, height:1.5, background:current>i+1?T.gold:T.w08, borderRadius:1, alignSelf:'center' }}/>}
      </React.Fragment>
    ))}
  </div>
)

// ── SCREEN HEADER ──────────────────────────────────────────
interface ScreenHeaderProps { title: string; onBack?: () => void; right?: React.ReactNode }
export const ScreenHeader: React.FC<ScreenHeaderProps> = ({ title, onBack, right }) => (
  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'14px 20px 10px' }}>
    {onBack
      ? <button type="button" aria-label="Volver" onClick={onBack} style={{ background:'none', border:'none', cursor:'pointer', padding:4, display:'flex', color:T.w }}>
          <svg aria-hidden="true" width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
      : <div style={{ width:30 }}/>}
    <span style={{ fontSize:14, fontWeight:600, color:T.w, letterSpacing:'0.02em' }}>{title}</span>
    {right ?? <div style={{ width:30 }}/>}
  </div>
)

// ── PERCENT CHANGE PILL ────────────────────────────────────
export const PctChange: React.FC<{ value: number }> = ({ value }) => (
  <span style={{
    fontSize: fs.xs, fontWeight:700,
    color:       value >= 0 ? T.green : T.red,
    background:  value >= 0 ? T.greenD : T.redD,
    padding:    '3px 8px', borderRadius: br.full,
  }}>
    {value >= 0 ? '↑' : '↓'}{Math.abs(value).toFixed(2)}%
  </span>
)

// ── QR CODE (uses qrcode.react) ────────────────────────────
// Lazy import to avoid bundle bloat if not needed
export const QrCode: React.FC<{ value: string; size?: number }> = ({ value, size=180 }) => {
  const [QR, setQR] = React.useState<React.ComponentType<{ value:string; size:number; fgColor:string; bgColor:string }> | null>(null)

  React.useEffect(() => {
    import('qrcode.react').then(m => setQR(() => m.QRCodeSVG as typeof QR))
  }, [])

  if (!QR) return <div style={{ width:size, height:size, background:T.bg3, borderRadius:br.md }}/>

  return (
    <div style={{ padding:16, background:'white', borderRadius:br.lg, display:'inline-block' }}>
      <QR value={value} size={size} fgColor="#0D1B2A" bgColor="white"/>
    </div>
  )
}
