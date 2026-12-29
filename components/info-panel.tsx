'use client'

import { useId } from 'react'
import { Lock, LockOpen, Plus, Trash2 } from 'lucide-react'
import { createInfoRow, type InfoData, type InfoRow, type InfoTableKey } from '@/lib/extras'
import { CenteredPanel } from './centered-panel'

type InfoField = {
  key: 'code' | 'label'
  heading: string
  placeholder: string
}

const PRODUCT_FIELDS: InfoField[] = [
  { key: 'code', heading: 'Código', placeholder: 'Código' },
  { key: 'label', heading: 'Produto', placeholder: 'Produto' },
]

const GENERAL_FIELDS: InfoField[] = [
  { key: 'label', heading: 'Descrição', placeholder: 'Descrição' },
  { key: 'code', heading: 'Código', placeholder: 'Código' },
]

const SERVICE_FIELDS: InfoField[] = [
  { key: 'label', heading: 'Serviços', placeholder: 'Serviço' },
  { key: 'code', heading: 'Código', placeholder: 'Código' },
]

const REMITTANCE_FIELDS: InfoField[] = [
  { key: 'code', heading: 'Código', placeholder: 'Código' },
  { key: 'label', heading: 'Produto', placeholder: 'Produto' },
]

function CodeTable({
  title,
  hint,
  fields,
  rows,
  className,
  locked,
  onChange,
}: {
  title: string
  hint: string
  fields: InfoField[]
  rows: InfoRow[]
  className: string
  locked: boolean
  onChange: (rows: InfoRow[]) => void
}) {
  const titleId = useId()

  function updateRow(id: string, patch: Partial<Pick<InfoRow, 'code' | 'label'>>) {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  return (
    <section className={`info-card ${className}`} aria-labelledby={titleId}>
      <header className="info-card-head">
        <div className="info-card-title">
          <h3 id={titleId}>{title}</h3>
          <p>{hint}</p>
        </div>
        {!locked && (
          <button
            type="button"
            className="button button-outline info-add"
            onClick={() => onChange([...rows, createInfoRow()])}
          >
            <Plus size={14} aria-hidden="true" /> Adicionar
          </button>
        )}
      </header>

      <div className="info-table-scroll">
        <table className="panel-table info-table">
          <colgroup>
            {fields.map((field) => (
              <col key={field.key} className={field.key === 'code' ? 'info-col-code' : 'info-col-label'} />
            ))}
            <col className="info-col-action" />
          </colgroup>
          <thead>
            <tr>
              {fields.map((field) => <th key={field.key} scope="col">{field.heading}</th>)}
              <th scope="col" aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                {fields.map((field) => (
                  <td key={field.key}>
                    <input
                      className={`cell-input info-input ${field.key === 'code' ? 'info-code-input' : ''}`}
                      aria-label={`${field.heading} da linha ${index + 1} de ${title}`}
                      value={row[field.key]}
                      onChange={(event) => updateRow(row.id, { [field.key]: event.target.value })}
                      placeholder={field.placeholder}
                      maxLength={field.key === 'code' ? 48 : 160}
                      autoComplete="off"
                      spellCheck={false}
                      readOnly={locked}
                    />
                  </td>
                ))}
                <td className="info-row-action">
                  {!locked && (
                    <button
                      type="button"
                      className="row-delete info-delete"
                      aria-label={`Remover linha ${index + 1} de ${title}`}
                      title="Remover linha"
                      onClick={() => onChange(rows.filter((item) => item.id !== row.id))}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={fields.length + 1} className="empty-row info-empty">
                  {locked ? 'Nenhum código cadastrado. Desbloqueie para adicionar.' : 'Nenhum código cadastrado. Use “Adicionar”.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function CapexGuide() {
  const titleId = useId()

  return (
    <section className="info-card info-capex" aria-labelledby={titleId}>
      <table className="capex-table">
        <colgroup>
          <col className="capex-col-label" />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th colSpan={2} id={titleId}>CAPEX (Ativos Fixos)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={2} className="capex-intro">
              Para pedidos do TI que não sejam despesas, devemos utilizar TES específicas na criação dos pedidos e utilizar uma descrição específica do TI.
            </td>
          </tr>
          <tr>
            <th scope="row">Serviços:</th>
            <td><span className="capex-code">TES 077</span></td>
          </tr>
          <tr>
            <th scope="row" rowSpan={2}>Danfes:</th>
            <td>C/ ICMS destacado em campo próprio <span className="capex-code">TES 275</span></td>
          </tr>
          <tr>
            <td>S/ ICMS destacado em campo próprio <span className="capex-code">TES 274</span></td>
          </tr>
          <tr>
            <th scope="row">Descrição:</th>
            <td><strong className="capex-description">Investimentos TI</strong></td>
          </tr>
        </tbody>
      </table>
    </section>
  )
}

export function InfoPanel({
  data,
  locked,
  onToggleLock,
  onChange,
  onClose,
}: {
  data: InfoData
  locked: boolean
  onToggleLock: () => void
  onChange: (data: InfoData) => void
  onClose: () => void
}) {
  function updateTable(key: InfoTableKey, rows: InfoRow[]) {
    onChange({ ...data, [key]: rows })
  }

  return (
    <CenteredPanel
      title="Informações"
      subtitle="Códigos do sistema, remessas Selbetti, natureza, serviços e guia de CAPEX. As tabelas editáveis são salvas automaticamente."
      size="full"
      onClose={onClose}
      headerAction={
        <button
          type="button"
          className={`panel-lock ${locked ? 'locked' : ''}`}
          aria-pressed={locked}
          aria-label={locked ? 'Desbloquear alterações' : 'Bloquear alterações'}
          title={locked ? 'Desbloquear alterações' : 'Bloquear alterações'}
          onClick={onToggleLock}
        >
          {locked ? <Lock size={15} aria-hidden="true" /> : <LockOpen size={15} aria-hidden="true" />}
        </button>
      }
    >
      <div className="info-grid">
        <CodeTable
          className="info-products"
          title="Códigos Produtos"
          hint="Cadastro de códigos e produtos"
          fields={PRODUCT_FIELDS}
          rows={data.produtos}
          locked={locked}
          onChange={(rows) => updateTable('produtos', rows)}
        />
        <CodeTable
          className="info-gerais"
          title="Códigos Gerais"
          hint="Códigos de natureza"
          fields={GENERAL_FIELDS}
          rows={data.gerais}
          locked={locked}
          onChange={(rows) => updateTable('gerais', rows)}
        />
        <CodeTable
          className="info-servicos"
          title="Códigos Serviços"
          hint="Cadastro de serviços"
          fields={SERVICE_FIELDS}
          rows={data.servicos}
          locked={locked}
          onChange={(rows) => updateTable('servicos', rows)}
        />
        <CapexGuide />
        <CodeTable
          className="info-remessas"
          title="Códigos Remessas"
          hint="Códigos de remessas da Selbetti"
          fields={REMITTANCE_FIELDS}
          rows={data.remessas}
          locked={locked}
          onChange={(rows) => updateTable('remessas', rows)}
        />
      </div>
    </CenteredPanel>
  )
}
