'use client'

import { useRef, useState, type ChangeEvent } from 'react'
import { Download, Upload } from 'lucide-react'
import { createBackup, restoreBackup } from '@/lib/backup'
import { CenteredPanel } from './centered-panel'

type Status = { kind: 'success' | 'error'; text: string }

export function BackupPanel({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleExport() {
    setBusy(true)
    setStatus(null)
    try {
      const backup = await createBackup()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `lancamentos-ti-backup-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      URL.revokeObjectURL(url)
      const monthCount = backup.months.length
      setStatus({
        kind: 'success',
        text: `Backup gerado com ${monthCount} ${monthCount === 1 ? 'mês' : 'meses'} de lançamentos. Guarde o arquivo na pasta do projeto.`,
      })
    } catch {
      setStatus({ kind: 'error', text: 'Não foi possível gerar o backup.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    setStatus(null)
    try {
      const parsed: unknown = JSON.parse(await file.text())
      const result = await restoreBackup(parsed)
      setStatus({
        kind: 'success',
        text: `Backup restaurado: ${result.months} ${result.months === 1 ? 'mês' : 'meses'}, ${result.suppliers} ${result.suppliers === 1 ? 'fornecedor' : 'fornecedores'}. Recarregando…`,
      })
      window.setTimeout(() => window.location.reload(), 700)
    } catch {
      setStatus({ kind: 'error', text: 'Não foi possível restaurar. Escolha um arquivo de backup gerado por este projeto.' })
      setBusy(false)
    }
  }

  return (
    <CenteredPanel
      title="Backup dos dados"
      subtitle="Os dados ficam salvos neste navegador. Use o backup para guardar uma cópia em arquivo ou levar os lançamentos para outro computador."
      onClose={onClose}
    >
      <div className="backup-actions">
        <button type="button" className="button button-outline backup-action" onClick={handleExport} disabled={busy}>
          <Download size={16} aria-hidden="true" />
          <span className="backup-action-label">
            <strong>Baixar backup (.json)</strong>
            <span>Um arquivo com todos os meses, fornecedores, Vivo Movel e checklist.</span>
          </span>
        </button>
        <button type="button" className="button button-outline backup-action" onClick={() => fileInputRef.current?.click()} disabled={busy}>
          <Upload size={16} aria-hidden="true" />
          <span className="backup-action-label">
            <strong>Restaurar backup</strong>
            <span>Substitui os dados salvos neste navegador pelos dados do arquivo.</span>
          </span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={handleImport}
          aria-label="Arquivo de backup"
        />
      </div>
      {status && <p className={`backup-status ${status.kind}`} role="status">{status.text}</p>}
    </CenteredPanel>
  )
}
