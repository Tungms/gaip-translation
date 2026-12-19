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
  --gaip-tr-accent-bg: rgba(37, 99, 235, 0.09);
  --gaip-tr-accent-border: rgba(37, 99, 235, 0.32);
  --gaip-tr-focus-ring: rgba(37, 99, 235, 0.24);

  --gaip-tr-ok: #065f46;
  --gaip-tr-ok-bg: rgba(16, 185, 129, 0.12);
  --gaip-tr-ok-border: rgba(16, 185, 129, 0.32);

  --gaip-tr-warn: #854d0e;
  --gaip-tr-warn-bg: rgba(245, 158, 11, 0.13);
  --gaip-tr-warn-border: rgba(245, 158, 11, 0.38);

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
  --gaip-tr-accent-border: rgba(96, 165, 250, 0.4);
  --gaip-tr-focus-ring: rgba(96, 165, 250, 0.34);

  --gaip-tr-ok: #34d399;
  --gaip-tr-ok-bg: rgba(16, 185, 129, 0.16);
  --gaip-tr-ok-border: rgba(52, 211, 153, 0.36);

  --gaip-tr-warn: #fbbf24;
  --gaip-tr-warn-bg: rgba(245, 158, 11, 0.16);
  --gaip-tr-warn-border: rgba(251, 191, 36, 0.42);

  --gaip-tr-danger: #fca5a5;
  --gaip-tr-danger-bg: rgba(239, 68, 68, 0.18);
  --gaip-tr-danger-border: rgba(248, 113, 113, 0.4);

  --gaip-tr-neutral: #cbd5e1;
  --gaip-tr-neutral-bg: rgba(148, 163, 184, 0.18);
  --gaip-tr-neutral-border: rgba(148, 163, 184, 0.34);

  --gaip-tr-shimmer-a: rgba(255, 255, 255, 0.06);
  --gaip-tr-shimmer-b: rgba(255, 255, 255, 0.13);
  --gaip-tr-modal-backdrop: rgba(0, 0, 0, 0.64);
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
  padding: 16px 24px 32px calc(max(24px, var(--dsh-frame-leading-clearance, 24px)));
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
  max-width: 1360px;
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

.gaip-tr-nav { display: flex; gap: 4px; border-bottom: 1px solid var(--gaip-tr-border); overflow-x: auto; }
.gaip-tr-nav-item { appearance: none; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--gaip-tr-muted); padding: 10px 12px; font: inherit; font-weight: 600; white-space: nowrap; cursor: pointer; }
.gaip-tr-nav-item[aria-current] { color: var(--gaip-tr-fg); border-bottom-color: currentColor; }
.gaip-tr-nav-item:focus-visible, .gaip-tr-guidance summary:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
.gaip-tr-import-disclosure > summary { cursor: pointer; width: fit-content; padding: 8px 14px; border: 1px solid var(--gaip-tr-accent-border); border-radius: var(--gaip-tr-radius-sm); background: var(--gaip-tr-accent-bg); color: var(--gaip-tr-accent); font-weight: 500; }
.gaip-tr-import-disclosure > summary:focus-visible { outline: 2px solid var(--gaip-tr-accent); outline-offset: 2px; }
.gaip-tr-import-disclosure[open] > summary { margin-bottom: 12px; }
.gaip-tr-library-title { margin: 0 0 12px; font-size: 16px; font-weight: 500; }
.gaip-tr-integration-heading { display: flex; justify-content: space-between; align-items: start; flex-wrap: wrap; gap: 12px; }
.gaip-tr-integration-heading h2 { margin: 0; font-size: 16px; }
.gaip-tr-status { border: 1px solid var(--gaip-tr-border); border-radius: 999px; padding: 4px 10px; font-size: 12px; }
.gaip-tr-guidance { border-top: 1px solid var(--gaip-tr-border); padding-top: 14px; }
.gaip-tr-guidance summary { cursor: pointer; font-weight: 600; }
.gaip-tr-guidance li { margin: 8px 0; }
/* Animations */
@keyframes gaip-tr-fade-slide {
  from {
    opacity: 0;
    transform: translateY(6px);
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
  animation: gaip-tr-fade-slide 200ms var(--gaip-tr-ease) backwards;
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
  padding: 5px 10px;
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

/* Inputs & Selects (high contrast in both Light and Dark Mode) */
.gaip-tr-input,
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
.gaip-tr-select:focus {
  outline: none;
  border-color: var(--gaip-tr-accent-solid);
  box-shadow: 0 0 0 3px var(--gaip-tr-focus-ring);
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

.gaip-tr-select-compact {
  width: auto;
  min-width: 132px;
  padding-top: 6px;
  padding-bottom: 6px;
  font-size: 12.5px;
}

.gaip-tr-select option {
  background: var(--gaip-tr-option-bg);
  color: var(--gaip-tr-option-fg);
}

/* Toggle Switch */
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

.gaip-tr-switch:disabled {
  opacity: 0.6;
  cursor: wait;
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

/* Sections */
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

/* Dropzone */
.gaip-tr-dropzone {
  border: 1.5px dashed var(--gaip-tr-border-strong);
  border-radius: var(--gaip-tr-radius);
  background: var(--gaip-tr-control-bg);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  cursor: pointer;
  transition: border-color 180ms var(--gaip-tr-ease), background 180ms var(--gaip-tr-ease), box-shadow 180ms var(--gaip-tr-ease);
}

.gaip-tr-dropzone:hover {
  border-color: var(--gaip-tr-accent-solid);
  background: var(--gaip-tr-control-hover);
}

.gaip-tr-dropzone[data-dragging='true'] {
  border-color: var(--gaip-tr-accent-solid);
  background: var(--gaip-tr-accent-bg);
  box-shadow: 0 0 0 3px var(--gaip-tr-focus-ring);
}

.gaip-tr-dropzone[data-has-file='true'] {
  border-style: solid;
  border-color: var(--gaip-tr-accent-border);
  cursor: default;
}

.gaip-tr-dropzone-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.gaip-tr-dropzone-icon {
  color: var(--gaip-tr-accent);
  flex-shrink: 0;
}

.gaip-tr-dropzone-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 260px;
  min-width: 0;
}

.gaip-tr-dropzone-picked {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.gaip-tr-file-name {
  font-size: 13.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 440px;
}

.gaip-tr-upload-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 12px;
  border-top: 1px solid var(--gaip-tr-border);
}

.gaip-tr-lang-pair-picker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-arrow {
  color: var(--gaip-tr-muted);
  font-weight: 600;
}

/* Segmented Pill */
.gaip-tr-segmented {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-surface);
  gap: 2px;
}

.gaip-tr-segmented-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--gaip-tr-muted);
  font-size: 12px;
  font-weight: 550;
  padding: 5px 11px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 150ms var(--gaip-tr-ease), color 150ms var(--gaip-tr-ease);
}

.gaip-tr-segmented-btn:hover {
  color: var(--gaip-tr-fg);
}

.gaip-tr-segmented-btn[data-active='true'] {
  background: var(--gaip-tr-accent-solid);
  color: #ffffff;
}

/* Google Docs Sub-row */
.gaip-tr-gdocs-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* List Toolbar & Chips */
.gaip-tr-list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.gaip-tr-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.gaip-tr-chip {
  appearance: none;
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  color: var(--gaip-tr-muted);
  border-radius: 999px;
  padding: 4px 11px;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background 150ms var(--gaip-tr-ease), border-color 150ms var(--gaip-tr-ease), color 150ms var(--gaip-tr-ease);
}

.gaip-tr-chip:hover {
  border-color: var(--gaip-tr-border-strong);
  color: var(--gaip-tr-fg);
}

.gaip-tr-chip[data-active='true'] {
  background: var(--gaip-tr-accent-bg);
  border-color: var(--gaip-tr-accent-border);
  color: var(--gaip-tr-accent);
}

.gaip-tr-search-box {
  width: 260px;
  max-width: 100%;
  flex: 0 1 260px;
}

/* Document Cards */
.gaip-tr-doc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gaip-tr-doc-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 13px 15px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-control-bg);
  transition: border-color 160ms var(--gaip-tr-ease), opacity 160ms var(--gaip-tr-ease);
}

.gaip-tr-doc-card:hover {
  border-color: var(--gaip-tr-border-strong);
}

.gaip-tr-doc-card[data-enabled='false'] {
  opacity: 0.68;
}

.gaip-tr-doc-main {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1 1 380px;
}

.gaip-tr-doc-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-doc-title {
  font-size: 13.5px;
  font-weight: 600;
  word-break: break-word;
}

.gaip-tr-doc-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--gaip-tr-muted);
  padding-left: 42px;
  overflow-wrap: anywhere;
}

.gaip-tr-doc-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
  max-width: 100%;
}

.gaip-tr-inline-confirm {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-danger-border);
  background: var(--gaip-tr-danger-bg);
}

.gaip-tr-empty {
  padding: 22px 14px;
  text-align: center;
  color: var(--gaip-tr-muted);
  font-size: 13px;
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

/* Tables (DocViewerModal) */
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
  font-size: 12px;
}

.gaip-tr-table th,
.gaip-tr-table td {
  padding: 7px 9px;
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

/* DocViewerModal */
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

.gaip-tr-viewer-modal {
  width: 100%;
  max-width: 1040px;
  height: 86vh;
  border-radius: var(--gaip-tr-radius);
  border: 1px solid var(--gaip-tr-border-strong);
  background: var(--gaip-tr-surface-elevated);
  color: var(--gaip-tr-fg);
  box-shadow: var(--gaip-tr-modal-shadow);
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

.gaip-tr-viewer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.gaip-tr-modal-title {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
}

.gaip-tr-viewer-search {
  flex-shrink: 0;
}

.gaip-tr-viewer-body {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 14px;
  min-height: 0;
  flex: 1 1 auto;
  overflow: hidden;
}

@media (max-width: 780px) {
  .gaip-tr-viewer-body {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, auto) minmax(0, 1fr);
  }
  .gaip-tr-viewer-toc {
    max-height: 150px;
  }
}

.gaip-tr-viewer-toc {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-surface);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}

.gaip-tr-viewer-toc-title {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--gaip-tr-muted);
  padding: 2px 6px 4px;
}

.gaip-tr-toc-item {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--gaip-tr-fg);
  border-radius: 6px;
  padding: 6px 8px;
  text-align: left;
  font-size: 12px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  transition: background 140ms var(--gaip-tr-ease), border-color 140ms var(--gaip-tr-ease);
}

.gaip-tr-toc-item:hover {
  background: var(--gaip-tr-surface-hover);
}

.gaip-tr-toc-item[data-active='true'] {
  background: var(--gaip-tr-accent-bg);
  border-color: var(--gaip-tr-accent-border);
  color: var(--gaip-tr-accent);
  font-weight: 600;
}

.gaip-tr-toc-heading {
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: normal;
}
.gaip-tr-toc-item { flex: 0 0 auto; flex-wrap: wrap; align-items: flex-start; }
.gaip-tr-viewer-toc-title { flex: 0 0 auto; }
.gaip-tr-viewer-header { max-height: 30%; overflow-y: auto; }
.gaip-tr-toc-item .gaip-tr-badge { flex: 0 1 auto; max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
.gaip-tr-modal-title, .gaip-tr-viewer-header .gaip-tr-muted { overflow-wrap: anywhere; min-width: 0; }
.gaip-tr-viewer-header { min-width: 0; }
.gaip-tr-viewer-header > button { flex-shrink: 0; }

.gaip-tr-viewer-content {
  border: 1px solid var(--gaip-tr-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-control-bg);
  padding: 14px 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.gaip-tr-viewer-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--gaip-tr-border);
}

.gaip-tr-viewer-section:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.gaip-tr-viewer-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-viewer-section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}

.gaip-tr-md {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.55;
}

.gaip-tr-md-heading {
  margin: 4px 0 0;
  font-size: 13px;
  font-weight: 600;
}

.gaip-tr-md-p {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.gaip-tr-md-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 3px;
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

.gaip-tr-applied-docs {
  display: flex;
  align-items: center;
  gap: 8px;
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

.gaip-tr-notes-box {
  padding: 9px 11px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-warn-border);
  background: var(--gaip-tr-warn-bg);
  color: var(--gaip-tr-warn);
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gaip-tr-notes-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-notes-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 3px;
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

.gaip-tr-muted {
  color: var(--gaip-tr-muted);
  font-size: 12px;
}

/* Turn-tail prominent download bar (outside collapsed tool accordion) */
.gaip-tr-download-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  margin-bottom: 4px;
}

.gaip-tr-download-bar-item {
  border: 1px solid var(--gaip-tr-accent-border);
  border-radius: var(--gaip-tr-radius-sm);
  background: var(--gaip-tr-surface);
  color: var(--gaip-tr-fg);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: inherit;
  animation: gaip-tr-fade-slide 160ms var(--gaip-tr-ease);
}

.gaip-tr-download-bar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.gaip-tr-download-bar-info {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1 1 220px;
}

.gaip-tr-download-bar-icon {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--gaip-tr-accent-bg);
  color: var(--gaip-tr-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.gaip-tr-download-bar-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.gaip-tr-download-bar-filename {
  font-size: 13px;
  font-weight: 600;
  color: var(--gaip-tr-fg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gaip-tr-download-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.gaip-tr-dropzone-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.gaip-tr-autodetect-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 550;
  color: var(--gaip-tr-fg);
  cursor: pointer;
  user-select: none;
  padding: 4px 8px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-surface);
}

.gaip-tr-autodetect-label input[type='checkbox'] {
  accent-color: var(--gaip-tr-accent-solid);
  cursor: pointer;
}

.gaip-tr-file-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  max-height: 84px;
  overflow-y: auto;
}

.gaip-tr-doc-edit-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 10px;
  margin-top: 6px;
  border-top: 1px solid var(--gaip-tr-border);
}

.gaip-tr-rule-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gaip-tr-rule-list-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 10px;
  border-radius: var(--gaip-tr-radius-sm);
  border: 1px solid var(--gaip-tr-border);
  background: var(--gaip-tr-surface);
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
