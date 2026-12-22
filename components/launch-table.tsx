'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Building2, Check, ChevronLeft, ChevronRight, ClipboardCheck, Database, Download, HardDriveDownload, Plus, Save, Smartphone, Trash2 } from 'lucide-react'
import { digits, maskCnpj } from '@/lib/cnpj'
import {
  createVivoData,
  evaluateChecklist,
  formatBrl,
  isVivoRowValid,
  loadChecklistDismissed,
  loadChecklistItems,
  loadVivoData,
  normalizeSupplierName,
  parseBrl,
  saveChecklistDismissed,
  saveChecklistItems,
  saveVivoData,
  VIVO_ROW_COUNT,
  type ChecklistItem,
  type VivoData,
} from '@/lib/extras'
import { initFileSync, notifyLocalChange } from '@/lib/file-sync'
import { MONTHS_STORE, openDatabase, readAllRecords } from '@/lib/local-db'
import { buildSupplierLookup, loadSuppliers, type Supplier } from '@/lib/suppliers'
import { BackupPanel } from './backup-panel'
import { ChecklistPanel } from './checklist-panel'
import { ConfirmRemoveDialog } from './confirm-remove-dialog'
import { TableHorizontalScrollbar } from './table-horizontal-scrollbar'
import { ThemeToggle } from './theme-toggle'
import { VivoMovelPanel } from './vivo-movel-panel'

type Entry = {
  id: string
  date: string
  nf: string
  orderNumber: string
  checkbox: boolean
  value: string
  branch: string
  cnpj: string
  supplier: string
  issueDate: string
  dueDate: string
  notes: string
}

const STORE_VERSION = 2
const branches = ['201', '202', '205', '206']

type StoredMonth = { month: string; entries: Entry[]; updatedAt: string; version?: number }

function createEntry(): Entry {
  return {
    id: crypto.randomUUID(),
    date: '',
    nf: '', orderNumber: '', checkbox: false, value: '', branch: '', cnpj: '', supplier: '',
    issueDate: '', dueDate: '', notes: '',
  }
}

function hasOnlyDate(entry: Entry) {
  return Boolean(entry.date) && !entry.nf && !entry.orderNumber && !entry.checkbox && !entry.value && !entry.branch && !entry.cnpj && !entry.supplier && !entry.issueDate && !entry.dueDate && !entry.notes
}

async function loadMonth(month: string): Promise<Entry[] | null> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = db.transaction(MONTHS_STORE, 'readonly').objectStore(MONTHS_STORE).get(month)
    request.onsuccess = () => {
      const record = request.result as StoredMonth | undefined
      if (!record) { resolve(null); return }
      const entries = record.entries ?? []
      resolve(record.version === STORE_VERSION ? entries : entries.map((entry) => hasOnlyDate(entry) ? { ...entry, date: '' } : entry))
    }
    request.onerror = () => reject(request.error)
  })
}

async function saveMonth(month: string, entries: Entry[]) {
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(MONTHS_STORE, 'readwrite')
    transaction.objectStore(MONTHS_STORE).put({ month, entries, updatedAt: new Date().toISOString(), version: STORE_VERSION })
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  notifyLocalChange()
}

const MONTH_ABBREVIATIONS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const SHORT_DATE_PATTERN = /^\d{2}\/[A-Za-z]{3}$/
const FULL_DATE_PATTERN = /^\d{2}\/\d{2}\/\d{2}$/

function toIsoDate(year: number, month: number, day: number) {
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1 || day > 31) return ''
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return ''
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function formatDate(value: string) {
  if (!value) return ''
  const [, month, day] = value.split('-')
  const monthName = MONTH_ABBREVIATIONS[Number(month) - 1]
  return monthName && day ? `${day}/${monthName}` : ''
}

function formatFullDate(value: string) {
  if (!value) return ''
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year.slice(-2)}`
}

function maskShortDate(value: string) {
  const raw = digits(value).slice(0, 4)
  return raw.length <= 2 ? raw : `${raw.slice(0, 2)}/${raw.slice(2)}`
}

function maskFullDate(value: string) {
  const raw = digits(value).slice(0, 8)
  if (raw.length <= 2) return raw
  if (raw.length <= 4) return `${raw.slice(0, 2)}/${raw.slice(2)}`
  return `${raw.slice(0, 2)}/${raw.slice(2, 4)}/${raw.slice(4)}`
}

function parseCurrency(value: string) {
  const raw = value.replace(/[^\d,]/g, '').replace(',', '.')
  return raw ? Number(raw) : 0
}
function formatCurrencyInput(value: string) {
  const numeric = Math.min(parseCurrency(value), 99999.99)
  return numeric ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(numeric) : ''
}
function dayDifference(issue: string, due: string) {
  if (!issue || !due) return ''
  const diff = Math.round((new Date(`${due}T12:00:00`).getTime() - new Date(`${issue}T12:00:00`).getTime()) / 86400000)
  return String(diff)
}
function monthLabel(value: string) {
  const [year, month] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1))
}

function formatDateValue(value: string, mode: 'short' | 'full') {
  return mode === 'short' ? formatDate(value) : formatFullDate(value)
}

function DateInput({ value, label, mode, year, onChange }: { value: string; label: string; mode: 'short' | 'full'; year?: number; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(() => formatDateValue(value, mode))
  const [focused, setFocused] = useState(false)
  const referenceYear = year ?? new Date().getFullYear()

  useEffect(() => {
    if (!focused) setDraft(formatDateValue(value, mode))
  }, [focused, mode, value])

  function commit(iso: string) {
    setDraft(formatDateValue(iso, mode))
    onChange(iso)
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value
    const completeDraft = mode === 'short' ? SHORT_DATE_PATTERN : FULL_DATE_PATTERN
    if (completeDraft.test(draft) && raw.length > draft.length && raw.startsWith(draft)) return

    const trimmed = raw.trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const iso = toIsoDate(Number(trimmed.slice(0, 4)), Number(trimmed.slice(5, 7)), Number(trimmed.slice(8, 10)))
      if (iso) { commit(iso); return }
    }

    const rawDigits = digits(raw)
    if (!rawDigits) {
      setDraft('')
      if (value) onChange('')
      return
    }

    if (mode === 'short') {
      if (rawDigits.length === 4) {
        const iso = toIsoDate(referenceYear, Number(rawDigits.slice(2, 4)), Number(rawDigits.slice(0, 2)))
        if (iso) { commit(iso); return }
      }
      if (rawDigits.length === 6) {
        const yy = Number(rawDigits.slice(4, 6))
        const iso = toIsoDate(yy >= 70 ? 1900 + yy : 2000 + yy, Number(rawDigits.slice(2, 4)), Number(rawDigits.slice(0, 2)))
        if (iso) { commit(iso); return }
      }
      if (rawDigits.length === 8) {
        const iso = toIsoDate(Number(rawDigits.slice(4, 8)), Number(rawDigits.slice(2, 4)), Number(rawDigits.slice(0, 2)))
        if (iso) { commit(iso); return }
      }
      if (rawDigits.length > 4) return
      setDraft(maskShortDate(rawDigits))
      return
    }

    if (rawDigits.length === 6) {
      const yy = Number(rawDigits.slice(4, 6))
      const iso = toIsoDate(yy >= 70 ? 1900 + yy : 2000 + yy, Number(rawDigits.slice(2, 4)), Number(rawDigits.slice(0, 2)))
      if (iso) { commit(iso); return }
    }
    if (rawDigits.length === 8) {
      const iso = toIsoDate(Number(rawDigits.slice(4, 8)), Number(rawDigits.slice(2, 4)), Number(rawDigits.slice(0, 2)))
      if (iso) { commit(iso); return }
    }
    if (rawDigits.length > 8) return
    setDraft(maskFullDate(rawDigits))
  }

  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    setFocused(true)
    event.currentTarget.select()
  }

  function handleBlur() {
    setFocused(false)
    setDraft(formatDateValue(value, mode))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.currentTarget.blur()
    }
    if (event.key === 'Escape') {
      setDraft(formatDateValue(value, mode))
      event.currentTarget.blur()
    }
  }

  return (
    <input
      className="cell-input date-input"
      aria-label={label}
      value={draft}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      placeholder={mode === 'short' ? 'dd/mm' : 'dd/mm/aa'}
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
    />
  )
}

export function LaunchTable() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [entries, setEntries] = useState<Entry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [search, setSearch] = useState('')
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [suppliersLoaded, setSuppliersLoaded] = useState(false)
  const [vivoData, setVivoData] = useState<VivoData>(() => createVivoData())
  const [vivoLoadedMonth, setVivoLoadedMonth] = useState<string | null>(null)
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([])
  const [checklistLoaded, setChecklistLoaded] = useState(false)
  const [dismissedSuppliers, setDismissedSuppliers] = useState<string[]>([])
  const [dismissedLoaded, setDismissedLoaded] = useState(false)
  const [historyEntries, setHistoryEntries] = useState<Entry[]>([])
  const [supplierEditingId, setSupplierEditingId] = useState<string | null>(null)
  const [activePanel, setActivePanel] = useState<'vivo' | 'checklist' | null>(null)
  const [backupOpen, setBackupOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<{ id: string; lineNumber: number } | null>(null)
  const tableScrollRef = useRef<HTMLDivElement>(null)
  const pendingMonthSaveRef = useRef<{ month: string; entries: Entry[] } | null>(null)
  const skipVivoSaveRef = useRef<string | null>(null)
  const skipChecklistSaveRef = useRef(true)
  const skipDismissedSaveRef = useRef(true)
  const supplierLookup = useMemo(() => buildSupplierLookup(suppliers), [suppliers])

  useEffect(() => {
    initFileSync().catch(() => undefined)
  }, [])

  useEffect(() => {
    let active = true
    setLoaded(false)
    loadMonth(month).then((saved) => {
      if (!active) return
      setEntries(saved ?? Array.from({ length: 5 }, createEntry))
      setLoaded(true)
    }).catch(() => {
      if (active) { setEntries(Array.from({ length: 5 }, createEntry)); setLoaded(true); setSaveState('error') }
    })
    return () => { active = false }
  }, [month])

  useEffect(() => {
    let active = true
    const refreshSuppliers = () => {
      loadSuppliers().then((saved) => {
        if (!active) return
        setSuppliers(saved)
        setSuppliersLoaded(true)
      }).catch(() => {
        if (active) setSuppliersLoaded(true)
      })
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshSuppliers()
    }

    refreshSuppliers()
    window.addEventListener('focus', refreshSuppliers)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      active = false
      window.removeEventListener('focus', refreshSuppliers)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  useEffect(() => {
    let active = true
    const refreshHistory = () => {
      readAllRecords<{ entries?: unknown }>(MONTHS_STORE).then((records) => {
        if (!active) return
        const saved: Entry[] = []
        for (const record of records) {
          if (!Array.isArray(record?.entries)) continue
          for (const entry of record.entries) {
            if (entry && typeof entry === 'object') saved.push(entry as Entry)
          }
        }
        setHistoryEntries(saved)
      }).catch(() => undefined)
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshHistory()
    }

    refreshHistory()
    window.addEventListener('focus', refreshHistory)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      active = false
      window.removeEventListener('focus', refreshHistory)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  useEffect(() => {
    let active = true
    setVivoLoadedMonth(null)
    const applyVivoData = (saved: VivoData | null) => {
      skipVivoSaveRef.current = month
      setVivoData(saved ?? createVivoData())
      setVivoLoadedMonth(month)
    }
    loadVivoData(month).then((saved) => {
      if (active) applyVivoData(saved)
    }).catch(() => {
      if (active) applyVivoData(null)
    })
    return () => { active = false }
  }, [month])

  useEffect(() => {
    let active = true
    const applyChecklist = (saved: ChecklistItem[]) => {
      skipChecklistSaveRef.current = true
      setChecklistItems(saved)
      setChecklistLoaded(true)
    }
    loadChecklistItems().then((saved) => {
      if (active) applyChecklist(saved)
    }).catch(() => {
      if (active) applyChecklist([])
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (vivoLoadedMonth !== month) return
    if (skipVivoSaveRef.current === month) {
      skipVivoSaveRef.current = null
      return
    }
    const timeout = window.setTimeout(() => { saveVivoData(month, vivoData).catch(() => undefined) }, 250)
    return () => window.clearTimeout(timeout)
  }, [month, vivoData, vivoLoadedMonth])

  useEffect(() => {
    let active = true
    const applyDismissed = (saved: string[]) => {
      skipDismissedSaveRef.current = true
      setDismissedSuppliers(saved)
      setDismissedLoaded(true)
    }
    loadChecklistDismissed().then((saved) => {
      if (active) applyDismissed(saved)
    }).catch(() => {
      if (active) applyDismissed([])
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!checklistLoaded) return
    if (skipChecklistSaveRef.current) {
      skipChecklistSaveRef.current = false
      return
    }
    const timeout = window.setTimeout(() => { saveChecklistItems(checklistItems).catch(() => undefined) }, 250)
    return () => window.clearTimeout(timeout)
  }, [checklistItems, checklistLoaded])

  useEffect(() => {
    if (!dismissedLoaded) return
    if (skipDismissedSaveRef.current) {
      skipDismissedSaveRef.current = false
      return
    }
    const timeout = window.setTimeout(() => { saveChecklistDismissed(dismissedSuppliers).catch(() => undefined) }, 250)
    return () => window.clearTimeout(timeout)
  }, [dismissedSuppliers, dismissedLoaded])

  useEffect(() => {
    if (!dismissedLoaded || checklistItems.length === 0) return
    const present = new Set(checklistItems.map((item) => normalizeSupplierName(item.supplier)).filter(Boolean))
    setDismissedSuppliers((current) => current.some((name) => present.has(name)) ? current.filter((name) => !present.has(name)) : current)
  }, [checklistItems, dismissedLoaded])

  useEffect(() => {
    if (!loaded) return
    pendingMonthSaveRef.current = { month, entries }
    setSaveState('saving')
    const timeout = window.setTimeout(() => {
      pendingMonthSaveRef.current = null
      saveMonth(month, entries).then(() => setSaveState('saved')).catch(() => setSaveState('error'))
    }, 350)
    return () => window.clearTimeout(timeout)
  }, [entries, loaded, month])

  useEffect(() => () => {
    const pending = pendingMonthSaveRef.current
    if (!pending) return
    pendingMonthSaveRef.current = null
    saveMonth(pending.month, pending.entries).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!loaded || !suppliersLoaded) return
    setEntries((current) => {
      let changed = false
      const next = current.map((entry) => {
        const registered = supplierLookup.get(digits(entry.cnpj))
        if (!registered || entry.supplier === registered) return entry
        changed = true
        return { ...entry, supplier: registered }
      })
      return changed ? next : current
    })
  }, [loaded, supplierLookup, suppliersLoaded])

  const updateEntry = useCallback((id: string, field: keyof Entry, value: string | boolean) => {
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, [field]: value } : entry))
  }, [])

  const updateCnpj = useCallback((id: string, value: string) => {
    const cnpj = maskCnpj(value)
    const normalized = digits(cnpj)
    setEntries((current) => current.map((entry) => {
      if (entry.id !== id) return entry
      const previousRegistered = supplierLookup.get(digits(entry.cnpj))
      const nextRegistered = supplierLookup.get(normalized)
      const supplier = nextRegistered ?? (previousRegistered && entry.supplier === previousRegistered ? '' : entry.supplier)
      return { ...entry, cnpj, supplier }
    }))
  }, [supplierLookup])

  const visibleEntries = useMemo(() => entries.filter((entry) => {
    const needle = search.trim().toLowerCase()
    const supplierName = supplierLookup.get(digits(entry.cnpj)) ?? entry.supplier
    return !needle || [entry.nf, entry.orderNumber, entry.cnpj, supplierName, entry.notes].some((value) => value.toLowerCase().includes(needle))
  }), [entries, search, supplierLookup])

  const total = entries.reduce((sum, entry) => sum + parseCurrency(entry.value), 0)
  const finished = entries.filter((entry) => entry.checkbox).length

  const tableSupplierNames = useMemo(() => entries
    .map((entry) => (supplierLookup.get(digits(entry.cnpj)) ?? entry.supplier).trim())
    .filter(Boolean), [entries, supplierLookup])

  const allMonthSupplierNames = useMemo(() => {
    const names = new Map<string, string>()
    for (const entry of [...entries, ...historyEntries]) {
      const cnpj = digits(String(entry.cnpj ?? ''))
      const raw = supplierLookup.get(cnpj) ?? (typeof entry.supplier === 'string' ? entry.supplier : '')
      const trimmed = raw.trim()
      const key = normalizeSupplierName(trimmed)
      if (key && !names.has(key)) names.set(key, trimmed)
    }
    return Array.from(names.values())
  }, [entries, historyEntries, supplierLookup])

  useEffect(() => {
    if (!checklistLoaded || !dismissedLoaded || !suppliersLoaded || supplierEditingId) return
    setChecklistItems((current) => {
      const known = new Set(current.map((item) => normalizeSupplierName(item.supplier)).filter(Boolean))
      const dismissed = new Set(dismissedSuppliers)
      const additions: ChecklistItem[] = []
      for (const name of allMonthSupplierNames) {
        const key = normalizeSupplierName(name)
        if (!key || known.has(key) || dismissed.has(key)) continue
        known.add(key)
        additions.push({ id: crypto.randomUUID(), supplier: name })
      }
      return additions.length ? [...current, ...additions] : current
    })
  }, [allMonthSupplierNames, checklistLoaded, dismissedLoaded, dismissedSuppliers, supplierEditingId, suppliersLoaded])

  const dismissSupplier = useCallback((supplier: string) => {
    const key = normalizeSupplierName(supplier)
    if (!key) return
    setDismissedSuppliers((current) => current.includes(key) ? current : [...current, key])
  }, [])

  const checklistEvaluation = useMemo(
    () => evaluateChecklist(checklistItems, tableSupplierNames),
    [checklistItems, tableSupplierNames],
  )

  const vivoReady = vivoLoadedMonth === month
  const vivoValidRows = vivoData.rows.filter(isVivoRowValid)
  const vivoValidTotal = vivoValidRows.reduce((sum, row) => sum + parseBrl(row.value), 0)

  let checklistLabel = 'Carregando…'
  let checklistLabelClass = 'idle'
  let checklistHint = 'situação do mês'
  if (checklistLoaded) {
    if (checklistEvaluation.total === 0) {
      checklistLabel = 'Sem itens'
      checklistHint = 'cadastre fornecedores'
    } else if (checklistEvaluation.missing > 0) {
      checklistLabel = `${checklistEvaluation.missing} faltando`
      checklistLabelClass = 'missing'
      checklistHint = `${checklistEvaluation.done} de ${checklistEvaluation.total} lançados`
    } else {
      checklistLabel = 'Todas lançadas'
      checklistLabelClass = 'validated'
      checklistHint = `${checklistEvaluation.done} de ${checklistEvaluation.total} lançados`
    }
  }

  const closePanel = useCallback(() => setActivePanel(null), [])
  const closeBackupPanel = useCallback(() => setBackupOpen(false), [])
  const closeDeleteDialog = useCallback(() => setPendingDelete(null), [])

  function confirmDelete() {
    if (pendingDelete) {
      setEntries((current) => current.filter((item) => item.id !== pendingDelete.id))
    }
    setPendingDelete(null)
  }

  function changeMonth(offset: number) {
    const [year, monthNumber] = month.split('-').map(Number)
    const date = new Date(year, monthNumber - 1 + offset, 1)
    setMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
  }

  function exportCsv() {
    const headers = ['DATA', 'NF', 'NF+9', 'Nº PED', 'STATUS PEDIDO', 'PEDIDO', 'CHECK', 'PRÉ-NOTA', 'VALOR', 'FILIAL', 'EST', 'CNPJ', 'S_CARACTER', 'FORNECEDOR', 'DT EMISSÃO', 'DT VENC', 'DIAS', 'OBSERVAÇÃO']
    const rows = entries.map((entry) => {
      const nf = digits(entry.nf)
      const status = entry.orderNumber ? '●' : ''
      const est = ({ '201': 'SC', '202': 'SP', '205': 'GO', '206': 'RP' } as Record<string, string>)[entry.branch] ?? ''
      const supplierName = supplierLookup.get(digits(entry.cnpj)) ?? entry.supplier
      return [formatDate(entry.date), nf, nf ? nf.padStart(9, '0') : '', entry.orderNumber, status, nf && entry.orderNumber ? 'OK' : '', entry.checkbox ? 'SIM' : 'NÃO', nf ? (entry.checkbox ? 'FEITO' : 'PEND') : '', entry.value, entry.branch, est, entry.cnpj, digits(entry.cnpj), supplierName, entry.issueDate, entry.dueDate, dayDifference(entry.issueDate, entry.dueDate), entry.notes]
    })
    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(';')).join('\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `lancamentos-ti-${month}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <section className="page-shell">
        <div className="page-heading">
          <h1>Lançamentos TI</h1>
          <div className="header-actions">
            <div className={`save-indicator ${saveState}`} aria-live="polite">
              {saveState === 'saved' ? <Check size={15} /> : saveState === 'saving' ? <Save size={15} /> : <Database size={15} />}
              {saveState === 'saved' ? 'Salvo neste dispositivo' : saveState === 'saving' ? 'Salvando…' : 'Falha ao salvar'}
            </div>
            <button type="button" className="button button-outline backup-button" onClick={() => setBackupOpen(true)} title="Backup dos dados" aria-label="Backup dos dados">
              <HardDriveDownload size={16} aria-hidden="true" /> <span className="button-label">Backup</span>
            </button>
            <button className="button button-outline export-button" onClick={exportCsv}><Download size={16} /> Exportar CSV</button>
            <ThemeToggle />
            <div className="month-picker" aria-label="Selecionar mês">
              <button className="icon-button" aria-label="Mês anterior" onClick={() => changeMonth(-1)}><ChevronLeft size={18} /></button>
              <span>{monthLabel(month)}</span>
              <button className="icon-button" aria-label="Próximo mês" onClick={() => changeMonth(1)}><ChevronRight size={18} /></button>
            </div>
          </div>
        </div>

        <div className="summary-row">
          <div className="summary-card summary-card-count"><span>Lançamentos</span><strong>{entries.length}</strong><small>linhas neste mês</small></div>
          <div className="summary-card summary-card-pre"><span>Pré-notas concluídas</span><strong>{finished}<small className="summary-suffix"> / {entries.length}</small></strong><small>marcadas como feitas</small></div>
          <div className="summary-card total-card"><span>Valor lançado</span><strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(total)}</strong><small>soma dos valores preenchidos</small></div>
          <Link className="summary-card summary-card-link" href="/fornecedores">
            <span className="summary-link-title"><Building2 size={13} aria-hidden="true" /> Fornecedores</span>
            <strong className="summary-link-value">{suppliersLoaded ? supplierLookup.size : '—'}<ArrowUpRight size={14} aria-hidden="true" /></strong>
            <small>razão social por CNPJ</small>
          </Link>
          <button
            type="button"
            className="summary-card summary-card-link summary-card-button summary-card-vivo"
            aria-haspopup="dialog"
            onClick={() => setActivePanel('vivo')}
          >
            <span className="summary-link-title"><Smartphone size={13} aria-hidden="true" /> Vivo Movel</span>
            <strong className="summary-link-value">
              {vivoReady ? formatBrl(vivoValidTotal) : '—'}
              <ArrowUpRight size={14} aria-hidden="true" />
            </strong>
            <small>{vivoReady ? `${vivoValidRows.length} de ${VIVO_ROW_COUNT} validados` : 'carregando…'}</small>
          </button>
          <button
            type="button"
            className="summary-card summary-card-link summary-card-button summary-card-checklist"
            aria-haspopup="dialog"
            onClick={() => setActivePanel('checklist')}
          >
            <span className="summary-link-title"><ClipboardCheck size={13} aria-hidden="true" /> Checklist de Notas</span>
            <strong className="summary-link-value summary-checklist-status">
              <span className={checklistLabelClass}>{checklistLabel}</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </strong>
            <small>{checklistHint}</small>
          </button>
          <label className="search-box"><span className="sr-only">Buscar lançamentos</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar NF, pedido, CNPJ…" /></label>
          <div className="toolbar-actions"><button className="button button-outline" onClick={() => setEntries((current) => [...current, ...Array.from({ length: 5 }, createEntry)])}><Plus size={16} /> Adicionar 5 linhas</button><button className="button button-primary" onClick={() => setEntries((current) => [...current, createEntry()])}><Plus size={16} /> Nova linha</button></div>
        </div>

        <div className="table-frame">
          <div className="table-scroll" id="launch-table-scroll" ref={tableScrollRef}>
            <table>
              <colgroup>
                <col className="col-index" />
                <col className="col-date" />
                <col className="col-nf" />
                <col className="col-nf9" />
                <col className="col-nped" />
                <col className="col-status" />
                <col className="col-pedido" />
                <col className="col-conferido" />
                <col className="col-prenota" />
                <col className="col-valor" />
                <col className="col-filial" />
                <col className="col-est" />
                <col className="col-cnpj" />
                <col className="col-scaracter" />
                <col className="col-fornecedor" />
                <col className="col-emissao" />
                <col className="col-vencimento" />
                <col className="col-dias" />
                <col className="col-observacao" />
                <col className="col-actions" />
              </colgroup>
              <thead><tr>
                <th className="row-number">#</th><th>DATA</th><th>NF</th><th>NF+9</th><th>Nº PED</th><th>STATUS</th><th>PEDIDO</th><th>CHECK</th><th>PRÉ-NOTA</th><th>VALOR</th><th>FILIAL</th><th>EST</th><th>CNPJ</th><th>S_CARACTER</th><th>FORNECEDOR</th><th>DT EMISSÃO</th><th>DT VENC</th><th>DIAS</th><th>OBSERVAÇÃO</th><th aria-label="Ações" /></tr></thead>
              <tbody>
                {visibleEntries.map((entry, index) => {
                  const nf = digits(entry.nf)
                  const state = ({ '201': 'SC', '202': 'SP', '205': 'GO', '206': 'RP' } as Record<string, string>)[entry.branch] ?? ''
                  const pending = Boolean(nf) && !entry.checkbox
                  const registeredSupplier = supplierLookup.get(digits(entry.cnpj))
                  return <tr key={entry.id}>
                    <td className="row-number">{String(entries.indexOf(entry) + 1).padStart(2, '0')}</td>
                    <td><DateInput mode="short" year={Number(month.slice(0, 4))} label="Data do lançamento" value={entry.date} onChange={(value) => updateEntry(entry.id, 'date', value)} /></td>
                    <td><input className="cell-input" aria-label="NF" inputMode="numeric" value={entry.nf} onChange={(event) => updateEntry(entry.id, 'nf', digits(event.target.value).slice(0, 9))} placeholder="Nº NF" /></td>
                    <td className="computed mono">{nf ? nf.padStart(9, '0') : <span className="muted">—</span>}</td>
                    <td><input className="cell-input" aria-label="Número do pedido" inputMode="numeric" value={entry.orderNumber} onChange={(event) => updateEntry(entry.id, 'orderNumber', digits(event.target.value).slice(0, 5))} placeholder="00000" /></td>
                    <td className="center"><span className={`dot-status ${entry.orderNumber ? 'active' : ''}`} title={entry.orderNumber ? 'Pedido preenchido' : 'Aguardando pedido'} /></td>
                    <td className="center"><span className={`order-status ${nf && entry.orderNumber ? 'complete' : ''}`}>{nf && entry.orderNumber ? 'OK' : '—'}</span></td>
                    <td className="center"><input className="status-checkbox" aria-label="Marcar pré-nota como feita" type="checkbox" checked={entry.checkbox} onChange={(event) => updateEntry(entry.id, 'checkbox', event.target.checked)} /></td>
                    <td><span className={`pre-note ${pending ? 'pending' : entry.checkbox && nf ? 'done' : ''}`}>{pending ? 'PEND' : entry.checkbox && nf ? 'FEITO' : '—'}</span></td>
                    <td><input className="cell-input currency-input" aria-label="Valor em reais" inputMode="decimal" value={entry.value} onChange={(event) => updateEntry(entry.id, 'value', event.target.value)} onBlur={() => updateEntry(entry.id, 'value', formatCurrencyInput(entry.value))} placeholder="0,00" maxLength={9} /></td>
                    <td><select className="cell-select" aria-label="Filial" value={entry.branch} onChange={(event) => updateEntry(entry.id, 'branch', event.target.value)}><option value="">—</option>{branches.map((branch) => <option key={branch}>{branch}</option>)}</select></td>
                    <td><span className={`state-pill ${state.toLowerCase()}`}>{state || '—'}</span></td>
                    <td><input className="cell-input cnpj-input" aria-label="CNPJ" inputMode="numeric" value={entry.cnpj} onChange={(event) => updateCnpj(entry.id, event.target.value)} placeholder="00.000.000/0000-00" /></td>
                    <td className="computed mono">{digits(entry.cnpj) || <span className="muted">—</span>}</td>
                    <td><input className={`cell-input ${registeredSupplier ? 'supplier-linked' : ''}`} aria-label="Fornecedor" value={registeredSupplier ?? entry.supplier} onChange={(event) => updateEntry(entry.id, 'supplier', event.target.value)} onFocus={() => setSupplierEditingId(entry.id)} onBlur={() => setSupplierEditingId((current) => current === entry.id ? null : current)} readOnly={Boolean(registeredSupplier)} title={registeredSupplier ? 'Razão social preenchida pelo cadastro de fornecedores' : undefined} placeholder="Fornecedor" /></td>
                    <td><DateInput mode="full" label="Data de emissão" value={entry.issueDate} onChange={(value) => updateEntry(entry.id, 'issueDate', value)} /></td>
                    <td><DateInput mode="full" label="Data de vencimento" value={entry.dueDate} onChange={(value) => updateEntry(entry.id, 'dueDate', value)} /></td>
                    <td className="computed center">{dayDifference(entry.issueDate, entry.dueDate) || <span className="muted">—</span>}</td>
                    <td><input className="cell-input notes-input" aria-label="Observação" value={entry.notes} onChange={(event) => updateEntry(entry.id, 'notes', event.target.value)} placeholder="Adicionar observação" /></td>
                    <td><button type="button" className="row-delete" aria-label="Remover linha" title="Remover linha" onClick={() => setPendingDelete({ id: entry.id, lineNumber: entries.indexOf(entry) + 1 })}><Trash2 size={14} /></button></td>
                  </tr>
                })}
                {visibleEntries.length === 0 && <tr><td colSpan={20} className="empty-row">Nenhum lançamento encontrado. Ajuste a busca ou adicione uma linha.</td></tr>}
              </tbody>
            </table>
          </div>
          <TableHorizontalScrollbar scrollRef={tableScrollRef} controlsId="launch-table-scroll" label="Rolagem horizontal da tabela de lançamentos" />
          <div className="table-footer"><span>Exibindo {visibleEntries.length} de {entries.length} linhas</span><span>As alterações são salvas automaticamente</span></div>
        </div>
      </section>

      {activePanel === 'vivo' && (
        <VivoMovelPanel data={vivoData} onChange={setVivoData} onClose={closePanel} />
      )}
      {activePanel === 'checklist' && (
        <ChecklistPanel
          items={checklistItems}
          onChange={setChecklistItems}
          onRemoveSupplier={dismissSupplier}
          supplierNames={tableSupplierNames}
          onClose={closePanel}
        />
      )}
      {backupOpen && <BackupPanel onClose={closeBackupPanel} />}
      {pendingDelete && (
        <ConfirmRemoveDialog lineNumber={pendingDelete.lineNumber} onCancel={closeDeleteDialog} onConfirm={confirmDelete} />
      )}
    </main>
  )
}
