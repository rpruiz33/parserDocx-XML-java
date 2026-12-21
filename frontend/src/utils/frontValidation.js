// Licencias Creative Commons predefinidas
export const CC_LICENSES = {
  'by-4.0': {
    name: 'CC BY 4.0 (Atribución)',
    url: 'https://creativecommons.org/licenses/by/4.0/',
    text: 'Este es un artículo publicado en acceso abierto bajo una licencia Creative Commons Atribución 4.0 Internacional (CC BY 4.0)',
  },
  'by-nc-4.0': {
    name: 'CC BY-NC 4.0 (No Comercial)',
    url: 'https://creativecommons.org/licenses/by-nc/4.0/',
    text: 'Este es un artículo publicado en acceso abierto bajo una licencia Creative Commons No Comercial (CC BY-NC 4.0)',
  },
  'by-nc-nd-4.0': {
    name: 'CC BY-NC-ND 4.0 (No Comercial - Sin Derivadas)',
    url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    text: 'Este es un artículo publicado en acceso abierto bajo una licencia Creative Commons No Comercial - Sin Obra Derivada (CC BY-NC-ND 4.0)',
  },
  'by-sa-4.0': {
    name: 'CC BY-SA 4.0 (Compartir Igual)',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    text: 'Este es un artículo publicado en acceso abierto bajo una licencia Creative Commons Compartir Igual (CC BY-SA 4.0)',
  },
}

const ISSN_REGEX = /^\d{4}-\d{3}[\dXx]$/
const DOI_REGEX = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/
const ORCID_REGEX = /^(https?:\/\/orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const URL_REGEX = /^https?:\/\/.+/i

export function toComparableDate(day, month, year) {
  const y = Number(year)
  const m = Number(month || 1)
  const d = Number(day || 1)
  if (!year || !Number.isInteger(y) || y < 1900 || y > 2100) return null
  if (!Number.isInteger(m) || m < 1 || m > 12) return null
  if (!Number.isInteger(d) || d < 1 || d > 31) return null
  const dt = new Date(y, m - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null
  return dt
}

export function validateDateGroup(day, month, year, label, required = false) {
  const dStr = String(day ?? '').trim()
  const mStr = String(month ?? '').trim()
  const yStr = String(year ?? '').trim()
  if (!dStr && !mStr && !yStr) {
    return required ? `El año de ${label} es obligatorio.` : null
  }
  if (!yStr || !/^\d{4}$/.test(yStr) || Number(yStr) < 1900 || Number(yStr) > 2100) {
    return `Año inválido en ${label} (4 dígitos entre 1900 y 2100).`
  }
  if (mStr) {
    const mNum = Number(mStr)
    if (!Number.isInteger(mNum) || mNum < 1 || mNum > 12) {
      return `Mes inválido en ${label} (1 a 12).`
    }
  }
  if (dStr) {
    if (!mStr) {
      return `Ingresá el mes antes del día en ${label}.`
    }
    const dNum = Number(dStr)
    const mNum = Number(mStr)
    const yNum = Number(yStr)
    const dt = new Date(yNum, mNum - 1, dNum)
    if (!Number.isInteger(dNum) || dNum < 1 || dNum > 31 || dt.getFullYear() !== yNum || dt.getMonth() !== mNum - 1 || dt.getDate() !== dNum) {
      return `Día inválido en ${label} para el mes/año indicado.`
    }
  }
  return null
}

export function validateFrontMetadata(frontData) {
  if (!frontData) return { fields: {}, requiredKeys: new Set(), authors: [], list: [] }
  const fields = {}
  const requiredKeys = new Set()

  const addError = (key, msg, isRequired = false) => {
    if (!fields[key]) fields[key] = msg
    if (isRequired) requiredKeys.add(key)
  }

  // Bloque 3: Revista, Publicador, ISSN, DOI
  if (!String(frontData.journalTitle || '').trim()) {
    addError('journalTitle', 'El título de la revista es obligatorio (<journal-title>).', true)
  }
  if (!String(frontData.publisherName || '').trim()) {
    addError('publisherName', 'La editorial / institución es obligatoria (<publisher-name>).', true)
  }
  const issnPpub = String(frontData.issnPpub || '').trim()
  const issnEpub = String(frontData.issnEpub || '').trim()
  if (issnPpub && !ISSN_REGEX.test(issnPpub)) {
    addError('issnPpub', 'ISSN impreso inválido (formato esperado: 0000-0000).')
  }
  if (issnEpub && !ISSN_REGEX.test(issnEpub)) {
    addError('issnEpub', 'ISSN digital inválido (formato esperado: 0000-0000).')
  }
  if (!issnPpub && !issnEpub) {
    addError('issnEpub', 'Indicá al menos un ISSN (impreso o digital).', true)
  }
  const doi = String(frontData.doi || '').trim()
  if (doi && !DOI_REGEX.test(doi)) {
    addError('doi', 'Formato DOI inválido (ej. 10.18294/sc.2026.6032).')
  }

  // Bloque 4: Fechas, Colección, Historial, Licencias
  const pubErr = validateDateGroup(frontData.pubDay, frontData.pubMonth, frontData.pubYear, 'publicación electrónica', true)
  if (pubErr) addError('pubDate', pubErr, !String(frontData.pubYear || '').trim())

  const colYear = String(frontData.collectionYear || '').trim()
  if (colYear && (!/^\d{4}$/.test(colYear) || Number(colYear) < 1900 || Number(colYear) > 2100)) {
    addError('collectionYear', 'Año de colección inválido (4 dígitos entre 1900 y 2100).')
  }

  const recErr = validateDateGroup(frontData.historyReceivedDay, frontData.historyReceivedMonth, frontData.historyReceivedYear, 'recepción', false)
  if (recErr) addError('historyReceived', recErr)
  const accErr = validateDateGroup(frontData.historyAcceptedDay, frontData.historyAcceptedMonth, frontData.historyAcceptedYear, 'aceptación', false)
  if (accErr) addError('historyAccepted', accErr)
  const histPubErr = validateDateGroup(frontData.historyPubDay, frontData.historyPubMonth, frontData.historyPubYear, 'publicación', false)
  if (histPubErr) addError('historyPub', histPubErr)

  const recDate = toComparableDate(frontData.historyReceivedDay, frontData.historyReceivedMonth, frontData.historyReceivedYear)
  const accDate = toComparableDate(frontData.historyAcceptedDay, frontData.historyAcceptedMonth, frontData.historyAcceptedYear)
  const hPubDate = toComparableDate(frontData.historyPubDay, frontData.historyPubMonth, frontData.historyPubYear)
  if (recDate && accDate && accDate < recDate) {
    addError('historyAccepted', 'La fecha de aceptación no puede ser anterior a la de recepción.')
  }
  if (accDate && hPubDate && hPubDate < accDate) {
    addError('historyPub', 'La fecha de publicación no puede ser anterior a la de aceptación.')
  }
  if (recDate && hPubDate && hPubDate < recDate) {
    addError('historyPub', 'La fecha de publicación no puede ser anterior a la de recepción.')
  }

  const licenseUrl = String(frontData.licenseUrl || '').trim()
  if (licenseUrl && !URL_REGEX.test(licenseUrl)) {
    addError('licenseUrl', 'La URL de la licencia debe comenzar con http:// o https://.')
  }

  // Bloque 5: Títulos, Resumen, Palabras clave y Autores
  if (!String(frontData.articleTitle || '').trim()) {
    addError('articleTitle', 'El título principal del artículo es obligatorio (<article-title>).', true)
  }
  if (!String(frontData.abstractEs || '').trim()) {
    addError('abstractEs', 'El resumen en español es obligatorio (<abstract>).', true)
  }
  const kwEs = Array.isArray(frontData.keywordsEs)
    ? frontData.keywordsEs.filter((k) => String(k || '').trim())
    : String(frontData.keywordsEs || '').split(',').map((k) => k.trim()).filter(Boolean)
  if (kwEs.length === 0) {
    addError('keywordsEs', 'Ingresá al menos una palabra clave en español.', true)
  }

  const authorsList = Array.isArray(frontData.authors) ? frontData.authors : []
  if (authorsList.length === 0) {
    addError('authors', 'Debe haber al menos un autor registrado (<contrib-group>).', true)
  }

  const authorErrors = authorsList.map((author, idx) => {
    const errs = {}
    if (!String(author.givenNames || '').trim()) {
      errs.givenNames = `Nombre/s obligatorio para el autor #${idx + 1}.`
      errs.givenNamesRequired = true
    }
    if (!String(author.surname || '').trim()) {
      errs.surname = `Apellido obligatorio para el autor #${idx + 1}.`
      errs.surnameRequired = true
    }
    const orcid = String(author.orcid || '').trim()
    if (orcid && !ORCID_REGEX.test(orcid)) {
      errs.orcid = 'ORCID inválido (formato: 0000-0000-0000-0000).'
    }
    const email = String(author.email || '').trim()
    if (email && !EMAIL_REGEX.test(email)) {
      errs.email = 'Formato de correo electrónico inválido.'
    }
    return errs
  })

  const list = [
    ...Object.values(fields),
    ...authorErrors.flatMap((ae) => [ae.givenNames, ae.surname, ae.orcid, ae.email].filter(Boolean)),
  ]

  return { fields, requiredKeys, authors: authorErrors, list }
}

// Perfil estándar de Salud Colectiva (UNLa)
export const PRESET_SALUD_COLECTIVA = {
  articleType: 'research-article',
  dtdVersion: '1.1',
  spsVersion: 'sps-1.9',
  xmlLang: 'es',
  journalTitle: 'Salud Colectiva',
  journalAbbrev: 'Salud Colect',
  journalIdNlmTa: 'Salud Colect',
  journalIdPublisher: 'scol',
  issnPpub: '1669-2381',
  issnEpub: '1851-8265',
  publisherName: 'Universidad Nacional de Lanús',
  doi: '10.18294/sc.2026.6101',
  publisherId: '6101',
  subject: 'Artículos',
  volume: '22',
  issue: '',
  elocationId: 'e6101',
  pubDay: '09',
  pubMonth: '09',
  pubYear: '2026',
  collectionYear: '2026',
  historyReceivedDay: '15',
  historyReceivedMonth: '02',
  historyReceivedYear: '2026',
  historyAcceptedDay: '16',
  historyAcceptedMonth: '06',
  historyAcceptedYear: '2026',
  historyPubDay: '09',
  historyPubMonth: '09',
  historyPubYear: '2026',
  licenseType: 'open-access',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  licenseText: 'Este es un artículo publicado en acceso abierto bajo una licencia Creative Commons',
  copyrightStatement: '© 2026 Universidad Nacional de Lanús',
}

// Perfil genérico multirevista
export const PRESET_GENERICO = {
  articleType: 'research-article',
  dtdVersion: '1.1',
  spsVersion: 'sps-1.9',
  xmlLang: 'es',
  journalTitle: 'Nombre de la Revista',
  journalAbbrev: 'Nom Rev',
  journalIdNlmTa: 'Nom Rev',
  journalIdPublisher: 'nrev',
  issnPpub: '0000-0000',
  issnEpub: '0000-0000',
  publisherName: 'Editorial Universitaria',
  doi: '10.xxxx/xxxx',
  publisherId: '0001',
  subject: 'Artículos',
  volume: '1',
  issue: '1',
  elocationId: 'e0001',
  pubDay: '01',
  pubMonth: '01',
  pubYear: new Date().getFullYear().toString(),
  collectionYear: new Date().getFullYear().toString(),
  historyReceivedDay: '01',
  historyReceivedMonth: '01',
  historyReceivedYear: new Date().getFullYear().toString(),
  historyAcceptedDay: '01',
  historyAcceptedMonth: '06',
  historyAcceptedYear: new Date().getFullYear().toString(),
  historyPubDay: '01',
  historyPubMonth: '07',
  historyPubYear: new Date().getFullYear().toString(),
  licenseType: 'open-access',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  licenseText: 'Este es un artículo publicado en acceso abierto bajo una licencia Creative Commons',
  copyrightStatement: `© ${new Date().getFullYear()} Editorial Universitaria`,
}

