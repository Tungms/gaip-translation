export const STYLE_ELEMENT_ID = 'gaip-translation-styles'

export const TRANSLATION_CSS = `
:root,
.gaip-tr-root,
.gaip-tr-card {
  --gaip-tr-ease: cubic-bezier(0.22, 1, 0.36, 1);

  /* Light-mode tokens (WCAG AA >= 4.5:1) */
  --gaip-tr-bg: transparent;
  --gaip-tr-surface: rgba(15, 23, 42, 0.028);
  --gaip-tr-surface-elevated: #ffffff;
  --gaip-tr-surface-hover: rgba(15, 23, 42, 0.05);
  --gaip-tr-control-bg: #ffffff;
  --gaip-tr-control-hover: #f8fafc;
  --gaip-tr-option-bg: #ffffff;
  --gaip-tr-option-fg: #0f172a;
  --gaip-tr-border: rgba(15, 23, 42, 0.13);
  --gaip-tr-border-strong: rgba(15, 23, 42, 0.24);
  --gaip-tr-fg: inherit;
  --gaip-tr-muted: rgba(15, 23, 42, 0.64);
  --gaip-tr-accent: #1d4ed8;
  --gaip-tr-accent-solid: #2563eb;
  --gaip-tr-accent-hover: #1e40af;
  --gaip-tr-accent-bg: rgba(37, 99, 235, 0.1);
  --gaip-tr-accent-border: rgba(37, 99, 235, 0.3);
  --gaip-tr-focus-ring: rgba(37, 99, 235, 0.24);

  --gaip-tr-ok: #065f46;
  --gaip-tr-ok-bg: rgba(16, 185, 129, 0.12);
  --gaip-tr-ok-border: rgba(16, 185, 129, 0.32);

  --gaip-tr-warn: #854d0e;
  --gaip-tr-warn-bg: rgba(245, 158, 11, 0.14);
  --gaip-tr-warn-border: rgba(245, 158, 11, 0.34);

  --gaip-tr-danger: #991b1b;
  --gaip-tr-danger-bg: rgba(239, 68, 68, 0.12);
  --gaip-tr-danger-border: rgba(239, 68, 68, 0.32);

  --gaip-tr-neutral: #334155;
  --gaip-tr-neutral-bg: rgba(100, 116, 139, 0.12);
  --gaip-tr-neutral-border: rgba(100, 116, 139, 0.28);

  --gaip-tr-shimmer-a: rgba(15, 23, 42, 0.06);
  --gaip-tr-shimmer-b: rgba(15, 23, 42, 0.12);
  --gaip-tr-modal-backdrop: rgba(15, 23, 42, 0.45);
  --gaip-tr-modal-shadow: 0 18px 48px rgba(15, 23, 42, 0.22);
  --gaip-tr-select-chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 16 16' fill='none'%3E%3Cpath d='M4 6l4 4 4-4' stroke='%23475569' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");

  --gaip-tr-radius: 12px;
  --gaip-tr-radius-sm: 8px;
}

body[data-ds-dark-theme],
html[data-sg-style-dark],
.dark,
body[data-ds-dark-theme] .gaip-tr-root,
html[data-sg-style-dark] .gaip-tr-root,
.dark .gaip-tr-root,
body[data-ds-dark-theme] .gaip-tr-card,
html[data-sg-style-dark] .gaip-tr-card,
.dark .gaip-tr-card {
  --gaip-tr-surface: rgba(255, 255, 255, 0.04);
  --gaip-tr-surface-elevated: #23211e;
  --gaip-tr-surface-hover: rgba(255, 255, 255, 0.07);
  --gaip-tr-control-bg: #262420;
  --gaip-tr-control-hover: #2f2c27;
  --gaip-tr-option-bg: #262420;
  --gaip-tr-option-fg: #f8fafc;
  --gaip-tr-border: rgba(255, 255, 255, 0.14);
  --gaip-tr-border-strong: rgba(255, 255, 255, 0.25);
  --gaip-tr-muted: rgba(255, 252, 245, 0.68);
  --gaip-tr-accent: #93c5fd;
  --gaip-tr-accent-solid: #2563eb;
  --gaip-tr-accent-hover: #3b82f6;
  --gaip-tr-accent-bg: rgba(96, 165, 250, 0.16);
  --gaip-tr-accent-border: rgba(96, 165, 250, 0.36);
  --gaip-tr-focus-ring: rgba(96, 165, 250, 0.34);

  --gaip-tr-ok: #34d399;
  --gaip-tr-ok-bg: rgba(16, 185, 129, 0.16);
  --gaip-tr-ok-border: rgba(52, 211, 153, 0.36);

  --gaip-tr-warn: #fbbf24;
  --gaip-tr-warn-bg: rgba(245, 158, 11, 0.18);
  --gaip-tr-warn-border: rgba(251, 191, 36, 0.38);

  --gaip-tr-danger: #fca5a5;
  --gaip-tr-danger-bg: rgba(239, 68, 68, 0.18);
  --gaip-tr-danger-border: rgba(248, 113, 113, 0.4);

  --gaip-tr-neutral: #cbd5e1;
  --gaip-tr-neutral-bg: rgba(148, 163, 184, 0.18);
  --gaip-tr-neutral-border: rgba(148, 163, 184, 0.34);

  --gaip-tr-shimmer-a: rgba(255, 255, 255, 0.06);
  --gaip-tr-shimmer-b: rgba(255, 255, 255, 0.13);
  --gaip-tr-modal-backdrop: rgba(0, 0, 0, 0.62);
  --gaip-tr-modal-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
  --gaip-tr-select-chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 16 16' fill='none'%3E%3Cpath d='M4 6l4 4 4-4' stroke='%23d4d4d8' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
}

.gaip-tr-root {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  color: var(--gaip-tr-fg);
  background: var(--gaip-tr-bg);
  font-size: 13px;
  line-height: 1.5;
  padding: 16px 24px 36px calc(max(24px, var(--dsh-frame-leading-clearance, 24px)));
}

.gaip-tr-root *,
.gaip-tr-root *::before,
.gaip-tr-root *::after,
.gaip-tr-card *,
.gaip-tr-card *::before,
.gaip-tr-card *::after {
  box-sizing: border-box;
}

.gaip-tr-container {
  max-width: 1340px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Header */
.gaip-tr-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.gaip-tr-title-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.gaip-tr-title {
  margin: 0;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.015em;
  line-height: 1.25;
}

.gaip-tr-subtitle {
  margin: 0;
  font-size: 12.5px;
  color: var(--gaip-tr-muted);
}

.gaip-tr-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* Tabs */
.gaip-tr-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  border-bottom: 1px solid var(--gaip-tr-border);
  overflow-x: auto;
  scrollbar-width: none;
}

.gaip-tr-tabs::-webkit-scrollbar {
  display: none;
}

.gaip-tr-tab {
  position: relative;
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gaip-tr-muted);
  font-size: 13px;
  font-weight: 550;
  padding: 10px 14px;
  cursor: pointer;
  white-space: nowrap;
  border-bottom: 2px solid transparent;
  transition: color 180ms var(--gaip-tr-ease), border-color 180ms var(--gaip-tr-ease);
}

.gaip-tr-tab:hover {
  color: var(--gaip-tr-fg);
}

.gaip-tr-tab[data-active='true'] {
  color: var(--gaip-tr-accent);
  border-bottom-color: var(--gaip-tr-accent-solid);
}

/* Animations */
@keyframes gaip-tr-fade-slide {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes gaip-tr-shimmer {
  0% {
    background-position: -200% 0;
  }
  100% {
    background-position: 200% 0;
  }
}

@keyframes gaip-tr-spin {
  to {
    transform: rotate(360deg);
  }
}

.gaip-tr-panel-anim {
  animation: gaip-tr-fade-slide 220ms var(--gaip-tr-ease) backwards;
}

.gaip-tr-spinner {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: gaip-tr-spin 700ms linear infinite;
  flex-shrink: 0;
}

.gaip-tr-skeleton {
  border-radius: 6px;
  background: linear-gradient(
    90deg,
    var(--gaip-tr-shimmer-a) 25%,
    var(--gaip-tr-shimmer-b) 50%,
    var(--gaip-tr-shimmer-a) 75%
  );
  background-size: 200% 100%;
  animation: gaip-tr-shimmer 1.4s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .gaip-tr-panel-anim,
  .gaip-tr-skeleton,
  .gaip-tr-spinner {
    animation: none;
  }
}

/* Badges */
.gaip-tr-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 550;
  line-height: 1.45;
  border: 1px solid var(--gaip-tr-neutral-border);
  background: var(--gaip-tr-neutral-bg);
  color: var(--gaip-tr-neutral);
  white-space: nowrap;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gaip-tr-badge-accent {
  background: var(--gaip-tr-accent-bg);
  color: var(--gaip-tr-accent);
  border-color: var(--gaip-tr-accent-border);
}

.gaip-tr-badge-ok {
  background: var(--gaip-tr-ok-bg);
  color: var(--gaip-tr-ok);
  border-color: var(--gaip-tr-ok-border);
}

.gaip-tr-badge-warn {
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
  border-color: var(--gaip-tr-warn-border);
}

.gaip-tr-badge-danger {
  background: var(--gaip-tr-danger-bg);
  color: var(--gaip-tr-danger);
  border-color: var(--gaip-tr-danger-border);
}

/* Buttons */
.gaip-tr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  color: var(--gaip-tr-fg);
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background 160ms var(--gaip-tr-ease), border-color 160ms var(--gaip-tr-ease), opacity 160ms var(--gaip-tr-ease);
}

.gaip-tr-btn:hover:not(:disabled) {
  background: var(--gaip-tr-control-hover);
  border-color: var(--gaip-tr-border-strong);
}

.gaip-tr-btn:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px var(--gaip-tr-focus-ring);
}

.gaip-tr-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.gaip-tr-btn-primary {
  background: var(--gaip-tr-accent-solid);
  border-color: var(--gaip-tr-accent-solid);
  color: #ffffff;
}

.gaip-tr-btn-primary:hover:not(:disabled) {
  background: var(--gaip-tr-accent-hover);
  border-color: var(--gaip-tr-accent-hover);
}

.gaip-tr-btn-danger {
  color: var(--gaip-tr-danger);
  border-color: var(--gaip-tr-danger-border);
  background: var(--gaip-tr-danger-bg);
}

.gaip-tr-btn-danger:hover:not(:disabled) {
  opacity: 0.88;
}

.gaip-tr-btn-sm {
  padding: 4px 9px;
  font-size: 12px;
}

.gaip-tr-btn-ghost {
  background: transparent;
  border-color: transparent;
}

.gaip-tr-btn-ghost:hover:not(:disabled) {
  background: var(--gaip-tr-surface-hover);
  border-color: transparent;
}

/* Form controls */
.gaip-tr-input,
.gaip-tr-textarea,
.gaip-tr-select {
  width: 100%;
  padding: 7px 10px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  color: var(--gaip-tr-fg);
  font-size: 13px;
  font-family: inherit;
  line-height: 1.45;
  transition: border-color 160ms var(--gaip-tr-ease), box-shadow 160ms var(--gaip-tr-ease);
}

.gaip-tr-input:focus,
.gaip-tr-textarea:focus,
.gaip-tr-select:focus {
  outline: none;
  border-color: var(--gaip-tr-accent-solid);
  box-shadow: 0 0 0 3px var(--gaip-tr-focus-ring);
}

.gaip-tr-textarea {
  resize: vertical;
  min-height: 84px;
}

.gaip-tr-select {
  appearance: none;
  -webkit-appearance: none;
  padding-right: 30px;
  background-image: var(--gaip-tr-select-chevron);
  background-repeat: no-repeat;
  background-position: right 10px center;
  background-size: 14px 14px;
  cursor: pointer;
}

.gaip-tr-select option {
  background: var(--gaip-tr-option-bg);
  color: var(--gaip-tr-option-fg);
}

.gaip-tr-label {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  font-weight: 550;
  color: var(--gaip-tr-muted);
}

.gaip-tr-checkbox {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  cursor: pointer;
  user-select: none;
}

.gaip-tr-checkbox input[type='checkbox'],
.gaip-tr-checkbox input[type='radio'] {
  accent-color: var(--gaip-tr-accent-solid);
  width: 15px;
  height: 15px;
  margin: 0;
  cursor: pointer;
}

/* Toggle switch */
.gaip-tr-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 34px;
  height: 19px;
  border-radius: 999px;
  border: 1px solid var(--gaip-tr-border-strong);
  background: var(--gaip-tr-neutral-bg);
  cursor: pointer;
  padding: 2px;
  transition: background 180ms var(--gaip-tr-ease), border-color 180ms var(--gaip-tr-ease);
  flex-shrink: 0;
}

.gaip-tr-switch[data-checked='true'] {
  background: var(--gaip-tr-accent-solid);
  border-color: var(--gaip-tr-accent-solid);
}

.gaip-tr-switch-thumb {
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 180ms var(--gaip-tr-ease);
  transform: translateX(0);
}

.gaip-tr-switch[data-checked='true'] .gaip-tr-switch-thumb {
  transform: translateX(15px);
}

/* Surfaces & Layout */
.gaip-tr-section {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius);
  background: var(--gaip-tr-surface);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.gaip-tr-section-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.gaip-tr-section-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 650;
}

.gaip-tr-section-desc {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--gaip-tr-muted);
}

.gaip-tr-split {
  display: grid;
  grid-template-columns: 270px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

@media (max-width: 860px) {
  .gaip-tr-split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.gaip-tr-lang-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gaip-tr-lang-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  cursor: pointer;
  text-align: left;
  width: 100%;
  transition: border-color 160ms var(--gaip-tr-ease), background 160ms var(--gaip-tr-ease);
}

.gaip-tr-lang-item:hover {
  background: var(--gaip-tr-control-hover);
  border-color: var(--gaip-tr-border-strong);
}

.gaip-tr-lang-item[data-selected='true'] {
  border-color: var(--gaip-tr-accent-solid);
  background: var(--gaip-tr-accent-bg);
}

.gaip-tr-lang-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gaip-tr-lang-meta {
  display: flex;
  gap: 8px;
  font-size: 11.5px;
  color: var(--gaip-tr-muted);
  flex-wrap: wrap;
}

/* Editable string list & examples */
.gaip-tr-list-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gaip-tr-inline-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.gaip-tr-example-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.7fr) auto;
  gap: 8px;
  align-items: start;
}

@media (max-width: 720px) {
  .gaip-tr-example-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

.gaip-tr-context-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}

.gaip-tr-context-card {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-control-bg);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* Tables */
.gaip-tr-table-wrap {
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-control-bg);
}

.gaip-tr-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.gaip-tr-table th,
.gaip-tr-table td {
  padding: 8px 10px;
  text-align: left;
  border-bottom: 1px solid var(--gaip-tr-border);
  vertical-align: top;
}

.gaip-tr-table th {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--gaip-tr-muted);
  background: var(--gaip-tr-surface);
  white-space: nowrap;
}

.gaip-tr-table tbody tr:last-child td {
  border-bottom: none;
}

.gaip-tr-table tbody tr:hover td {
  background: var(--gaip-tr-surface-hover);
}

/* Toolbar & Filters */
.gaip-tr-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.gaip-tr-toolbar-group {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex-wrap: wrap;
  flex: 1 1 auto;
}

/* Alerts & Banners */
.gaip-tr-banner {
  padding: 10px 14px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  font-size: 12.5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.gaip-tr-banner-ok {
  background: var(--gaip-tr-ok-bg);
  color: var(--gaip-tr-ok);
  border-color: var(--gaip-tr-ok-border);
}

.gaip-tr-banner-warn {
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
  border-color: var(--gaip-tr-warn-border);
}

.gaip-tr-banner-danger {
  background: var(--gaip-tr-danger-bg);
  color: var(--gaip-tr-danger);
  border-color: var(--gaip-tr-danger-border);
}

.gaip-tr-banner-info {
  background: var(--gaip-tr-accent-bg);
  color: var(--gaip-tr-accent);
  border-color: var(--gaip-tr-accent-border);
}

/* Modal */
.gaip-tr-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: var(--gaip-tr-modal-backdrop);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  animation: gaip-tr-fade-slide 160ms var(--gaip-tr-ease);
}

.gaip-tr-modal {
  width: 100%;
  max-width: 560px;
  max-height: 88vh;
  overflow-y: auto;
  border-radius: var(--gaip-tr-radius);
  border: 1px solid var(--gaip-tr-border-strong);
  background: var(--gaip-tr-surface-elevated);
  color: var(--gaip-tr-fg);
  box-shadow: var(--gaip-tr-modal-shadow);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.gaip-tr-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gaip-tr-modal-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 650;
}

.gaip-tr-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--gaip-tr-border);
}

/* Inline Chat Tool Card */
.gaip-tr-card {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius);
  background: var(--gaip-tr-surface);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--gaip-tr-fg);
  max-width: 100%;
  overflow: hidden;
}

.gaip-tr-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-card-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.gaip-tr-card-compliance {
  padding: 8px 10px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-ok-border);
  background: var(--gaip-tr-ok-bg);
  color: var(--gaip-tr-ok);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gaip-tr-card-compliance[data-status='warn'] {
  border-color: var(--gaip-tr-warn-border);
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
}

.gaip-tr-card-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-card-preview {
  padding: 10px 12px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 280px;
  overflow-y: auto;
  font-size: 12.5px;
  line-height: 1.55;
}

.gaip-tr-recovery-box {
  padding: 9px 11px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-warn-border);
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gaip-tr-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--gaip-tr-muted);
}

.gaip-tr-muted {
  color: var(--gaip-tr-muted);
  font-size: 12px;
}
`

/**
 * Inject the scoped `.gaip-tr-*` stylesheet into `document.head`
 * and return a cleanup disposer for `ctx.effect`.
 */
export function mountTranslationStyles(): () => void {
  if (typeof document === 'undefined') {
    return () => {}
  }
  const existing = document.getElementById(STYLE_ELEMENT_ID)
  if (existing) {
    existing.textContent = TRANSLATION_CSS
    return () => {
      existing.remove()
    }
  }
  const style = document.createElement('style')
  style.id = STYLE_ELEMENT_ID
  style.textContent = TRANSLATION_CSS
  document.head.appendChild(style)
  return () => {
    style.remove()
  }
}
