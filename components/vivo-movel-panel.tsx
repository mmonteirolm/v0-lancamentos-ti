'use client'

import { useId } from 'react'
import { digits } from '@/lib/cnpj'
import {
  formatBrl,
  formatBrlInput,
  isVivoRowValid,
  parseBrl,
  vivoRowLabel,
  VIVO_ROW_COUNT,
  type VivoData,
  type VivoRow,
} from '@/lib/extras'
import { CenteredPanel } from './centered-panel'

export function VivoMovelPanel({
  data,
  onChange,
  onClose,
}: {
  data: VivoData
  onChange: (data: VivoData) => void
  onClose: () => void
}) {
  const noteInputId = useId()
  const validRows = data.rows.filter(isVivoRowValid)
  const enteredTotal = data.rows.reduce((sum, row) => sum + parseBrl(row.value), 0)
  const noteTotal = parseBrl(data.noteValue)
  const missing = Math.max(noteTotal - enteredTotal, 0)
  const exceeded = Math.max(enteredTotal - noteTotal, 0)

  let runningTotal = 0
  const rowOverNote = data.rows.map((row) => {
    const value = parseBrl(row.value)
    runningTotal += value
    return noteTotal > 0 && value > 0 && runningTotal > noteTotal
  })

  function updateRow(id: string, patch: Partial<VivoRow>) {
    onChange({ ...data, rows: data.rows.map((row) => row.id === id ? { ...row, ...patch } : row) })
  }

  return (
    <CenteredPanel
      title="VIVO MOVEL DADOS"
      subtitle="Informe o valor da nota e distribua entre as 5 linhas do mês. A soma das linhas não pode passar o valor da nota."
      onClose={onClose}
    >
      <div className="vivo-note-field">
        <label htmlFor={noteInputId}>Valor da Nota</label>
        <div className="currency-wrap vivo-note-input">
          <span className="currency-prefix" aria-hidden="true">R$</span>
          <input
            id={noteInputId}
            className="cell-input currency-input"
            inputMode="decimal"
            value={data.noteValue}
            onChange={(event) => onChange({ ...data, noteValue: event.target.value })}
            onBlur={() => onChange({ ...data, noteValue: formatBrlInput(data.noteValue) })}
            placeholder="0,00"
            maxLength={14}
          />
        </div>
      </div>

      <div className="panel-table-frame">
        <table className="panel-table vivo-table">
          <colgroup>
            <col className="col-vivo-line" />
            <col className="col-vivo-valor" />
            <col className="col-vivo-pedido" />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>LINHA</th>
              <th>VALOR</th>
              <th>PEDIDO</th>
              <th className="center">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, index) => {
              const valid = isVivoRowValid(row)
              const over = rowOverNote[index]
              const label = vivoRowLabel(index)
              return (
                <tr key={row.id} className={over ? 'row-over' : undefined}>
                  <td className="vivo-line-label">{label}</td>
                  <td>
                    <div className="currency-wrap">
                      <span className="currency-prefix" aria-hidden="true">R$</span>
                      <input
                        className={`cell-input currency-input panel-input ${over ? 'is-over' : ''}`}
                        aria-label={`Valor em reais da linha ${label}`}
                        aria-invalid={over || undefined}
                        title={over ? 'Este valor passa do valor da nota' : undefined}
                        inputMode="decimal"
                        value={row.value}
                        onChange={(event) => updateRow(row.id, { value: event.target.value })}
                        onBlur={() => updateRow(row.id, { value: formatBrlInput(row.value) })}
                        placeholder="0,00"
                        maxLength={14}
                      />
                    </div>
                  </td>
                  <td>
                    <input
                      className="cell-input date-input panel-input"
                      aria-label={`Número do pedido da linha ${label}`}
                      inputMode="numeric"
                      value={row.order}
                      onChange={(event) => updateRow(row.id, { order: digits(event.target.value).slice(0, 5) })}
                      placeholder="00000"
                    />
                  </td>
                  <td>
                    <div className="panel-status-cell">
                      {over
                        ? <span className="status-badge over" title="A soma das linhas passou do valor da nota">EXCEDE</span>
                        : <span className={`status-badge ${valid ? 'ok' : 'pend'}`}>{valid ? 'OK' : 'PEND'}</span>}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="vivo-totals" aria-live="polite">
        <span className="vivo-totals-sum">Soma da coluna Valor <strong>{formatBrl(enteredTotal)}</strong></span>
        {noteTotal > 0
          ? (exceeded > 0
              ? <strong className="vivo-totals-over">Passou do valor da nota em {formatBrl(exceeded)}</strong>
              : missing > 0
                ? <strong className="vivo-totals-missing">Faltam {formatBrl(missing)}</strong>
                : <strong className="vivo-totals-complete">Valor da nota completo</strong>)
          : <span className="vivo-totals-idle">Informe o Valor da Nota para acompanhar o restante</span>}
      </div>

      <div className="panel-footer">
        <span className="panel-hint">{validRows.length} de {VIVO_ROW_COUNT} linhas validadas</span>
        <span className="panel-hint">Salvamento automático por mês</span>
      </div>
    </CenteredPanel>
  )
}
