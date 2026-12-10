export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

export function randomFrom<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)]!
}

export const formatCurrency = (val: string | number) => {
  const num = typeof val === 'string' ? parseFloat(val) : val
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(num)
}

export const formatCurrencyCompact = (val: string | number) => {
  const num = typeof val === 'string' ? parseFloat(val) : val
  if (num >= 1_000_000_000) {
    return `Rp${(num / 1_000_000_000).toFixed(1).replace('.', ',')} M`
  }
  if (num >= 1_000_000) {
    return `Rp${(num / 1_000_000).toFixed(num >= 10_000_000 ? 0 : 1).replace('.', ',')} Jt`
  }
  return formatCurrency(val)
}

export interface WaValidationResult {
  valid: boolean
  raw: string
  formatted: string
  reason?: string
}

/**
 * Validate and normalize Indonesian WhatsApp numbers to 628xxxxxxxxxx format.
 */
export const validateWaNumber = (raw?: string | number | null): WaValidationResult => {
  const str = raw === null || raw === undefined ? '' : String(raw).trim()
  if (!str) {
    return { valid: false, raw: '', formatted: '', reason: 'Nomor WhatsApp belum diisi' }
  }
  if (/[a-zA-Z]/.test(str)) {
    return { valid: false, raw: str, formatted: '', reason: 'Format nomor WhatsApp tidak valid' }
  }

  let digits = str.replace(/[^0-9]/g, '')
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1)
  } else if (!digits.startsWith('62')) {
    digits = '62' + digits
  }

  const valid = /^628[0-9]{8,12}$/.test(digits)
  return {
    valid,
    raw: str,
    formatted: valid ? digits : '',
    reason: valid ? undefined : 'Nomor WhatsApp harus berupa nomor seluler Indonesia yang valid (08xx / 628xx)'
  }
}
