'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Lock, LockOpen, X } from 'lucide-react'

const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function PanelLockButton({ locked, onToggle }: { locked: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`panel-lock ${locked ? 'locked' : ''}`}
      aria-pressed={locked}
      aria-label={locked ? 'Desbloquear alterações' : 'Bloquear alterações'}
      title={locked ? 'Desbloquear alterações' : 'Bloquear alterações'}
      onClick={onToggle}
    >
      {locked ? <Lock size={15} aria-hidden="true" /> : <LockOpen size={15} aria-hidden="true" />}
    </button>
  )
}

export function CenteredPanel({
  title,
  subtitle,
  size = 'compact',
  initialFocusSelector,
  headerAction,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  size?: 'compact' | 'wide' | 'confirm' | 'full'
  initialFocusSelector?: string
  headerAction?: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const panelRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const initialFocus = initialFocusSelector ? panelRef.current?.querySelector<HTMLElement>(initialFocusSelector) : null
    ;(initialFocus ?? closeRef.current)?.focus({ preventScroll: true })

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((element) => element.getClientRects().length > 0)
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      if (previousFocus && document.contains(previousFocus)) previousFocus.focus()
    }
  }, [initialFocusSelector, onClose])

  return (
    <div className="panel-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section
        ref={panelRef}
        className={`centered-panel panel-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="panel-header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <div className="panel-header-actions">
            {headerAction}
            <button ref={closeRef} type="button" className="panel-close" aria-label="Fechar painel" title="Fechar" onClick={onClose}>
              <X size={17} />
            </button>
          </div>
        </header>
        <div className="panel-body">{children}</div>
      </section>
    </div>
  )
}
