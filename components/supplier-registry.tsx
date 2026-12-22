'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Database, Plus, Save, Trash2 } from 'lucide-react'
import { digits, maskCnpj } from '@/lib/cnpj'
import { initFileSync } from '@/lib/file-sync'
import {
  buildSupplierLookup,
  findDuplicateCnpjs,
  loadSuppliers,
  saveSuppliers,
  type Supplier,
} from '@/lib/suppliers'
import { TableHorizontalScrollbar } from './table-horizontal-scrollbar'
import { ThemeToggle } from './theme-toggle'

export function SupplierRegistry() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loaded, setLoaded] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [search, setSearch] = useState('')
  const [focusId, setFocusId] = useState<string | null>(null)
  const tableScrollRef = useRef<HTMLDivElement>(null)
  const saveRequestRef = useRef(0)
  const skipInitialSaveRef = useRef(true)

  useEffect(() => {
    initFileSync().catch(() => undefined)
  }, [])

  useEffect(() => {
    let active = true
    loadSuppliers().then((saved) => {
      if (!active) return
      skipInitialSaveRef.current = true
      setSuppliers(saved)
      setLoaded(true)
    }).catch(() => {
      if (!active) return
      skipInitialSaveRef.current = true
      setLoaded(true)
      setSaveState('error')
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!loaded) return
    if (skipInitialSaveRef.current) {
      skipInitialSaveRef.current = false
      return
    }

    const requestId = ++saveRequestRef.current
    setSaveState('saving')
    saveSuppliers(suppliers).then(() => {
      if (saveRequestRef.current === requestId) setSaveState('saved')
    }).catch(() => {
      if (saveRequestRef.current === requestId) setSaveState('error')
    })
  }, [suppliers, loaded])

  const registeredCount = useMemo(() => buildSupplierLookup(suppliers).size, [suppliers])
  const duplicateCnpjs = useMemo(() => findDuplicateCnpjs(suppliers), [suppliers])

  const visibleSuppliers = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const searchDigits = digits(search)
    if (!needle) return suppliers

    return suppliers.filter((supplier) => {
      if (supplier.razaoSocial.toLowerCase().includes(needle)) return true
      if (maskCnpj(supplier.cnpj).toLowerCase().includes(needle)) return true
      return Boolean(searchDigits) && supplier.cnpj.includes(searchDigits)
    })
  }, [search, suppliers])

  function updateSupplier(id: string, patch: Partial<Pick<Supplier, 'cnpj' | 'razaoSocial'>>) {
    setSuppliers((current) => current.map((supplier) => supplier.id === id ? { ...supplier, ...patch } : supplier))
  }

  function addSupplier() {
    const id = crypto.randomUUID()
    setSearch('')
    setFocusId(id)
    setSuppliers((current) => [...current, { id, cnpj: '', razaoSocial: '' }])
  }

  function removeSupplier(id: string) {
    setSuppliers((current) => current.filter((supplier) => supplier.id !== id))
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <section className="page-shell">
        <div className="page-heading">
          <h1>Fornecedores</h1>
          <div className="header-actions">
            <div className={`save-indicator ${saveState}`} aria-live="polite">
              {saveState === 'saved' ? <Check size={15} /> : saveState === 'saving' ? <Save size={15} /> : <Database size={15} />}
              {saveState === 'saved' ? 'Salvo neste dispositivo' : saveState === 'saving' ? 'Salvando…' : 'Falha ao salvar'}
            </div>
            <ThemeToggle />
            <Link className="button button-outline" href="/"><ArrowLeft size={16} /> Voltar aos lançamentos</Link>
          </div>
        </div>

        <div className="summary-row">
          <div className="summary-card summary-card-suppliers">
            <span>Fornecedores cadastrados</span>
            <strong>{loaded ? registeredCount : '—'}</strong>
            <small>cadastros válidos por CNPJ</small>
          </div>
          <label className="search-box">
            <span className="sr-only">Buscar fornecedores</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar CNPJ ou razão social…" />
          </label>
          <div className="toolbar-actions">
            <button className="button button-primary" onClick={addSupplier} disabled={!loaded}><Plus size={16} /> Adicionar fornecedor</button>
          </div>
        </div>

        <div className="table-frame">
          <div className="table-scroll" id="supplier-table-scroll" ref={tableScrollRef}>
            <table className="suppliers-table">
              <colgroup>
                <col className="col-supplier-cnpj" />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th>CNPJ</th>
                  <th>RAZÃO SOCIAL</th>
                </tr>
              </thead>
              <tbody>
                {visibleSuppliers.map((supplier) => {
                  const duplicate = supplier.cnpj.length === 14 && duplicateCnpjs.has(supplier.cnpj)
                  return (
                    <tr key={supplier.id}>
                      <td>
                        <input
                          className="cell-input cnpj-input"
                          aria-label="CNPJ do fornecedor"
                          aria-invalid={duplicate || undefined}
                          title={duplicate ? 'CNPJ repetido em outro fornecedor' : undefined}
                          inputMode="numeric"
                          value={maskCnpj(supplier.cnpj)}
                          onChange={(event) => updateSupplier(supplier.id, { cnpj: digits(event.target.value).slice(0, 14) })}
                          placeholder="00.000.000/0000-00"
                          autoFocus={focusId === supplier.id}
                          autoComplete="off"
                        />
                      </td>
                      <td className="supplier-name-cell">
                        <input
                          className="cell-input supplier-name-input"
                          aria-label="Razão social"
                          value={supplier.razaoSocial}
                          onChange={(event) => updateSupplier(supplier.id, { razaoSocial: event.target.value })}
                          placeholder="Razão social do fornecedor"
                          maxLength={140}
                        />
                        <button
                          type="button"
                          className="row-delete supplier-delete"
                          aria-label={`Remover ${supplier.razaoSocial.trim() || maskCnpj(supplier.cnpj) || 'fornecedor'}`}
                          title="Remover fornecedor"
                          onClick={() => removeSupplier(supplier.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
                {visibleSuppliers.length === 0 && (
                  <tr>
                    <td colSpan={2} className="empty-row">
                      {!loaded
                        ? 'Carregando fornecedores…'
                        : suppliers.length === 0
                          ? 'Nenhum fornecedor cadastrado. Use “Adicionar fornecedor” para incluir CNPJ e razão social.'
                          : 'Nenhum fornecedor encontrado para a busca.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <TableHorizontalScrollbar scrollRef={tableScrollRef} controlsId="supplier-table-scroll" label="Rolagem horizontal da tabela de fornecedores" />
          <div className="table-footer">
            <span>Exibindo {visibleSuppliers.length} de {suppliers.length} fornecedores</span>
            <span className={duplicateCnpjs.size ? 'footer-warning' : ''}>
              {duplicateCnpjs.size ? 'Corrija os CNPJs repetidos para que sejam usados nos lançamentos' : 'As alterações são salvas automaticamente'}
            </span>
          </div>
        </div>

        <footer className="page-footer">
          <span>LANÇAMENTOS TI <span className="footer-dot">·</span> CADASTRO DE FORNECEDORES</span>
          <span>Os nomes são puxados pelo CNPJ na tabela de lançamentos.</span>
        </footer>
      </section>
    </main>
  )
}
