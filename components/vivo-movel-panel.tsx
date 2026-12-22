'use client'

import { Plus, Trash2 } from 'lucide-react'
import { digits } from '@/lib/cnpj'
import { createVivoRow, formatBrl, formatBrlInput, isVivoRowValid, parseBrl, type VivoRow } from '@/lib/extras'
import { CenteredPanel } from './centered-panel'

export function VivoMovelPanel({
  rows,
  onChange,
  onClose,
}: {
  rows: VivoRow[]
  onChange: (rows: VivoRow[]) => void
  onClose: () => void
}) {
  const validRows = rows.filter(isVivoRowValid)
  const validTotal = validRows.reduce((sum, row) => sum + parseBrl(row.value), 0)

  function updateRow(id: string, patch: Partial<VivoRow>) {
    onChange(rows.map((row) => row.id === id ? { ...row, ...patch } : row))
  }

  function removeRow(id: string) {
    onChange(rows.filter((row) => row.id !== id))
  }

  return (
    <CenteredPanel
      title="VIVO MOVEL DADOS"
      subtitle="Informe valor e pedido para validar cada linha."
      onClose={onClose}
    >
      <div className="panel-table-frame">
        <table className="panel-table vivo-table">
          <colgroup>
            <col className="col-vivo-valor" />
            <col className="col-vivo-pedido" />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>VALOR</th>
              <th>PEDIDO</th>
              <th className="center">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const valid = isVivoRowValid(row)
              return (
                <tr key={row.id}>
                  <td>
                    <input
                      className="cell-input currency-input panel-input"
                      aria-label="Valor em reais"
                      inputMode="decimal"
                      value={row.value}
                      onChange={(event) => updateRow(row.id, { value: event.target.value })}
                      onBlur={() => updateRow(row.id, { value: formatBrlInput(row.value) })}
                      placeholder="0,00"
                      maxLength={14}
                    />
                  </td>
                  <td>
                    <input
                      className="cell-input date-input panel-input"
                      aria-label="Número do pedido"
                      inputMode="numeric"
                      value={row.order}
                      onChange={(event) => updateRow(row.id, { order: digits(event.target.value).slice(0, 5) })}
                      placeholder="00000"
                    />
                  </td>
                  <td>
                    <div className="panel-status-cell">
                      <span className={`status-badge ${valid ? 'ok' : 'pend'}`}>{valid ? 'OK' : 'PEND'}</span>
                      <button
                        type="button"
                        className="row-delete panel-delete"
                        aria-label="Remover linha"
                        title="Remover linha"
                        onClick={() => removeRow(row.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="empty-row">Nenhuma linha. Use “Adicionar linha”.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="panel-footer">
        <button type="button" className="button button-outline" onClick={() => onChange([...rows, createVivoRow()])}>
          <Plus size={15} /> Adicionar linha
        </button>
        <span className="panel-hint">
          {validRows.length} de {rows.length} validados
          {validTotal > 0 ? ` · ${formatBrl(validTotal)}` : ''}
        </span>
      </div>
    </CenteredPanel>
  )
}
