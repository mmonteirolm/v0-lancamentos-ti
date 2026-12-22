import type { Metadata } from 'next'
import { SupplierRegistry } from '@/components/supplier-registry'

export const metadata: Metadata = {
  title: 'Fornecedores | Lançamentos TI',
  description: 'Cadastro de fornecedores por CNPJ e razão social usado nos lançamentos.',
}

export default function SuppliersPage() {
  return <SupplierRegistry />
}
