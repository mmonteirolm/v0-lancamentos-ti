'use client'

import { Trash2 } from 'lucide-react'
import { CenteredPanel } from './centered-panel'

export function ConfirmRemoveDialog({
  lineNumber,
  onCancel,
  onConfirm,
}: {
  lineNumber: number
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <CenteredPanel
      title="Remover linha"
      size="confirm"
      initialFocusSelector=".confirm-cancel"
      onClose={onCancel}
    >
      <p className="confirm-text">
        Tem certeza que deseja remover a linha {String(lineNumber).padStart(2, '0')}? Os dados preenchidos nela serão apagados.
      </p>
      <div className="confirm-actions">
        <button type="button" className="button button-outline confirm-cancel" onClick={onCancel}>Cancelar</button>
        <button type="button" className="button button-danger" onClick={onConfirm}><Trash2 size={15} aria-hidden="true" /> Remover linha</button>
      </div>
    </CenteredPanel>
  )
}
