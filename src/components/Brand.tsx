import logoUrl from '../assets/global-campus-logo.png'

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-lockup ${compact ? 'brand-lockup-compact' : ''}`} role="img" aria-label="G-TEC Global Campus Study Abroad">
      <img className="brand-logo" src={logoUrl} alt="" aria-hidden="true" />
      <span className="brand-campus-name" aria-hidden="true">GLOBAL<br />CAMPUS</span>
    </div>
  )
}
