import type React from 'react'

export function SpinnerIcon({ size = 14 }: { size?: number }): React.ReactElement {
  return (
    <span
      className="gaip-tr-spinner"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  )
}

export function LanguagesTabSkeleton(): React.ReactElement {
  return (
    <div className="gaip-tr-split" data-gaip-tr-skeleton="languages" aria-busy="true">
      <div className="gaip-tr-section">
        <div className="gaip-tr-skeleton" style={{ height: 18, width: '60%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 58, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 58, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 58, width: '100%' }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="gaip-tr-section">
          <div className="gaip-tr-skeleton" style={{ height: 20, width: '42%' }} />
          <div className="gaip-tr-skeleton" style={{ height: 14, width: '68%' }} />
          <div className="gaip-tr-skeleton" style={{ height: 38, width: '100%' }} />
          <div className="gaip-tr-skeleton" style={{ height: 38, width: '100%' }} />
          <div className="gaip-tr-skeleton" style={{ height: 76, width: '100%' }} />
        </div>
        <div className="gaip-tr-section">
          <div className="gaip-tr-skeleton" style={{ height: 20, width: '36%' }} />
          <div className="gaip-tr-context-grid">
            <div className="gaip-tr-skeleton" style={{ height: 110, width: '100%' }} />
            <div className="gaip-tr-skeleton" style={{ height: 110, width: '100%' }} />
          </div>
        </div>
      </div>
    </div>
  )
}

export function GlossaryTabSkeleton(): React.ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} data-gaip-tr-skeleton="glossary" aria-busy="true">
      <div className="gaip-tr-section">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <div className="gaip-tr-skeleton" style={{ height: 34, width: 180 }} />
          <div className="gaip-tr-skeleton" style={{ height: 34, width: 220 }} />
          <div className="gaip-tr-skeleton" style={{ height: 34, flex: '1 1 200px' }} />
        </div>
        <div className="gaip-tr-skeleton" style={{ height: 38, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 38, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 38, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 38, width: '100%' }} />
      </div>
      <div className="gaip-tr-section">
        <div className="gaip-tr-skeleton" style={{ height: 18, width: '32%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 36, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 36, width: '100%' }} />
      </div>
    </div>
  )
}

export function TestAndAuditTabSkeleton(): React.ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} data-gaip-tr-skeleton="testAndAudit" aria-busy="true">
      <div className="gaip-tr-section">
        <div className="gaip-tr-skeleton" style={{ height: 20, width: '28%' }} />
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <div className="gaip-tr-skeleton" style={{ height: 34, width: 200 }} />
          <div className="gaip-tr-skeleton" style={{ height: 34, width: 240 }} />
        </div>
        <div className="gaip-tr-skeleton" style={{ height: 100, width: '100%' }} />
      </div>
      <div className="gaip-tr-section">
        <div className="gaip-tr-skeleton" style={{ height: 20, width: '32%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 34, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 34, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 34, width: '100%' }} />
      </div>
    </div>
  )
}
