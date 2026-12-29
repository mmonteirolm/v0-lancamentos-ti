'use client'

import { useRef } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { createChecklistItem, evaluateChecklist, type ChecklistItem } from '@/lib/extras'
import { CenteredPanel, PanelLockButton } from './centered-panel'

export function ChecklistPanel({
  items,
  locked,
  onToggleLock,
  onChange,
  supplierNames,
  onClose,
}: {
  items: ChecklistItem[]
  locked: boolean
  onToggleLock: () => void
  onChange: (items: ChecklistItem[]) => void
  supplierNames: string[]
  onClose: () => void
}) {
  const evaluation = evaluateChecklist(items, supplierNames)
  const frameRef = useRef<HTMLDivElement>(null)

  function addItem() {
    onChange([...items, createChecklistItem()])
    requestAnimationFrame(() => {
      const frame = frameRef.current
      if (frame) frame.scrollTop = frame.scrollHeight
    })
  }

  function updateItem(id: string, supplier: string) {
    onChange(items.map((item) => item.id === id ? { ...item, supplier } : item))
  }

  function removeItem(id: string) {
    onChange(items.filter((entry) => entry.id !== id))
  }

  const plural = evaluation.missing === 1 ? 'fornecedor ainda não lançado' : 'fornecedores ainda não lançados'

  return (
    <CenteredPanel
      title="Checklist"
      subtitle="Fornecedores cadastrados por você neste checklist. O status considera apenas o mês selecionado."
      size="wide"
      onClose={onClose}
      headerAction={<PanelLockButton locked={locked} onToggle={onToggleLock} />}
    >
      <div ref={frameRef} className="panel-table-frame checklist-table-frame">
        <table className="panel-table checklist-table">
          <colgroup>
            <col />
            <col className="col-checklist-status" />
          </colgroup>
          <thead>
            <tr>
              <th>FORNECEDOR</th>
              <th className="center">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {evaluation.rows.map((item) => {
              const hasName = item.supplier.trim().length > 0
              return (
                <tr key={item.id} className={hasName ? (item.done ? 'row-ok' : 'row-pend') : undefined}>
                  <td className="supplier-name-cell panel-supplier-cell">
                    <input
                      className="cell-input supplier-name-input panel-input"
                      aria-label="Fornecedor"
                      value={item.supplier}
                      onChange={(event) => updateItem(item.id, event.target.value)}
                      placeholder="Nome do fornecedor"
                      maxLength={140}
                      autoComplete="off"
                      readOnly={locked}
                    />
                    {!locked && (
                      <button
                        type="button"
                        className="row-delete supplier-delete panel-delete"
                        aria-label={`Remover ${item.supplier.trim() || 'fornecedor'}`}
                        title="Remover fornecedor"
                        onClick={() => removeItem(item.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                  <td>
                    <div className="panel-status-cell">
                      {hasName
                        ? <span className={`status-badge ${item.done ? 'ok' : 'pend'}`}>{item.done ? 'Lançado' : 'Não Lançado'}</span>
                        : <span className="muted">—</span>}
                    </div>
                  </td>
                </tr>
              )
            })}
            {items.length === 0 && (
              <tr>
                <td colSpan={2} className="empty-row">
                  {locked ? 'Nenhum fornecedor no checklist. Desbloqueie para adicionar.' : 'Nenhum fornecedor no checklist. Use “Adicionar fornecedor”.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="panel-footer">
        {!locked && (
          <button type="button" className="button button-outline" onClick={addItem}>
            <Plus size={15} /> Adicionar fornecedor
          </button>
        )}
        {evaluation.total === 0
          ? <span className="panel-hint">{locked ? 'Checklist travado. Desbloqueie para cadastrar fornecedores.' : 'Cadastre fornecedores para acompanhar o mês.'}</span>
          : evaluation.missing > 0
            ? <span className="panel-hint panel-hint-missing">{evaluation.missing} {plural}</span>
            : <span className="panel-hint panel-hint-done">Todos os fornecedores foram lançados neste mês.</span>}
      </div>
    </CenteredPanel>
  )
}
