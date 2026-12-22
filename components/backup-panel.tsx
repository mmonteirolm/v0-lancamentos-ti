'use client'

import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Download, FileJson, Link2, RefreshCw, Unlink, Upload } from 'lucide-react'
import { createBackup, restoreBackup } from '@/lib/backup'
import {
  authorizeFileSync,
  getFileSyncState,
  initFileSync,
  linkBackupFile,
  restoreFromLinkedFile,
  subscribeFileSync,
  syncNow,
  unlinkBackupFile,
  type FileSyncState,
} from '@/lib/file-sync'
import { CenteredPanel } from './centered-panel'

type Status = { kind: 'success' | 'error'; text: string }

function timeLabel(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function syncDescription(state: FileSyncState) {
  switch (state.status) {
    case 'syncing':
      return 'Gravando alterações no arquivo…'
    case 'synced':
      return state.lastSyncedAt
        ? `Alterações gravadas automaticamente. Última gravação às ${timeLabel(state.lastSyncedAt)}.`
        : 'Alterações gravadas automaticamente no arquivo.'
    case 'ready':
      return 'Arquivo vinculado. As próximas alterações serão gravadas nele automaticamente.'
    case 'needs-permission':
      return state.message ?? 'O navegador precisa da sua permissão para gravar no arquivo.'
    case 'error':
      return state.message ?? 'Falha ao gravar no arquivo vinculado.'
    default:
      return ''
  }
}

export function BackupPanel({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  const [syncState, setSyncState] = useState<FileSyncState>(() => getFileSyncState())
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const unsubscribe = subscribeFileSync(() => setSyncState(getFileSyncState()))
    initFileSync().then(() => setSyncState(getFileSyncState())).catch(() => undefined)
    return unsubscribe
  }, [])

  function reloadSoon() {
    window.setTimeout(() => window.location.reload(), 900)
  }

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
      await syncNow().catch(() => undefined)
      setStatus({
        kind: 'success',
        text: `Backup restaurado: ${result.months} ${result.months === 1 ? 'mês' : 'meses'}, ${result.suppliers} ${result.suppliers === 1 ? 'fornecedor' : 'fornecedores'}. Recarregando…`,
      })
      reloadSoon()
    } catch {
      setStatus({ kind: 'error', text: 'Não foi possível restaurar. Escolha um arquivo de backup gerado por este projeto.' })
      setBusy(false)
    }
  }

  async function handleLink() {
    setBusy(true)
    setStatus(null)
    try {
      const result = await linkBackupFile()
      if (!result.ok) {
        if (result.message) setStatus({ kind: 'error', text: result.message })
        return
      }
      if (result.restored) {
        setStatus({ kind: 'success', text: `${result.message} Recarregando…` })
        reloadSoon()
        return
      }
      setStatus({ kind: 'success', text: result.message })
    } catch {
      setStatus({ kind: 'error', text: 'Não foi possível vincular o arquivo.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleAuthorize() {
    setBusy(true)
    try {
      const granted = await authorizeFileSync()
      if (granted) await syncNow()
    } finally {
      setBusy(false)
    }
  }

  async function handleRestoreLinked() {
    setBusy(true)
    setStatus(null)
    try {
      const result = await restoreFromLinkedFile()
      if (!result.ok) {
        setStatus({ kind: 'error', text: result.message })
        setBusy(false)
        return
      }
      setStatus({
        kind: 'success',
        text: `Dados do arquivo vinculado carregados: ${result.result.months} ${result.result.months === 1 ? 'mês' : 'meses'}, ${result.result.suppliers} ${result.result.suppliers === 1 ? 'fornecedor' : 'fornecedores'}. Recarregando…`,
      })
      reloadSoon()
    } catch {
      setStatus({ kind: 'error', text: 'Não foi possível ler o arquivo vinculado.' })
      setBusy(false)
    }
  }

  async function handleUnlink() {
    setBusy(true)
    setStatus(null)
    try {
      await unlinkBackupFile()
      setStatus({ kind: 'success', text: 'Arquivo desvinculado. O salvamento voltou a ficar apenas neste navegador.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <CenteredPanel
      title="Backup dos dados"
      subtitle="Os dados ficam salvos neste navegador. Use o backup para guardar uma cópia em arquivo, levar os lançamentos para outro computador ou vincular um arquivo da sua pasta para gravação automática."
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

      <div className="backup-section">
        <h3 className="backup-section-title">Salvamento automático em arquivo</h3>
        {syncState.linkedName ? (
          <div className={`file-sync-card ${syncState.status}`} aria-live="polite">
            <div className="file-sync-file">
              <FileJson size={16} aria-hidden="true" />
              <span className="file-sync-file-name" title={syncState.linkedName}>{syncState.linkedName}</span>
              <span className="file-sync-dot" aria-hidden="true" />
            </div>
            <p className="file-sync-message">{syncDescription(syncState)}</p>
            <div className="file-sync-buttons">
              {(syncState.status === 'needs-permission' || syncState.status === 'error') && (
                <button type="button" className="button button-primary" onClick={handleAuthorize} disabled={busy}>
                  {syncState.status === 'needs-permission' ? <Link2 size={15} aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
                  {syncState.status === 'needs-permission' ? 'Permitir gravação' : 'Tentar novamente'}
                </button>
              )}
              <button type="button" className="button button-outline" onClick={handleRestoreLinked} disabled={busy}>
                <RefreshCw size={15} aria-hidden="true" /> Carregar dados do arquivo
              </button>
              <button type="button" className="button button-outline" onClick={handleUnlink} disabled={busy}>
                <Unlink size={15} aria-hidden="true" /> Desvincular
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="button button-outline backup-action"
              onClick={handleLink}
              disabled={busy || !syncState.supported}
            >
              <FileJson size={16} aria-hidden="true" />
              <span className="backup-action-label">
                <strong>Vincular arquivo na pasta do projeto</strong>
                <span>Escolha ou crie um arquivo .json. Cada alteração é gravada nele automaticamente.</span>
              </span>
            </button>
            {!syncState.supported && (
              <p className="file-sync-note">Disponível no Chrome e no Edge para computador. Neste navegador, use o backup manual acima.</p>
            )}
          </>
        )}
        <p className="file-sync-note">
          O arquivo vinculado é a cópia em disco dos seus dados. Ao reabrir o app, o navegador pode pedir a permissão de gravação mais uma vez.
        </p>
      </div>

      {status && <p className={`backup-status ${status.kind}`} role="status">{status.text}</p>}
    </CenteredPanel>
  )
}
