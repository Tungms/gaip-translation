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

export function RuleDocsSkeleton(): React.ReactElement {
  return (
    <div
      className="gaip-tr-doc-list"
      data-gaip-tr-skeleton="rule-docs"
      aria-busy="true"
    >
      {[0, 1, 2].map((idx) => (
        <div key={idx} className="gaip-tr-doc-card">
          <div className="gaip-tr-doc-main">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="gaip-tr-skeleton" style={{ height: 19, width: 34, borderRadius: 999 }} />
              <div className="gaip-tr-skeleton" style={{ height: 16, width: idx === 0 ? '48%' : '38%' }} />
              <div className="gaip-tr-skeleton" style={{ height: 18, width: 78, borderRadius: 999 }} />
            </div>
            <div className="gaip-tr-skeleton" style={{ height: 13, width: '68%', marginLeft: 44 }} />
          </div>
          <div className="gaip-tr-doc-actions">
            <div className="gaip-tr-skeleton" style={{ height: 28, width: 88 }} />
            <div className="gaip-tr-skeleton" style={{ height: 28, width: 92 }} />
            <div className="gaip-tr-skeleton" style={{ height: 28, width: 52 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function DocViewerSkeleton(): React.ReactElement {
  return (
    <div className="gaip-tr-viewer-body" data-gaip-tr-skeleton="doc-viewer" aria-busy="true">
      <div className="gaip-tr-viewer-toc">
        <div className="gaip-tr-skeleton" style={{ height: 16, width: '60%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 30, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 30, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 30, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 30, width: '85%' }} />
      </div>
      <div className="gaip-tr-viewer-content">
        <div className="gaip-tr-skeleton" style={{ height: 20, width: '44%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 14, width: '92%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 14, width: '84%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 96, width: '100%' }} />
        <div className="gaip-tr-skeleton" style={{ height: 14, width: '76%' }} />
      </div>
    </div>
  )
}
