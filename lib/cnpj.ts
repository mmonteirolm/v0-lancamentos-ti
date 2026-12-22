export function digits(value: string) {
  return value.replace(/\D/g, '')
}

export function maskCnpj(value: string) {
  const raw = digits(value).slice(0, 14)
  return raw
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}
