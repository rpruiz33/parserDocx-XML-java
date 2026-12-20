import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import './index.css'
import logoUnla from './assets/unla-logo.png'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080'

/**
 * Componente reutilizable para inputs que adaptan su ancho
 * automáticamente a la longitud de su texto y reciben clases CSS consistentes.
 */
function AutoInput({ value = '', placeholder = '', minChars = 10, type = 'text', onChange, className = '', ...props }) {
  const currentText = String(value || placeholder || '')
  const widthChars = Math.max(currentText.length + 2, minChars)

  return (
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      className={`auto-input ${className}`.trim()}
      style={{
        width: `${widthChars}ch`,
        maxWidth: '100%',
        boxSizing: 'border-box'
      }}
      {...props}
    />
  )
}

/**
 * Etiqueta de campo editorial con chip visual de tag XML y descripción.
 */
function FieldLabel({ title, tag, hint, required }) {
  return (
    <div className="field-label-header">
      <span className="field-label-title">
        {title}
        {required && <span className="field-required">*</span>}
      </span>
      {tag && <code className="field-tag-badge">{tag}</code>}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  )
}

/**
 * Resaltador de sintaxis XML procesado línea por línea para evitar bloqueos
 * en el hilo de UI con XMLs grandes (> 100 KB). Soporta declaraciones,
 * comentarios, etiquetas JATS, atributos, valores entrecomillados y búsqueda.
 */
function highlightXmlLine(rawLine) {
  // Escapar entidades HTML
  let line = rawLine
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  // Declaración XML <?xml ... ?>
  line = line.replace(/(&lt;\?[a-zA-Z0-9_\-:]+)(.*?)(\?&gt;)/g,
    '<span class="xml-decl">$1$2$3</span>')

  // Comentario XML <!-- ... -->
  line = line.replace(/(&lt;!--)(.*?)(--&gt;)/g,
    '<span class="xml-cmt">$1$2$3</span>')

  // DOCTYPE
  line = line.replace(/(&lt;!DOCTYPE[^&]*&gt;)/g,
    '<span class="xml-doc">$1</span>')

  // Etiqueta de apertura/cierre con atributos (todo en una línea)
  line = line.replace(/(&lt;\/?[a-zA-Z0-9_\-:]+)([^&]*)(&gt;|\/&gt;)/g,
    (m, tag, attrs, close) => {
      const styledAttrs = attrs.replace(
        /([a-zA-Z0-9_\-:]+)=("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g,
        '<span class="xml-attr">$1</span>=<span class="xml-val">$2</span>'
      )
      return `<span class="xml-tag">${tag}</span>${styledAttrs}<span class="xml-tag">${close}</span>`
    })

  return line
}

function highlightXml(xml, searchQuery = '') {
  if (!xml) return ''

  // Procesar línea por línea para evitar regex globales sobre strings de 300K+
  const lines = xml.split('\n')
  let result = lines.map(highlightXmlLine).join('\n')

  // Resaltado de búsqueda (solo si hay query)
  if (searchQuery && searchQuery.trim().length > 1) {
    try {
      const escapedQuery = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const regex = new RegExp(`(?![^<]*>)(${escapedQuery})`, 'gi')
      result = result.replace(regex, '<mark class="xml-search-match">$1</mark>')
    } catch {
      // Expresión regular inválida: ignorar sin crashear
    }
  }

  return result
}

function stripExtension(name) {
  if (!name) return 'documento'
  const idx = name.lastIndexOf('.')
  return idx > 0 ? name.slice(0, idx) : name
}

function getXmlTagValue(xml, tagName) {
  if (!xml) return ''
  try {
    const document = new DOMParser().parseFromString(xml, 'application/xml')
    const node = Array.from(document.getElementsByTagName('*')).find((element) => element.localName === tagName)
    return node?.textContent?.trim() || ''
  } catch (e) {
    return ''
  }
}

function firstDescendant(element, tagName) {
  return Array.from(element?.getElementsByTagName('*') || [])
    .find((node) => node.localName === tagName) || null
}

function descendants(element, tagName) {
  return Array.from(element?.getElementsByTagName('*') || [])
    .filter((node) => node.localName === tagName)
}

function elementText(element) {
  return element?.textContent?.replace(/\s+/g, ' ').trim() || ''
}

function formatAffiliation(affiliation) {
  if (!affiliation) return ''

  const institutions = descendants(affiliation, 'institution').map(elementText).filter(Boolean)
  const locations = ['city', 'state', 'country']
    .flatMap((tag) => descendants(affiliation, tag).map(elementText))
    .filter(Boolean)
  const values = [...new Set([...institutions, ...locations])]
  return values.length ? values.join(', ') : elementText(affiliation)
}

function parseAuthorsFromXml(xmlText) {
  if (!xmlText || typeof DOMParser === 'undefined') return []

  try {
    const document = new DOMParser().parseFromString(xmlText, 'application/xml')
    if (document.querySelector('parsererror')) return []

    const allElements = Array.from(document.getElementsByTagName('*'))
    const affiliationsById = new Map(
      allElements
        .filter((element) => element.localName === 'aff' && element.getAttribute('id'))
        .map((element) => [element.getAttribute('id'), element]),
    )
    const globalEmails = allElements
      .filter((element) => element.localName === 'email')
      .map(elementText)
      .filter(Boolean)
    const contribs = allElements.filter(
      (element) => element.localName === 'contrib' && element.getAttribute('contrib-type') === 'author',
    )

    return contribs.map((contrib, index) => {
      const givenNames = elementText(firstDescendant(contrib, 'given-names'))
      const surname = elementText(firstDescendant(contrib, 'surname'))
      const orcid = elementText(firstDescendant(contrib, 'contrib-id'))
      const directEmail = elementText(firstDescendant(contrib, 'email'))
      const inlineAffiliations = descendants(contrib, 'aff')
      const referencedAffiliations = descendants(contrib, 'xref')
        .filter((xref) => xref.getAttribute('ref-type') === 'aff')
        .map((xref) => affiliationsById.get(xref.getAttribute('rid')))
        .filter(Boolean)
      const affiliations = [...inlineAffiliations, ...referencedAffiliations]
      const affiliation = [...new Set(affiliations.map(formatAffiliation).filter(Boolean))].join('; ')

      const affiliationEmail = affiliations
        .map((aff) => elementText(firstDescendant(aff, 'email')))
        .find(Boolean) || ''
      const email = directEmail || affiliationEmail || globalEmails[index] || ''

      return {
        givenNames,
        surname,
        orcid,
        email,
        affiliation,
      }
    }).filter((author) => author.givenNames || author.surname || author.email || author.affiliation)
  } catch (e) {
    return []
  }
}

// Licencias Creative Commons predefinidas
const CC_LICENSES = {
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

function toComparableDate(day, month, year) {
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

function validateDateGroup(day, month, year, label, required = false) {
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

function validateFrontMetadata(frontData) {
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
const PRESET_SALUD_COLECTIVA = {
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
const PRESET_GENERICO = {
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

// Valores por defecto iniciales
const defaultFrontValues = {
  ...PRESET_SALUD_COLECTIVA,
  articleTitle: 'Sin título',
  subtitle: '',
  transTitleEn: '',
  abstractEs: '',
  abstractEn: '',
  keywordsEs: [],
  keywordsEn: [],
  authors: [],
}

export default function App() {
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [xml, setXml] = useState('')
  const [imageCount, setImageCount] = useState(0)
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(false)
  const [downloadingByArticleId, setDownloadingByArticleId] = useState(false)

  // Estado del Formulario de Edición del <front> (4 Bloques)
  const [front, setFront] = useState(null)
  const [loadingFront, setLoadingFront] = useState(false)
  const [applyingFront, setApplyingFront] = useState(false)
  const [exportingXml, setExportingXml] = useState(false)
  const [copied, setCopied] = useState(false)
  const [wantsToEdit, setWantsToEdit] = useState(false)
  const [frontValidationAttempted, setFrontValidationAttempted] = useState(false)

  // Estado para Registros en Base de Datos
  const [dbDocs, setDbDocs] = useState([])
  const [articulosDb, setArticulosDb] = useState([])
  const [currentArticuloId, setCurrentArticuloId] = useState(null)
  const [loadingDb, setLoadingDb] = useState(false)
  const [savingDb, setSavingDb] = useState(false)
  const [dbError, setDbError] = useState(null)

  // Estado para Auditoría de Conformidad PMC & SciELO
  const [complianceReport, setComplianceReport] = useState(null)
  const [auditingCompliance, setAuditingCompliance] = useState(false)
  const [showPmcDetails, setShowPmcDetails] = useState(false)
  const [showScieloDetails, setShowScieloDetails] = useState(false)

  // Estado para el Visor / Editor interactivo de XML
  const [editorMode, setEditorMode] = useState('preview') // 'preview' | 'edit'
  const [rawXmlDraft, setRawXmlDraft] = useState('')
  const [rawXmlError, setRawXmlError] = useState('')
  const [rawXmlSaved, setRawXmlSaved] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [wrapLines, setWrapLines] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)

  // Estado de Autenticación / Sesión de Usuario
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('docx_jats_user')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('docx_jats_token') || '')
  const [showLoginModal, setShowLoginModal] = useState(false)
  const [authTab, setAuthTab] = useState('login') // 'login' | 'register'
  const [loginForm, setLoginForm] = useState({ username: '', password: '' })
  const [registerForm, setRegisterForm] = useState({ email: '', password: '', confirmPassword: '', doi: '', otraRevista: false, orcid: '' })
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [showRegisterPassword, setShowRegisterPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')
  const isEditor = currentUser?.rol === 'ROLE_EDITOR'
  const isAdmin = currentUser?.rol === 'ROLE_ADMIN'
  const canViewDb = isEditor || isAdmin
  const [adminUsers, setAdminUsers] = useState([])
  const [adminSummary, setAdminSummary] = useState(null)
  const [loadingAdmin, setLoadingAdmin] = useState(false)
  const [adminError, setAdminError] = useState('')

  useEffect(() => {
    if (!isEditor) {
      setWantsToEdit(false)
      setEditorMode('preview')
    }
    if (isAdmin) {
      setXml('')
      setFront(null)
      setComplianceReport(null)
      setFile(null)
    }
  }, [isEditor, isAdmin])

  const requireEditorAccess = () => {
    if (!currentUser) {
      setAuthError('')
      setShowLoginModal(true)
      setStatus({ type: 'error', message: 'Debés iniciar sesión como Editor para convertir, generar o editar XML.' })
      return false
    }
    if (!isEditor) {
      setStatus({ type: 'error', message: 'Solo los usuarios con rol Editor pueden editar, generar o convertir XML.' })
      return false
    }
    return true
  }

  // Verificar validez del token al cargar la aplicación
  useEffect(() => {
    if (authToken) {
      fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${authToken}` }
      })
        .then((res) => {
          if (!res.ok) throw new Error('Sesión inválida')
          return res.json()
        })
        .then((data) => {
          setCurrentUser(data)
          localStorage.setItem('docx_jats_user', JSON.stringify(data))
        })
        .catch(() => {
          setCurrentUser(null)
          setAuthToken('')
          localStorage.removeItem('docx_jats_token')
          localStorage.removeItem('docx_jats_user')
        })
    }
  }, [authToken])

  const handleLoginSubmit = async (e) => {
    e.preventDefault()
    if (!loginForm.username || !loginForm.password) {
      setAuthError('Ingresá usuario y contraseña')
      return
    }
    setAuthLoading(true)
    setAuthError('')
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Credenciales inválidas')
      }
      setAuthToken(data.token)
      setCurrentUser(data)
      localStorage.setItem('docx_jats_token', data.token)
      localStorage.setItem('docx_jats_user', JSON.stringify(data))
      setShowLoginModal(false)
      setLoginForm({ username: '', password: '' })
      setStatus({ type: 'ok', message: `¡Bienvenido/a, ${data.nombreCompleto}!` })
    } catch (err) {
      setAuthError(err.message)
    } finally {
      setAuthLoading(false)
    }
  }

  const handleRegisterSubmit = async (e) => {
    e.preventDefault()
    if (!registerForm.email || !registerForm.password) {
      setAuthError('Ingresá correo electrónico y contraseña')
      return
    }
    if (registerForm.password !== registerForm.confirmPassword) {
      setAuthError('Las contraseñas no coinciden')
      return
    }
    if (!registerForm.doi.trim()) {
      setAuthError('Ingresá un DOI válido (ej. 10.18294/sc.2026.5939)')
      return
    }
    if (registerForm.otraRevista && !registerForm.orcid.trim()) {
      setAuthError('Si pertenecés a otra revista, el ORCID es obligatorio')
      return
    }
    setAuthLoading(true)
    setAuthError('')
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: registerForm.email,
          password: registerForm.password,
          doi: registerForm.doi,
          otraRevista: registerForm.otraRevista,
          orcid: registerForm.otraRevista ? registerForm.orcid : '',
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Error al registrar usuario')
      }
      setAuthToken(data.token)
      setCurrentUser(data)
      localStorage.setItem('docx_jats_token', data.token)
      localStorage.setItem('docx_jats_user', JSON.stringify(data))
      setShowLoginModal(false)
      setRegisterForm({ email: '', password: '', confirmPassword: '', doi: '', otraRevista: false, orcid: '' })
      setStatus({ type: 'ok', message: `¡Cuenta creada con éxito! Bienvenido/a, ${data.nombreCompleto || data.username}` })
    } catch (err) {
      setAuthError(err.message)
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLogout = async () => {
    try {
      if (authToken) {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        })
      }
    } catch (e) {
      // ignorar error en logout
    } finally {
      setCurrentUser(null)
      setAuthToken('')
      localStorage.removeItem('docx_jats_token')
      localStorage.removeItem('docx_jats_user')
      setStatus({ type: 'ok', message: 'Sesión cerrada correctamente' })
    }
  }

  const xmlLines = useMemo(() => (xml ? xml.split('\n') : []), [xml])
  const matchCount = useMemo(() => {
    if (!searchQuery.trim() || !xml) return 0
    try {
      const escaped = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const matches = xml.match(new RegExp(escaped, 'gi'))
      return matches ? matches.length : 0
    } catch {
      return 0
    }
  }, [xml, searchQuery])

  const highlightedLines = useMemo(() => {
    if (!xml) return []
    const lines = xml.split('\n')
    let searchRegex = null
    if (searchQuery && searchQuery.trim().length > 1) {
      try {
        const escaped = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        searchRegex = new RegExp(`(?![^<]*>)(${escaped})`, 'gi')
      } catch {
        searchRegex = null
      }
    }
    return lines.map((rawLine) => {
      let hl = highlightXmlLine(rawLine)
      if (searchRegex) {
        try {
          hl = hl.replace(searchRegex, '<mark class="xml-search-match">$1</mark>')
        } catch {
          // ignorar regex error
        }
      }
      return hl
    })
  }, [xml, searchQuery])

  const runComplianceAudit = useCallback(async (xmlToAudit) => {
    if (!xmlToAudit) {
      setComplianceReport(null)
      return
    }
    setAuditingCompliance(true)
    try {
      const res = await fetch(`${API_BASE}/api/compliance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ xml: xmlToAudit }),
      })
      if (res.ok) {
        const data = await res.json()
        setComplianceReport(data)
      }
    } catch (err) {
      console.warn('Error al verificar conformidad:', err)
    } finally {
      setAuditingCompliance(false)
    }
  }, [])

  const handleSaveRawXml = () => {
    if (!rawXmlDraft.trim()) {
      setRawXmlError('El contenido XML no puede estar vacío.')
      return
    }
    try {
      const doc = new DOMParser().parseFromString(rawXmlDraft, 'application/xml')
      const parseError = doc.querySelector('parsererror')
      if (parseError) {
        setRawXmlError(`Error de sintaxis XML: ${parseError.textContent.slice(0, 160)}`)
        return
      }
      setXml(rawXmlDraft)
      setRawXmlError('')
      setRawXmlSaved(true)
      setTimeout(() => setRawXmlSaved(false), 3000)
      loadFrontFields(rawXmlDraft)
      runComplianceAudit(rawXmlDraft)
      setStatus({ type: 'ok', message: 'XML modificado y sincronizado con éxito con los metadatos' })
    } catch (e) {
      setRawXmlError(`Error al procesar el XML: ${e.message}`)
    }
  }

  const inputRef = useRef(null)

  const pickFile = useCallback((f) => {
    if (!f) return
    if (!f.name.toLowerCase().endsWith('.docx')) {
      setStatus({ type: 'error', message: 'El archivo debe ser .docx' })
      return
    }
    setFile(f)
    setXml('')
    setFront(null)
    setStatus(null)
    setComplianceReport(null)
    setWantsToEdit(false)
  }, [])

  const onDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    pickFile(e.dataTransfer.files?.[0])
  }

  const handlePreview = async () => {
    if (!requireEditorAccess()) return
    if (!file) return
    setLoading(true)
    setStatus(null)
    setFront(null)
    setWantsToEdit(false)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch(`${API_BASE}/api/convert/preview`, {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        body: form,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error al convertir')
      setXml(data.xml)
      setImageCount(data.imageCount || 0)
      setCurrentArticuloId(data.articuloId || null)
      setStatus({ type: 'ok', message: `Conversión lista · Guardado automáticamente en BD · ${data.imageCount} imagen(es) detectada(s)` })
      await loadFrontFields(data.xml, data.metadata)
      runComplianceAudit(data.xml)
      await fetchDbDocs()
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setLoading(false)
    }
  }

  const loadFrontFields = async (xmlText, directMetadata = {}) => {
    setLoadingFront(true)
    try {
      let data = {}
      try {
        const res = await fetch(`${API_BASE}/api/convert/front-fields`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({ xml: xmlText }),
        })
        if (res.ok) {
          data = await res.json()
        }
      } catch (e) {
        console.warn('Falló el endpoint front-fields, extrayendo datos directo del XML.', e)
      }

      const parsedFromXml = {
        journalTitle: getXmlTagValue(xmlText, 'journal-title'),
        publisherName: getXmlTagValue(xmlText, 'publisher-name'),
        articleTitle: getXmlTagValue(xmlText, 'article-title'),
        subtitle: getXmlTagValue(xmlText, 'subtitle'),
        transTitleEn: getXmlTagValue(xmlText, 'trans-title'),
        abstractEs: getXmlTagValue(xmlText, 'abstract'),
        abstractEn: getXmlTagValue(xmlText, 'trans-abstract'),
        copyrightStatement: getXmlTagValue(xmlText, 'copyright-statement'),
        authors: parseAuthorsFromXml(xmlText),
      }

      const parsedAuthors = parsedFromXml.authors || []
      const rawAuthors = (data.authors && data.authors.length)
        ? data.authors 
        : ((directMetadata?.authors && directMetadata.authors.length)
            ? directMetadata.authors 
            : parsedAuthors)

      const normalizedAuthors = (rawAuthors || []).map((author, index) => {
        const parsedAuthor = parsedAuthors[index] || {}
        const realEmail = author.email || parsedAuthor.email || ''
        return {
          ...parsedAuthor,
          ...author,
          affiliation: author.affiliation || parsedAuthor.affiliation || '',
          email: realEmail,
        }
      })

      const mergedFront = {
        // Bloque 1
        articleType: data.articleType || defaultFrontValues.articleType,
        // Bloque 2
        dtdVersion: data.dtdVersion || defaultFrontValues.dtdVersion,
        spsVersion: data.spsVersion || defaultFrontValues.spsVersion,
        xmlLang: data.xmlLang || defaultFrontValues.xmlLang,
        // Bloque 3
        journalTitle: data.journalTitle || directMetadata?.journalTitle || parsedFromXml.journalTitle || defaultFrontValues.journalTitle,
        journalAbbrev: data.journalAbbrev || defaultFrontValues.journalAbbrev,
        journalIdNlmTa: data.journalIdNlmTa || defaultFrontValues.journalIdNlmTa,
        journalIdPublisher: data.journalIdPublisher || defaultFrontValues.journalIdPublisher,
        publisherName: data.publisherName || directMetadata?.publisherName || parsedFromXml.publisherName || defaultFrontValues.publisherName,
        issnPpub: data.issnPpub || directMetadata?.issnPpub || defaultFrontValues.issnPpub,
        issnEpub: data.issnEpub || directMetadata?.issnEpub || defaultFrontValues.issnEpub,
        doi: data.doi || directMetadata?.doi || defaultFrontValues.doi,
        publisherId: data.publisherId || directMetadata?.publisherId || defaultFrontValues.publisherId,
        subject: data.subject || defaultFrontValues.subject,
        // Bloque 4
        pubDay: data.pubDay || directMetadata?.pubDay || defaultFrontValues.pubDay,
        pubMonth: data.pubMonth || directMetadata?.pubMonth || defaultFrontValues.pubMonth,
        pubYear: data.pubYear || directMetadata?.pubYear || defaultFrontValues.pubYear,
        collectionYear: data.collectionYear || defaultFrontValues.collectionYear,
        volume: data.volume || defaultFrontValues.volume,
        issue: data.issue || defaultFrontValues.issue,
        elocationId: data.elocationId || defaultFrontValues.elocationId,
        historyReceivedDay: data.historyReceivedDay || defaultFrontValues.historyReceivedDay,
        historyReceivedMonth: data.historyReceivedMonth || defaultFrontValues.historyReceivedMonth,
        historyReceivedYear: data.historyReceivedYear || defaultFrontValues.historyReceivedYear,
        historyAcceptedDay: data.historyAcceptedDay || defaultFrontValues.historyAcceptedDay,
        historyAcceptedMonth: data.historyAcceptedMonth || defaultFrontValues.historyAcceptedMonth,
        historyAcceptedYear: data.historyAcceptedYear || defaultFrontValues.historyAcceptedYear,
        historyPubDay: data.historyPubDay || defaultFrontValues.historyPubDay,
        historyPubMonth: data.historyPubMonth || defaultFrontValues.historyPubMonth,
        historyPubYear: data.historyPubYear || defaultFrontValues.historyPubYear,
        licenseType: data.licenseType || defaultFrontValues.licenseType,
        licenseUrl: data.licenseUrl || directMetadata?.licenseUrl || defaultFrontValues.licenseUrl,
        licenseText: data.licenseText || defaultFrontValues.licenseText,
        copyrightStatement: data.copyrightStatement || directMetadata?.copyrightStatement || parsedFromXml.copyrightStatement || defaultFrontValues.copyrightStatement,
        // Bloque 5
        articleTitle: data.articleTitle || directMetadata?.articleTitle || parsedFromXml.articleTitle || defaultFrontValues.articleTitle,
        subtitle: data.subtitle || directMetadata?.subtitle || parsedFromXml.subtitle || defaultFrontValues.subtitle,
        transTitleEn: data.transTitle || directMetadata?.transTitleEn || parsedFromXml.transTitleEn || defaultFrontValues.transTitleEn,
        abstractEs: data.abstractText || directMetadata?.abstractEs || parsedFromXml.abstractEs || defaultFrontValues.abstractEs,
        abstractEn: data.transAbstractText || directMetadata?.abstractEn || parsedFromXml.abstractEn || defaultFrontValues.abstractEn,
        keywordsEs: (data.keywordsEs && data.keywordsEs.length) ? data.keywordsEs : (directMetadata?.keywordsEs || []),
        keywordsEn: (data.keywordsEn && data.keywordsEn.length) ? data.keywordsEn : (directMetadata?.keywordsEn || []),
        authors: normalizedAuthors,
      }

      setFront(mergedFront)
      setFrontValidationAttempted(false)
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setLoadingFront(false)
    }
  }

  const updateFrontField = (key, value) => {
    setFront((prev) => ({ ...prev, [key]: value }))
  }

  const applyPreset = (presetKey) => {
    const preset = presetKey === 'salud-colectiva' ? PRESET_SALUD_COLECTIVA : PRESET_GENERICO
    setFront((prev) => ({
      ...prev,
      ...preset,
    }))
    setStatus({ type: 'ok', message: `Plantilla aplicada: ${presetKey === 'salud-colectiva' ? 'Salud Colectiva (UNLa)' : 'Revista Científica Genérica'}` })
  }

  const handleLicensePresetChange = (key) => {
    const lic = CC_LICENSES[key]
    if (lic) {
      setFront((prev) => ({
        ...prev,
        licenseUrl: lic.url,
        licenseText: lic.text,
      }))
    }
  }

  const updateAuthorField = (index, key, value) => {
    setFront((prev) => {
      const authors = prev.authors.map((a, i) => {
        if (i === index) {
          return { ...a, [key]: value }
        }
        return a
      })
      return { ...prev, authors }
    })
  }

  const addAuthor = () => {
    setFront((prev) => ({
      ...prev,
      authors: [
        ...prev.authors,
        { givenNames: '', surname: '', orcid: '', email: '', affiliation: '' },
      ],
    }))
  }

  const removeAuthor = (index) => {
    setFront((prev) => ({
      ...prev,
      authors: prev.authors.filter((_, i) => i !== index),
    }))
  }

  const splitKeywords = (value) => {
    if (Array.isArray(value)) return value
    return (value || '')
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)
  }

  const frontValidation = useMemo(() => validateFrontMetadata(front), [front])

  const getFrontFieldError = (key) => {
    const msg = frontValidation.fields[key]
    if (!msg) return null
    if (frontValidation.requiredKeys.has(key) && !frontValidationAttempted) return null
    return msg
  }

  const getAuthorFieldError = (index, key) => {
    const errs = frontValidation.authors[index]
    if (!errs || !errs[key]) return null
    const isReq = (key === 'givenNames' && errs.givenNamesRequired) || (key === 'surname' && errs.surnameRequired)
    if (isReq && !frontValidationAttempted) return null
    return errs[key]
  }

  const handleApplyFront = async () => {
    if (!requireEditorAccess()) return
    if (!front || !xml) return
    setFrontValidationAttempted(true)
    if (frontValidation.list.length > 0) {
      setStatus({
        type: 'error',
        message: `Revisá los metadatos antes de aplicar (${frontValidation.list.length} error${frontValidation.list.length === 1 ? '' : 'es'} de validación).`,
      })
      return
    }
    setApplyingFront(true)
    setStatus(null)
    try {
      const payload = {
        ...front,
        keywordsEs: splitKeywords(front.keywordsEs),
        keywordsEn: splitKeywords(front.keywordsEn),
        transTitle: front.transTitleEn || front.transTitle,
        abstractText: front.abstractEs || front.abstractText,
        transAbstractText: front.abstractEn || front.transAbstractText,
      }
      const res = await fetch(`${API_BASE}/api/convert/apply-front`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ xml, front: payload }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No se pudo aplicar la edición')
      setXml(data.xml)
      runComplianceAudit(data.xml)
      if (data.valid) {
        setStatus({ type: 'ok', message: 'Cambios aplicados con éxito · El XML cumple con la estructura requerida' })
      } else {
        setStatus({
          type: 'error',
          message: `Cambios aplicados con advertencias: ${data.validationErrors?.join('; ') || ''}`,
        })
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setApplyingFront(false)
    }
  }

  const handleExportEditedXml = async () => {
    if (!requireEditorAccess()) return
    if (!xml) return
    setExportingXml(true)
    setStatus(null)
    try {
      const baseName = stripExtension(file?.name)
      const res = await fetch(`${API_BASE}/api/convert/export-xml`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ xml, filename: baseName }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'No se pudo exportar el XML')
      }
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `${baseName}-jats-editado.xml`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      setStatus({ type: 'ok', message: 'XML editado descargado con éxito' })
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setExportingXml(false)
    }
  }

  const handleCopyXml = async () => {
    if (!xml) return
    try {
      await navigator.clipboard.writeText(xml)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch (e) {
      setStatus({ type: 'error', message: 'No se pudo copiar el XML al portapapeles' })
    }
  }

  const handleDownload = async () => {
    if (!requireEditorAccess()) return
    let xmlToDownload = xml
    if (!xmlToDownload) {
      if (!file) return
      setLoading(true)
      setStatus(null)
      try {
        const form = new FormData()
        form.append('file', file)
        const res = await fetch(`${API_BASE}/api/convert/preview`, {
          method: 'POST',
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
          body: form,
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Error al convertir')
        setXml(data.xml)
        setImageCount(data.imageCount || 0)
        setCurrentArticuloId(data.articuloId || null)
        xmlToDownload = data.xml
        await loadFrontFields(data.xml, data.metadata)
        runComplianceAudit(data.xml)
        await fetchDbDocs()
      } catch (err) {
        setStatus({ type: 'error', message: err.message })
        return
      } finally {
        setLoading(false)
      }
    }

    if (!xmlToDownload) return

    const baseName = stripExtension(file?.name || 'documento')
    const blob = new Blob([xmlToDownload], { type: 'application/xml;charset=utf-8' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `${baseName}-jats.xml`)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)

    const linesCount = xmlToDownload.split('\n').length
    setStatus({
      type: 'ok',
      message: `XML descargado con éxito (${linesCount.toLocaleString()} líneas, idéntico al visor de pantalla).`,
    })
  }

  async function getJatsXmlAxios(idToFetch) {
    const id = idToFetch
    if (!id || !id.trim()) {
      setStatus({ type: 'error', message: 'No se pudo detectar el ID del artículo' })
      return
    }

    setDownloadingByArticleId(true)
    setStatus(null)
    window.history.pushState({}, '', `/jats/${id}`)

    try {
      const response = await axios.post(
        `${API_BASE}/jats`,
        { articleId: id },
        { responseType: 'blob' }
      )

      const blob = new Blob([response.data], { type: 'application/xml' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `article-${id}-jats.xml`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)

      setStatus({ type: 'ok', message: `JATS XML del artículo ${id} descargado con éxito` })
    } catch (error) {
      if (error.response && error.response.data) {
        const reader = new FileReader()
        reader.onload = () => {
          try {
            const errorJson = JSON.parse(reader.result)
            setStatus({ type: 'error', message: errorJson.error || 'Error procesando la solicitud' })
          } catch (e) {
            setStatus({ type: 'error', message: 'Error al procesar la respuesta del servidor' })
          }
        }
        reader.readAsText(error.response.data)
      } else {
        setStatus({ type: 'error', message: error.message || 'Error de conexión con el servidor' })
      }
    } finally {
      setDownloadingByArticleId(false)
    }
  }

  // -----------------------------------------------------------------
  // Operaciones con la Base de Datos (/api/documentos)
  // -----------------------------------------------------------------
  const fetchDbDocs = useCallback(async () => {
    if (!authToken || !canViewDb) {
      setDbDocs([])
      setArticulosDb([])
      setDbError(null)
      return
    }
    setLoadingDb(true)
    setDbError(null)
    try {
      const [docsRes, artsRes] = await Promise.all([
        fetch(`${API_BASE}/api/documentos`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${API_BASE}/api/articulos`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ])
      if (docsRes.ok) {
        const data = await docsRes.json()
        setDbDocs(Array.isArray(data) ? data : [])
      } else {
        const err = await docsRes.json().catch(() => ({}))
        setDbError(err.error || `Error HTTP ${docsRes.status} al consultar la base de datos`)
      }
      if (artsRes.ok) {
        const artsData = await artsRes.json()
        setArticulosDb(Array.isArray(artsData) ? artsData : [])
      }
    } catch (err) {
      console.warn('No se pudo conectar con la base de datos:', err)
      setDbError('No se pudo conectar con la base de datos. Asegurate de que el servicio esté iniciado en tu máquina.')
    } finally {
      setLoadingDb(false)
    }
  }, [authToken, canViewDb])

  useEffect(() => {
    fetchDbDocs()
  }, [fetchDbDocs])

  const fetchAdminData = useCallback(async () => {
    if (!authToken || !isAdmin) {
      setAdminUsers([])
      setAdminSummary(null)
      setAdminError('')
      return
    }
    setLoadingAdmin(true)
    setAdminError('')
    try {
      const [usersRes, summaryRes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/usuarios`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${API_BASE}/api/admin/resumen`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ])
      if (!usersRes.ok) {
        const err = await usersRes.json().catch(() => ({}))
        throw new Error(err.error || 'No se pudieron cargar los usuarios')
      }
      const usersData = await usersRes.json()
      setAdminUsers(Array.isArray(usersData) ? usersData : [])
      if (summaryRes.ok) {
        setAdminSummary(await summaryRes.json())
      }
    } catch (err) {
      setAdminError(err.message)
    } finally {
      setLoadingAdmin(false)
    }
  }, [authToken, isAdmin])

  useEffect(() => {
    fetchAdminData()
  }, [fetchAdminData])

  const handleToggleUserActive = async (user) => {
    if (!isAdmin || !authToken) return
    try {
      const res = await fetch(`${API_BASE}/api/admin/usuarios/${user.id}/activo`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ activo: !user.activo }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar el estado')
      setStatus({ type: 'ok', message: `Usuario "${user.username}" ${data.activo ? 'activado' : 'desactivado'}` })
      await fetchAdminData()
    } catch (err) {
      setAdminError(err.message)
    }
  }

  const handleChangeUserRole = async (user, nuevoRol) => {
    if (!isAdmin || !authToken) return
    try {
      const res = await fetch(`${API_BASE}/api/admin/usuarios/${user.id}/rol`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ rol: nuevoRol }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'No se pudo cambiar el rol')
      setStatus({ type: 'ok', message: `Rol de "${user.username}" actualizado a ${nuevoRol === 'ROLE_ADMIN' ? 'Administrador' : 'Editor'}` })
      await fetchAdminData()
    } catch (err) {
      setAdminError(err.message)
    }
  }

  const handleSaveToDb = async () => {
    if (!requireEditorAccess()) return
    if (!xml) return
    setSavingDb(true)
    setStatus(null)
    try {
      const baseName = file?.name || 'documento.xml'
      const match = baseName.match(/\d+/)
      const extractedId = front?.publisherId || (match ? match[0] : '')

      const isValidXml = Boolean(complianceReport?.pmcApto && (complianceReport?.scieloApto ?? complianceReport?.redalycApto))
      const res = await fetch(`${API_BASE}/api/documentos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          nombreArchivo: baseName,
          codigoArticulo: extractedId,
          xml,
          esValido: isValidXml,
          articuloId: currentArticuloId,
        }),
      })

      if (!res.ok) {
        const errData = await res.json()
        throw new Error(errData.error || 'Error al guardar en base de datos')
      }

      const guardado = await res.json()
      setStatus({
        type: 'ok',
        message: `✓ XML guardado con éxito en la base de datos (Registro ID: #${guardado.id})`,
      })
      await fetchDbDocs()
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setSavingDb(false)
    }
  }

  const handleLoadFromDb = async (doc) => {
    if (!doc || !doc.id || !canViewDb) return
    // Siempre cargar el documento completo via GET /api/documentos/{id}
    // para garantizar que el contenidoXml no esté truncado por carga lazy del @Lob
    setStatus({ type: 'ok', message: `Cargando XML #${doc.id} desde la base de datos…` })
    try {
      const res = await fetch(`${API_BASE}/api/documentos/${doc.id}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      })
      if (!res.ok) throw new Error(`Error HTTP ${res.status}`)
      const fullDoc = await res.json()
      if (!fullDoc.contenidoXml) throw new Error('El registro no contiene XML válido')
      setXml(fullDoc.contenidoXml)
      setWantsToEdit(false)
      setStatus({
        type: 'ok',
        message: `XML del artículo cargado desde la base de datos (ID: #${fullDoc.id} · ${fullDoc.nombreArchivo})`,
      })
      await loadFrontFields(fullDoc.contenidoXml)
      runComplianceAudit(fullDoc.contenidoXml)
    } catch (err) {
      setStatus({ type: 'error', message: `No se pudo cargar el XML #${doc.id}: ${err.message}` })
    }
  }

  const handleDownloadFromDb = async (doc) => {
    if (!doc || !doc.id || !canViewDb) return
    try {
      const res = await fetch(`${API_BASE}/api/documentos/${doc.id}/xml`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      })
      if (!res.ok) throw new Error(`Error HTTP ${res.status}`)
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      const baseName = stripExtension(doc.nombreArchivo || `documento-${doc.id}`)
      link.href = url
      link.setAttribute('download', `${baseName}.xml`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setStatus({ type: 'error', message: `No se pudo descargar el XML #${doc.id}: ${err.message}` })
    }
  }

  const handleDownloadArticulo = async (art) => {
    if (!art || !art.id || !canViewDb) return
    try {
      const res = await fetch(`${API_BASE}/api/articulos/${art.id}/docx`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      })
      if (!res.ok) throw new Error(`Error HTTP ${res.status}`)
      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', art.nombreArchivo || `articulo-${art.id}.docx`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setStatus({ type: 'error', message: `No se pudo descargar el Word #${art.id}: ${err.message}` })
    }
  }

  const handleDeleteArticulo = async (id) => {
    if (!canViewDb) return
    if (!window.confirm('¿Eliminar este archivo Word de la tabla articulos?')) return
    try {
      const res = await fetch(`${API_BASE}/api/articulos/${id}`, {
        method: 'DELETE',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      })
      if (res.ok) {
        setStatus({ type: 'ok', message: `Artículo Word #${id} eliminado de la base de datos` })
        await fetchDbDocs()
      }
    } catch (err) {
      setStatus({ type: 'error', message: 'Error al eliminar el artículo Word' })
    }
  }

  const handleDeleteFromDb = async (id) => {
    if (!canViewDb) return
    if (!window.confirm('¿Eliminar este registro de la base de datos?')) return
    try {
      const res = await fetch(`${API_BASE}/api/documentos/${id}`, {
        method: 'DELETE',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      })
      if (res.ok) {
        setStatus({ type: 'ok', message: `Registro #${id} eliminado de la base de datos` })
        await fetchDbDocs()
        if (isAdmin) await fetchAdminData()
      } else {
        const err = await res.json().catch(() => ({}))
        setStatus({ type: 'error', message: err.error || 'No se pudo eliminar el registro' })
      }
    } catch (err) {
      setStatus({ type: 'error', message: 'Error al eliminar el registro de la base de datos' })
    }
  }

  const flexLabelStyle = {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    fontSize: '0.85rem',
    width: 'fit-content',
    maxWidth: '100%',
  }

  const rowWrapStyle = {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '16px',
    alignItems: 'flex-start',
    marginBottom: '12px',
  }

  return (
    <div className="container">
      {/* Barra de Autenticación de Usuario (cuando está logueado) */}
      {currentUser && (
        <div className="top-bar-auth">
          <div className="auth-user-pill">
            {currentUser.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.nombreCompleto || currentUser.username}
                className="auth-avatar-img"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="auth-avatar">
                {(currentUser.nombreCompleto || currentUser.username || 'U')[0].toUpperCase()}
              </span>
            )}
            <span className="auth-user-name">{currentUser.nombreCompleto || currentUser.username}</span>
            <span className="auth-user-role">{currentUser.rol === 'ROLE_ADMIN' ? 'ADMIN' : 'EDITOR'}</span>
            <button type="button" className="auth-btn-logout" onClick={handleLogout} title="Cerrar sesión">
              Salir
            </button>
          </div>
        </div>
      )}

      {/* Modal de Autenticación (Iniciar Sesión / Registro / Google OAuth) */}
      {showLoginModal && (
        <div className="modal-overlay" onClick={() => setShowLoginModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-tabs">
              <button
                type="button"
                className={`modal-tab-btn ${authTab === 'login' ? 'active' : ''}`}
                onClick={() => {
                  setAuthTab('login')
                  setAuthError('')
                }}
              >
                Iniciar Sesión
              </button>
              <button
                type="button"
                className={`modal-tab-btn ${authTab === 'register' ? 'active' : ''}`}
                onClick={() => {
                  setAuthTab('register')
                  setAuthError('')
                }}
              >
                Registrarse
              </button>
            </div>

            <h2 className="modal-title">
              {authTab === 'login' ? 'Ingreso Editorial' : 'Crear Cuenta Editorial'}
            </h2>
            <p className="modal-subtitle">
              {authTab === 'login'
                ? 'Accedé como editor científico o administrador para asociar autoría a los documentos JATS y habilitar permisos de edición.'
                : 'Registrate para gestionar tus manuscritos científicos, guardar versiones en base de datos y auditar estándares SciELO.'}
            </p>

            {authError && <div className="modal-error">{authError}</div>}

            {authTab === 'login' ? (
              <form onSubmit={handleLoginSubmit}>
                <div className="modal-form-group">
                  <label>Nombre de usuario</label>
                  <input
                    type="text"
                    className="modal-input"
                    placeholder="editor o admin"
                    value={loginForm.username}
                    onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                    autoFocus
                  />
                </div>

                <div className="modal-form-group">
                  <label>Contraseña</label>
                  <div className="password-input-wrapper">
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      className="modal-input"
                      placeholder="••••••••"
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      title={showLoginPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showLoginPassword ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                          <line x1="1" y1="1" x2="23" y2="23"></line>
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                          <circle cx="12" cy="12" r="3"></circle>
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="modal-btn-cancel"
                    onClick={() => setShowLoginModal(false)}
                    disabled={authLoading}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="modal-btn-submit"
                    disabled={authLoading}
                  >
                    {authLoading ? 'Ingresando…' : 'Ingresar'}
                  </button>
                </div>

                <div className="modal-default-users">
                  <strong>Usuarios de prueba disponibles (clic para autocompletar):</strong>
                  <div
                    style={{ marginTop: '6px', cursor: 'pointer', padding: '2px 0' }}
                    onClick={() => setLoginForm({ username: 'editor', password: 'editor123' })}
                  >
                    👉 <code>editor</code> / <code>editor123</code> <span style={{ color: 'var(--accent)', fontSize: '11px' }}>(Editor Colectivo · Salud Colectiva)</span>
                  </div>
                  <div
                    style={{ marginTop: '2px', cursor: 'pointer', padding: '2px 0' }}
                    onClick={() => setLoginForm({ username: 'admin', password: 'admin123' })}
                  >
                    👉 <code>admin</code> / <code>admin123</code> <span style={{ color: 'var(--accent)', fontSize: '11px' }}>(Administrador)</span>
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit}>
                <div className="modal-form-group">
                  <label>Correo electrónico</label>
                  <input
                    type="email"
                    className="modal-input"
                    placeholder="ejemplo@unla.edu.ar"
                    value={registerForm.email}
                    onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })}
                    autoFocus
                  />
                </div>

                <div className="modal-form-group">
                  <label>Contraseña</label>
                  <div className="password-input-wrapper">
                    <input
                      type={showRegisterPassword ? 'text' : 'password'}
                      className="modal-input"
                      placeholder="Mínimo 6 caracteres"
                      value={registerForm.password}
                      onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowRegisterPassword(!showRegisterPassword)}
                      title={showRegisterPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showRegisterPassword ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                          <line x1="1" y1="1" x2="23" y2="23"></line>
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                          <circle cx="12" cy="12" r="3"></circle>
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="modal-form-group">
                  <label>Confirmar contraseña</label>
                  <div className="password-input-wrapper">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      className="modal-input"
                      placeholder="Repetí tu contraseña"
                      value={registerForm.confirmPassword}
                      onChange={(e) => setRegisterForm({ ...registerForm, confirmPassword: e.target.value })}
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      title={showConfirmPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showConfirmPassword ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                          <line x1="1" y1="1" x2="23" y2="23"></line>
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                          <circle cx="12" cy="12" r="3"></circle>
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="modal-form-group">
                  <label>DOI del manuscrito / revista</label>
                  <input
                    type="text"
                    className="modal-input"
                    placeholder="Ej. 10.18294/sc.2026.5939"
                    value={registerForm.doi}
                    onChange={(e) => setRegisterForm({ ...registerForm, doi: e.target.value })}
                  />
                </div>

                <div className="modal-form-group" style={{ marginBottom: registerForm.otraRevista ? '14px' : '8px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 500 }}>
                    <input
                      type="checkbox"
                      checked={registerForm.otraRevista}
                      onChange={(e) => setRegisterForm({ ...registerForm, otraRevista: e.target.checked })}
                      style={{ accentColor: 'var(--accent)', width: '15px', height: '15px' }}
                    />
                    <span>Pertenezco a otra revista (requiere ORCID)</span>
                  </label>
                </div>

                {registerForm.otraRevista && (
                  <div className="modal-form-group">
                    <label>ORCID</label>
                    <input
                      type="text"
                      className="modal-input"
                      placeholder="0000-0002-1825-0097"
                      value={registerForm.orcid}
                      onChange={(e) => setRegisterForm({ ...registerForm, orcid: e.target.value })}
                    />
                  </div>
                )}

                <div className="modal-actions">
                  <button
                    type="button"
                    className="modal-btn-cancel"
                    onClick={() => setShowLoginModal(false)}
                    disabled={authLoading}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="modal-btn-submit"
                    disabled={authLoading}
                  >
                    {authLoading ? 'Registrando…' : 'Crear Cuenta'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <header className="masthead">
        <div className="masthead-content">
          <div className="eyebrow">
            <a
              href="https://revistas.unla.edu.ar/saludcolectiva"
              target="_blank"
              rel="noopener noreferrer"
              title="Ir a la revista Salud Colectiva (UNLa)"
              style={{ color: 'var(--accent)', textDecoration: 'underline', fontWeight: 600 }}
            >
              Salud Colectiva
            </a>{' '}
            · Conversión Editorial UNLa
          </div>
          <h1>
            Parser Colectivo <span className="tag">Word → JATS &lt;xml/&gt;</span>
          </h1>
          <p>
            Plataforma de marcación y conversión automatizada de manuscritos científicos (.docx) a JATS XML
            para{' '}
            <a
              href="https://revistas.unla.edu.ar/saludcolectiva"
              target="_blank"
              rel="noopener noreferrer"
              title="Ir a la revista Salud Colectiva (UNLa)"
              style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'underline' }}
            >
              Salud Colectiva
            </a>{' '}
            y <strong>otras revistas científicas</strong>, conforme a SciELO Publishing Schema (SPS 1.9 / 1.10) y PubMed Central.
          </p>
        </div>
        <div className="unla-logo-container">
          {!currentUser && (
            <button
              type="button"
              className="auth-btn-login"
              onClick={() => {
                setAuthError('')
                setShowLoginModal(true)
              }}
            >
              Iniciar Sesión
            </button>
          )}
          <img src={logoUnla} alt="Universidad Nacional de Lanús" className="unla-logo" />
        </div>
      </header>

      <main className="workspace">
        {/* BLOQUE 01 · CARGA DE ARCHIVO (Solo Editores / Visitantes, oculto para Admin) */}
        {!isAdmin && (
        <div className="sheet" data-label="01 · MANUSCRITO">
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".docx"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />

            <div className="dropzone-icon">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <path d="M12 18v-6" />
                <path d="M9 15l3-3 3 3" />
              </svg>
            </div>

            <p className="hint">Arrastrá tu archivo .docx acá, o hacé click para elegirlo.</p>

            <div className="file-picker-row" onClick={(e) => e.stopPropagation()}>
              <button className="select-btn" onClick={() => inputRef.current?.click()}>
                Seleccionar archivo
              </button>
              <span className="filename-display">
                {file ? file.name : 'Ningún archivo seleccionado'}
              </span>
            </div>
          </div>

          {!isEditor && (
            <div style={{
              marginTop: '14px',
              padding: '12px 16px',
              background: '#fff8e1',
              border: '1px solid #ffe082',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              fontSize: '13px',
              color: '#795548'
            }}>
              <span>
                {!currentUser
                  ? '🔒 Iniciá sesión con una cuenta de Editor para convertir archivos .docx, generar o editar XML.'
                  : '🔒 Tu cuenta actual no tiene rol Editor. Solo los editores pueden convertir, generar o editar XML.'}
              </span>
              {!currentUser && (
                <button
                  type="button"
                  className="secondary"
                  style={{ padding: '6px 12px', fontSize: '12px', whiteSpace: 'nowrap' }}
                  onClick={() => {
                    setAuthError('')
                    setShowLoginModal(true)
                  }}
                >
                  Iniciar Sesión
                </button>
              )}
            </div>
          )}

          <div className="actions">
            <button
              className="primary"
              onClick={handlePreview}
              disabled={!file || loading || !isEditor}
              title={!isEditor ? 'Requiere iniciar sesión como Editor' : ''}
            >
              {loading ? 'Convirtiendo…' : 'CONVERTIR Y PREVISUALIZAR'}
            </button>
            <button
              className="secondary"
              onClick={handleDownload}
              disabled={!file || downloadingByArticleId || !isEditor}
              title={!isEditor ? 'Requiere iniciar sesión como Editor' : ''}
            >
              {downloadingByArticleId ? 'Generando .xml…' : 'DESCARGAR XML JATS (.XML)'}
            </button>
          </div>
        </div>
        )}

        {status && (
          <div className={`status ${status.type}`}>
            {status.type === 'error' ? '✕ ' : '✓ '}{status.message}
          </div>
        )}

        {/* REGISTROS EN BASE DE DATOS (Solo visible para Admin o Editor) */}
        {canViewDb && (
          <div className="sheet" data-label={`BASE DE DATOS · DOCUMENTOS XML GUARDADOS (${dbDocs.length})`}>
            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>Tabla: documentos_xml</strong>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--ink-soft)' }}>
                    Registros JATS XML persistidos en la base de datos (DB). Podés cargarlos en el visor o descargarlos.
                  </p>
                </div>
                <button
                  type="button"
                  className="secondary"
                  style={{ padding: '8px 16px', fontSize: '12px' }}
                  onClick={fetchDbDocs}
                  disabled={loadingDb}
                >
                  {loadingDb ? 'Actualizando…' : '↻ Actualizar lista'}
                </button>
              </div>

              {dbError && (
                <div style={{
                  padding: '12px 14px',
                  background: '#fff8e6',
                  border: '1px solid #ffe082',
                  borderRadius: '4px',
                  color: '#795548',
                  fontSize: '12.5px',
                  lineHeight: 1.4
                }}>
                  ⚠️ <strong>Aviso de Base de Datos:</strong> {dbError}
                  <div style={{ marginTop: '6px', fontSize: '11.5px', color: '#8d6e63' }}>
                    Asegurate de que el servicio de base de datos esté iniciado en tu máquina.
                  </div>
                </div>
              )}

              {dbDocs.length === 0 ? (
                <div style={{ padding: '16px', border: '1px dashed var(--rule)', background: '#fafaf8', fontSize: '13px', color: 'var(--ink-soft)' }}>
                  No hay documentos guardados en la base de datos aún.
                </div>
              ) : (
                <div className="db-table-wrap" style={{ border: '1px solid var(--rule)', borderRadius: '4px', overflow: 'hidden' }}>
                  <table className="db-table" style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left', background: '#fff' }}>
                    <thead>
                      <tr style={{ background: '#f5f3ee', borderBottom: '1px solid var(--rule)', color: 'var(--ink-soft)', fontFamily: "'JetBrains Mono', monospace", fontSize: '10.5px' }}>
                        <th style={{ padding: '9px 8px', width: '52px' }}>ID</th>
                        <th style={{ padding: '9px 8px', width: '68px' }}>CÓDIGO</th>
                        <th style={{ padding: '9px 8px' }}>ARCHIVO XML</th>
                        <th style={{ padding: '9px 8px', width: '74px' }}>WORD (FK)</th>
                        <th style={{ padding: '9px 8px', width: '100px' }}>GENERADO POR</th>
                        <th style={{ padding: '9px 8px', width: '108px' }}>ESTADO</th>
                        <th style={{ padding: '9px 8px', width: '125px' }}>FECHA GUARDADO</th>
                        <th style={{ padding: '9px 8px', width: '215px', textAlign: 'right' }}>ACCIONES</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dbDocs.map((doc) => (
                        <tr key={doc.id} style={{ borderBottom: '1px solid var(--rule)' }}>
                          <td data-label="ID" style={{ padding: '9px 8px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>#{doc.id}</td>
                          <td data-label="Código" style={{ padding: '9px 8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            <span className="field-tag-badge" style={{ margin: 0 }}>{doc.codigoArticulo || '—'}</span>
                          </td>
                          <td
                            data-label="Archivo XML"
                            title={doc.nombreArchivo}
                            style={{ padding: '9px 8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            {doc.nombreArchivo}
                          </td>
                          <td data-label="Word (FK)" style={{ padding: '9px 8px', fontFamily: "'JetBrains Mono', monospace", fontSize: '11px', color: 'var(--ink-soft)', whiteSpace: 'nowrap' }}>
                            {doc.articuloId ? `Art. #${doc.articuloId}` : '—'}
                          </td>
                          <td
                            data-label="Generado por"
                            title={doc.usuarioCreador || '—'}
                            style={{ padding: '9px 8px', fontFamily: "'JetBrains Mono', monospace", fontSize: '11px', color: 'var(--ink-soft)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            {doc.usuarioCreador || '—'}
                          </td>
                          <td data-label="Estado" style={{ padding: '9px 8px', whiteSpace: 'nowrap' }}>
                            <span style={{ color: doc.esValido ? 'var(--accent)' : 'var(--mark)', fontWeight: 600, fontSize: '10.5px', fontFamily: "'JetBrains Mono', monospace" }}>
                              {doc.esValido ? '✓ VÁLIDO JATS' : '⚠️ ERRORES'}
                            </span>
                          </td>
                          <td data-label="Fecha guardado" style={{ padding: '9px 8px', color: 'var(--ink-soft)', fontSize: '11.5px', lineHeight: 1.3 }}>
                            {doc.fechaCreacion ? new Date(doc.fechaCreacion).toLocaleString() : '—'}
                          </td>
                          <td data-label="Acciones" className="db-actions-cell" style={{ padding: '9px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                              {isEditor && (
                                <button
                                  type="button"
                                  className="secondary"
                                  style={{ padding: '4px 8px', fontSize: '11px' }}
                                  onClick={() => handleLoadFromDb(doc)}
                                  title="Cargar este XML en el previsualizador"
                                >
                                  Cargar
                                </button>
                              )}
                              <button
                                type="button"
                                className="secondary"
                                style={{ padding: '4px 8px', fontSize: '11px' }}
                                onClick={() => handleDownloadFromDb(doc)}
                                title="Descargar XML directamente"
                              >
                                Descargar
                              </button>
                              {canViewDb && (
                                <button
                                  type="button"
                                  className="secondary"
                                  style={{ padding: '4px 7px', fontSize: '11px', color: 'var(--mark)', borderColor: 'var(--mark)' }}
                                  onClick={() => handleDeleteFromDb(doc.id)}
                                  title="Eliminar de la base de datos"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* APARTADO ARTÍCULOS WORD (.DOCX) SUBIDOS (Solo visible para Admin o Editor) */}
        {canViewDb && (
          <div className="sheet" data-label={`ARTÍCULOS · ARCHIVOS WORD (.DOCX) SUBIDOS (${articulosDb.length})`}>
            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>Tabla: articulos</strong>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--ink-soft)' }}>
                  Manuscritos Word (.docx) originales subidos al sistema y vinculados por clave foránea (<code>articulo_id</code>) con sus XML JATS generados.
                </p>
              </div>
              {articulosDb.length === 0 ? (
                <div style={{ padding: '14px', border: '1px dashed var(--rule)', background: '#fafaf8', fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                  No hay archivos Word (.docx) guardados aún.
                </div>
              ) : (
                <div className="db-table-wrap" style={{ overflowX: 'auto', border: '1px solid var(--rule)', borderRadius: '4px' }}>
                  <table className="db-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left', background: '#fff' }}>
                    <thead>
                      <tr style={{ background: '#f5f3ee', borderBottom: '1px solid var(--rule)', color: 'var(--ink-soft)', fontFamily: "'JetBrains Mono', monospace", fontSize: '11px' }}>
                        <th style={{ padding: '10px 12px' }}>ID</th>
                        <th style={{ padding: '10px 12px' }}>CÓDIGO</th>
                        <th style={{ padding: '10px 12px' }}>ARCHIVO WORD</th>
                        <th style={{ padding: '10px 12px' }}>TAMAÑO</th>
                        <th style={{ padding: '10px 12px' }}>SUBIDO POR</th>
                        <th style={{ padding: '10px 12px' }}>FECHA SUBIDA</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>ACCIONES</th>
                      </tr>
                    </thead>
                    <tbody>
                      {articulosDb.map((art) => (
                        <tr key={art.id} style={{ borderBottom: '1px solid var(--rule)' }}>
                          <td data-label="ID" style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>#{art.id}</td>
                          <td data-label="Código" style={{ padding: '10px 12px' }}>
                            <span className="field-tag-badge" style={{ margin: 0 }}>{art.codigoArticulo || '—'}</span>
                          </td>
                          <td data-label="Archivo Word" style={{ padding: '10px 12px', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {art.nombreArchivo}
                          </td>
                          <td data-label="Tamaño" style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontSize: '11.5px', color: 'var(--ink-soft)' }}>
                            {(art.tamanoBytes / 1024).toFixed(1)} KB
                          </td>
                          <td data-label="Subido por" style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontSize: '11.5px', color: 'var(--ink-soft)' }}>
                            {art.usuarioSubida || '—'}
                          </td>
                          <td data-label="Fecha subida" style={{ padding: '10px 12px', color: 'var(--ink-soft)', fontSize: '12px' }}>
                            {art.fechaSubida ? new Date(art.fechaSubida).toLocaleString() : '—'}
                          </td>
                          <td data-label="Acciones" className="db-actions-cell" style={{ padding: '10px 12px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '8px' }}>
                              <button
                                type="button"
                                className="secondary"
                                style={{ padding: '5px 10px', fontSize: '11.5px' }}
                                onClick={() => handleDownloadArticulo(art)}
                                title="Descargar Word (.docx) original"
                              >
                                Descargar .docx
                              </button>
                              <button
                                type="button"
                                className="secondary"
                                style={{ padding: '5px 10px', fontSize: '11.5px', color: 'var(--mark)', borderColor: 'var(--mark)' }}
                                onClick={() => handleDeleteArticulo(art.id)}
                                title="Eliminar artículo Word"
                              >
                                ✕
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PANEL DE ADMINISTRACIÓN (Solo visible para ROLE_ADMIN) */}
        {isAdmin && (
          <div className="sheet" data-label="ADMINISTRACIÓN · GESTIÓN DE USUARIOS Y AUDITORÍA">
            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>Panel de Control del Administrador</strong>
                  <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--ink-soft)' }}>
                    Administrá cuentas editoriales, roles de acceso y supervisá las métricas de generación JATS XML.
                  </p>
                </div>
                <button
                  type="button"
                  className="secondary"
                  style={{ padding: '8px 16px', fontSize: '12px' }}
                  onClick={fetchAdminData}
                  disabled={loadingAdmin}
                >
                  {loadingAdmin ? 'Actualizando…' : '↻ Actualizar panel'}
                </button>
              </div>

              {adminSummary && (() => {
                const totalDocs = adminSummary.totalDocumentos || 0
                const validDocs = adminSummary.documentosValidos || 0
                const errorDocs = adminSummary.documentosConErrores || 0
                const validPct = totalDocs > 0 ? Math.round((validDocs / totalDocs) * 100) : 0

                const byCreator = dbDocs.reduce((acc, d) => {
                  const key = d.usuarioCreador || 'Sin asignar'
                  acc[key] = (acc[key] || 0) + 1
                  return acc
                }, {})
                const creatorEntries = Object.entries(byCreator).sort((a, b) => b[1] - a[1])

                return (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
                      <div style={{ padding: '14px 16px', background: 'linear-gradient(135deg, #ffffff 0%, #fdf4f4 100%)', border: '1px solid #e6cccc', borderLeft: '4px solid var(--accent)', borderRadius: '6px' }}>
                        <div style={{ fontSize: '10.5px', color: 'var(--ink-soft)', fontFamily: "'JetBrains Mono', monospace" }}>TOTAL XMLS</div>
                        <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--ink)', marginTop: '4px' }}>{totalDocs}</div>
                      </div>
                      <div style={{ padding: '14px 16px', background: 'linear-gradient(135deg, #ffffff 0%, #fdf4f4 100%)', border: '1px solid #e6cccc', borderLeft: '4px solid var(--accent)', borderRadius: '6px' }}>
                        <div style={{ fontSize: '10.5px', color: 'var(--ink-soft)', fontFamily: "'JetBrains Mono', monospace" }}>EFECTIVIDAD PROMEDIO</div>
                        <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--accent)', marginTop: '4px' }}>
                          {adminSummary.promedioEfectividadGlobal ?? validPct}%
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--ink-soft)', marginTop: '2px', fontFamily: "'JetBrains Mono', monospace" }}>
                          PMC {adminSummary.promedioEfectividadPmc ?? 0}% · SciELO {adminSummary.promedioEfectividadScielo ?? 0}%
                        </div>
                      </div>
                      <div style={{ padding: '14px 16px', background: '#fafaf8', border: '1px solid var(--rule)', borderRadius: '6px' }}>
                        <div style={{ fontSize: '10.5px', color: 'var(--ink-soft)', fontFamily: "'JetBrains Mono', monospace" }}>EDITORES ACTIVOS</div>
                        <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--ink)', marginTop: '4px' }}>
                          {adminSummary.editoresActivos} <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--ink-soft)' }}>de {adminSummary.totalUsuarios}</span>
                        </div>
                      </div>
                      <div style={{ padding: '14px 16px', background: '#fafaf8', border: '1px solid var(--rule)', borderRadius: '6px' }}>
                        <div style={{ fontSize: '10.5px', color: 'var(--ink-soft)', fontFamily: "'JetBrains Mono', monospace" }}>ADMINS ACTIVOS</div>
                        <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--ink)', marginTop: '4px' }}>{adminSummary.adminsActivos}</div>
                      </div>
                    </div>

                    {/* Gráficos de barras del Dashboard */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
                      <div style={{ padding: '14px 16px', background: '#fff', border: '1px solid var(--rule)', borderRadius: '6px' }}>
                        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)', marginBottom: '10px' }}>
                          Estado de Documentos Generados
                        </div>
                        <div style={{ display: 'flex', height: '12px', borderRadius: '999px', overflow: 'hidden', background: '#f3e4e4', marginBottom: '8px' }}>
                          <div style={{ width: `${validPct}%`, background: 'var(--accent)', transition: 'width 0.4s ease' }} />
                          <div style={{ width: `${totalDocs > 0 ? 100 - validPct : 0}%`, background: '#dc2626', transition: 'width 0.4s ease' }} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontFamily: "'JetBrains Mono', monospace" }}>
                          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>● Válidos JATS: {validDocs}</span>
                          <span style={{ color: '#dc2626', fontWeight: 600 }}>● Con errores: {errorDocs}</span>
                        </div>
                      </div>

                      <div style={{ padding: '14px 16px', background: '#fff', border: '1px solid var(--rule)', borderRadius: '6px' }}>
                        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)', marginBottom: '10px' }}>
                          Conversiones por Editor
                        </div>
                        {creatorEntries.length === 0 ? (
                          <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>Sin actividad registrada aún.</div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {creatorEntries.map(([creator, count]) => {
                              const pct = dbDocs.length > 0 ? Math.round((count / dbDocs.length) * 100) : 0
                              return (
                                <div key={creator} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontFamily: "'JetBrains Mono', monospace" }}>
                                    <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{creator}</span>
                                    <span style={{ color: 'var(--ink-soft)' }}>{count} ({pct}%)</span>
                                  </div>
                                  <div style={{ height: '6px', background: '#f3e4e4', borderRadius: '999px', overflow: 'hidden' }}>
                                    <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #5c0000 0%, #800000 100%)', borderRadius: '999px' }} />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )
              })()}

              {adminError && (
                <div className="modal-error" style={{ marginBottom: 0 }}>{adminError}</div>
              )}

              <div style={{ overflowX: 'auto', border: '1px solid var(--rule)', borderRadius: '4px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left', background: '#fff' }}>
                  <thead>
                    <tr style={{ background: '#f5f3ee', borderBottom: '1px solid var(--rule)', color: 'var(--ink-soft)', fontFamily: "'JetBrains Mono', monospace", fontSize: '11px' }}>
                      <th style={{ padding: '10px 12px' }}>USUARIO</th>
                      <th style={{ padding: '10px 12px' }}>NOMBRE</th>
                      <th style={{ padding: '10px 12px' }}>EMAIL</th>
                      <th style={{ padding: '10px 12px' }}>ROL</th>
                      <th style={{ padding: '10px 12px' }}>ESTADO</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right' }}>GESTIÓN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adminUsers.map((u) => {
                      const isSelf = currentUser?.id === u.id
                      return (
                        <tr key={u.id} style={{ borderBottom: '1px solid var(--rule)' }}>
                          <td style={{ padding: '10px 12px', fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>
                            {u.username} {isSelf && <span style={{ fontSize: '10px', color: 'var(--ink-soft)' }}>(vos)</span>}
                          </td>
                          <td style={{ padding: '10px 12px' }}>{u.nombreCompleto}</td>
                          <td style={{ padding: '10px 12px', color: 'var(--ink-soft)' }}>{u.email || '—'}</td>
                          <td style={{ padding: '10px 12px' }}>
                            <select
                              value={u.rol}
                              disabled={isSelf}
                              onChange={(e) => handleChangeUserRole(u, e.target.value)}
                              style={{ padding: '4px 8px', fontSize: '12px', border: '1px solid var(--rule)', borderRadius: '4px', background: isSelf ? '#f5f3ee' : '#fff' }}
                            >
                              <option value="ROLE_EDITOR">Editor</option>
                              <option value="ROLE_ADMIN">Administrador</option>
                            </select>
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <span style={{
                              color: u.activo ? 'var(--accent)' : 'var(--mark)',
                              fontWeight: 600,
                              fontSize: '11px',
                              fontFamily: "'JetBrains Mono', monospace"
                            }}>
                              {u.activo ? '● ACTIVO' : '○ INACTIVO'}
                            </span>
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                            <button
                              type="button"
                              className="secondary"
                              disabled={isSelf}
                              onClick={() => handleToggleUserActive(u)}
                              style={{
                                padding: '5px 10px',
                                fontSize: '11.5px',
                                opacity: isSelf ? 0.5 : 1,
                                color: u.activo ? 'var(--mark)' : 'var(--accent)',
                                borderColor: u.activo ? 'var(--mark)' : 'var(--accent)'
                              }}
                            >
                              {u.activo ? 'Desactivar' : 'Activar'}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {loadingFront && <div className="status">Cargando y parseando metadatos del XML…</div>}

        {/* BLOQUE 02 · EDICIÓN COMPLETA DEL METADATO (4 BLOQUES MULTIREVISTA - Solo Editores) */}
        {!isAdmin && front && (
          <div className="sheet editor-sheet" data-label={wantsToEdit ? "02 · CONFIGURACIÓN Y METADATOS EDITORIALES (MODO EDICIÓN)" : "02 · METADATOS EDITORIALES (MODO LECTURA)"}>
            {!wantsToEdit ? (
              <div style={{ padding: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <h2 style={{ margin: 0, fontSize: '22px', fontFamily: "'Source Serif 4', serif", color: 'var(--ink)' }}>
                        Metadatos Editoriales JATS
                      </h2>
                      <span style={{
                        background: '#eef2f6',
                        color: '#475569',
                        fontSize: '11px',
                        fontFamily: "'JetBrains Mono', monospace",
                        fontWeight: 600,
                        padding: '3px 8px',
                        borderRadius: '4px'
                      }}>
                        SOLO LECTURA
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--ink-soft)', maxWidth: '680px' }}>
                      Metadatos mapeados e inyectados automáticamente en el XML. La edición está deshabilitada para evitar modificaciones accidentales; activala sólo si deseás editar el documento.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="primary-editor-btn"
                    onClick={() => {
                      if (!requireEditorAccess()) return
                      setWantsToEdit(true)
                    }}
                    disabled={!isEditor}
                    title={!isEditor ? 'Solo los usuarios con rol Editor pueden habilitar la edición' : 'Habilitar modo edición'}
                    style={{
                      padding: '10px 18px',
                      fontSize: '13px',
                      cursor: isEditor ? 'pointer' : 'not-allowed',
                      opacity: isEditor ? 1 : 0.55
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                    </svg>
                    <span>HABILITAR MODO EDICIÓN</span>
                  </button>
                </div>

                {/* Resumen rápido de lectura */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '12px',
                  marginTop: '18px',
                  padding: '16px 20px',
                  background: '#f8f7f3',
                  border: '1px solid #ece7dc',
                  borderRadius: '6px'
                }}>
                  <div>
                    <span style={{ fontSize: '11px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--ink-soft)', textTransform: 'uppercase' }}>Título del Artículo:</span>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={front.articleTitle || 'Sin título'}>
                      {front.articleTitle || 'Sin título'}
                    </div>
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--ink-soft)', textTransform: 'uppercase' }}>Revista / Publicación:</span>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)', marginTop: '2px' }}>
                      {front.journalTitle || 'No especificada'}
                    </div>
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--ink-soft)', textTransform: 'uppercase' }}>Autores ({front.authors?.length || 0}):</span>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {front.authors?.map(a => `${a.givenNames || ''} ${a.surname || ''}`.trim()).filter(Boolean).join(', ') || 'Sin autores'}
                    </div>
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', fontFamily: "'JetBrains Mono', monospace", color: 'var(--ink-soft)', textTransform: 'uppercase' }}>Estándar SPS & Tipo:</span>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--accent)', marginTop: '2px' }}>
                      {front.spsVersion || 'sps-1.9'} · {front.articleType || 'research-article'}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="editor-intro" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                      <h2 style={{ margin: 0 }}>Editor Estructural de Metadatos JATS</h2>
                      <span style={{
                        background: '#fef3c7',
                        color: '#92400e',
                        fontSize: '11px',
                        fontFamily: "'JetBrains Mono', monospace",
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '4px'
                      }}>
                        MODO EDICIÓN ACTIVO
                      </span>
                    </div>
                    <p style={{ margin: 0 }}>
                      Parametrizá los 4 bloques del &lt;front&gt; (artículo, estándares SPS, revista, ciclo editorial y autorías).
                      Los cambios se sincronizan e inyectan automáticamente en el árbol XML.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="secondary-editor-btn"
                    onClick={() => setWantsToEdit(false)}
                    title="Cerrar el modo edición"
                    style={{ padding: '8px 14px', fontSize: '12px' }}
                  >
                    ✕ Salir del modo edición
                  </button>
                </div>

            {/* Barra de Plantillas Rápidas */}
            <div className="preset-bar">
              <div className="preset-title">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                <span>Plantilla de Perfil Editorial:</span>
              </div>
              <div className="preset-options">
                <button
                  type="button"
                  className={`preset-btn ${front.journalTitle === 'Salud Colectiva' ? 'active' : ''}`}
                  onClick={() => applyPreset('salud-colectiva')}
                >
                  <span className="preset-indicator"></span>
                  Salud Colectiva (UNLa)
                </button>
                <button
                  type="button"
                  className={`preset-btn ${front.journalTitle !== 'Salud Colectiva' ? 'active' : ''}`}
                  onClick={() => applyPreset('generico')}
                >
                  <span className="preset-indicator"></span>
                  Revista Científica Multirevista
                </button>
              </div>
            </div>

            <div className="front-form">
              {/* BLOQUE 1 · TIPO DE ARTÍCULO */}
              <div className="block-card">
                <div className="block-header">
                  <div className="block-header-left">
                    <span className="block-num-pill">01</span>
                    <span className="block-tag">Tipo de Artículo</span>
                    <code className="block-tag-code">&lt;article article-type="..."&gt;</code>
                  </div>
                  <a
                    href="https://jats.nlm.nih.gov/nlm-dtd/articleauthoring/tag-library/2.1/n-24v0.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block-link"
                  >
                    Tag Library NLM (article-type) ↗
                  </a>
                </div>
                <div className="fields-row">
                  <label className="editor-field" style={{ minWidth: '320px', flex: '1 1 auto' }}>
                    <FieldLabel title="Tipología de Publicación" tag="article-type" />
                    <select
                      className="form-select"
                      value={front.articleType || 'research-article'}
                      onChange={(e) => updateFrontField('articleType', e.target.value)}
                    >
                      <option value="research-article">research-article (Artículo de investigación científica)</option>
                      <option value="review-article">review-article (Artículo de revisión / meta-análisis)</option>
                      <option value="editorial">editorial (Editorial / Declaración institucional)</option>
                      <option value="letter">letter (Carta al editor / debate)</option>
                      <option value="case-report">case-report (Reporte o estudio de caso clínico/social)</option>
                      <option value="brief-report">brief-report (Comunicación breve / reporte preliminar)</option>
                      <option value="book-review">book-review (Reseña o comentario de libro)</option>
                      <option value="other">other (Otro tipo de contribución)</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* BLOQUE 2 · ESTÁNDARES RAÍZ */}
              <div className="block-card">
                <div className="block-header">
                  <div className="block-header-left">
                    <span className="block-num-pill">02</span>
                    <span className="block-tag">Estándares Raíz</span>
                    <code className="block-tag-code">DTD & SPS</code>
                  </div>
                  <span className="block-header-sub">Parámetros globales del XML JATS</span>
                </div>
                <div className="fields-row">
                  <label className="editor-field">
                    <FieldLabel title="Versión DTD JATS" tag="dtd-version" />
                    <select
                      className="form-select"
                      value={front.dtdVersion || '1.1'}
                      onChange={(e) => updateFrontField('dtdVersion', e.target.value)}
                    >
                      <option value="1.1">1.1 (Recomendado SciELO / NISO 2015)</option>
                      <option value="1.2">1.2 (JATS 1.2)</option>
                      <option value="1.3">1.3 (JATS 1.3)</option>
                    </select>
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="SciELO Publishing Schema" tag="specific-use" />
                    <select
                      className="form-select"
                      value={front.spsVersion || 'sps-1.9'}
                      onChange={(e) => updateFrontField('spsVersion', e.target.value)}
                    >
                      <option value="sps-1.9">sps-1.9 (Vigente SciELO)</option>
                      <option value="sps-1.10">sps-1.10 (Nueva especificación)</option>
                    </select>
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Idioma Principal del Documento" tag="xml:lang" />
                    <select
                      className="form-select"
                      value={front.xmlLang || 'es'}
                      onChange={(e) => updateFrontField('xmlLang', e.target.value)}
                    >
                      <option value="es">es (Español)</option>
                      <option value="en">en (English)</option>
                      <option value="pt">pt (Português)</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* BLOQUE 3 · DATOS DE REVISTA, EDITORIAL, DOI Y SECCIÓN */}
              <div className="block-card">
                <div className="block-header">
                  <div className="block-header-left">
                    <span className="block-num-pill">03</span>
                    <span className="block-tag">Revista, Publicador, DOI & Sección</span>
                    <code className="block-tag-code">&lt;journal-meta&gt; & &lt;article-id&gt;</code>
                  </div>
                  <span className="block-header-sub">Identidad editorial y de publicación</span>
                </div>

                <div className="fields-row">
                  <label className="editor-field">
                    <FieldLabel title="Título de la Revista" tag="<journal-title>" />
                    <AutoInput
                      value={front.journalTitle || ''}
                      placeholder="Título de la revista"
                      minChars={22}
                      className={getFrontFieldError('journalTitle') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('journalTitle', e.target.value)}
                    />
                    {getFrontFieldError('journalTitle') && <span className="field-error-msg">{getFrontFieldError('journalTitle')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Título Abreviado" tag="<abbrev-journal-title>" />
                    <AutoInput
                      value={front.journalAbbrev || ''}
                      placeholder="Abrev. oficial"
                      minChars={14}
                      onChange={(e) => updateFrontField('journalAbbrev', e.target.value)}
                    />
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="ID NLM-TA" tag="journal-id-type='nlm-ta'" />
                    <AutoInput
                      value={front.journalIdNlmTa || ''}
                      placeholder="NLM-TA ID"
                      minChars={12}
                      onChange={(e) => updateFrontField('journalIdNlmTa', e.target.value)}
                    />
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="ID Editorial" tag="journal-id-type='publisher-id'" />
                    <AutoInput
                      value={front.journalIdPublisher || ''}
                      placeholder="scol"
                      minChars={10}
                      onChange={(e) => updateFrontField('journalIdPublisher', e.target.value)}
                    />
                  </label>
                </div>

                <div className="fields-row">
                  <label className="editor-field">
                    <FieldLabel title="Editorial / Institución" tag="<publisher-name>" />
                    <AutoInput
                      value={front.publisherName || ''}
                      placeholder="Nombre de la institución editorial"
                      minChars={28}
                      className={getFrontFieldError('publisherName') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('publisherName', e.target.value)}
                    />
                    {getFrontFieldError('publisherName') && <span className="field-error-msg">{getFrontFieldError('publisherName')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="ISSN Impreso" tag="pub-type='ppub'" />
                    <AutoInput
                      value={front.issnPpub || ''}
                      placeholder="0000-0000"
                      minChars={12}
                      className={getFrontFieldError('issnPpub') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('issnPpub', e.target.value)}
                    />
                    {getFrontFieldError('issnPpub') && <span className="field-error-msg">{getFrontFieldError('issnPpub')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="ISSN Digital" tag="pub-type='epub'" />
                    <AutoInput
                      value={front.issnEpub || ''}
                      placeholder="0000-0000"
                      minChars={12}
                      className={getFrontFieldError('issnEpub') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('issnEpub', e.target.value)}
                    />
                    {getFrontFieldError('issnEpub') && <span className="field-error-msg">{getFrontFieldError('issnEpub')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="DOI del Artículo" tag="pub-id-type='doi'" />
                    <AutoInput
                      value={front.doi || ''}
                      placeholder="10.18294/sc.2026.xxxx"
                      minChars={24}
                      className={getFrontFieldError('doi') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('doi', e.target.value)}
                    />
                    {getFrontFieldError('doi') && <span className="field-error-msg">{getFrontFieldError('doi')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Sección Temática" tag="<subject>" />
                    <AutoInput
                      value={front.subject || ''}
                      placeholder="Artículos / Editorial"
                      minChars={14}
                      onChange={(e) => updateFrontField('subject', e.target.value)}
                    />
                  </label>
                </div>
              </div>

              {/* BLOQUE 4 · FECHAS, NUMERACIÓN, HISTORIAL Y LICENCIAS */}
              <div className="block-card">
                <div className="block-header">
                  <div className="block-header-left">
                    <span className="block-num-pill">04</span>
                    <span className="block-tag">Fechas, Numeración, Historial & Licencias</span>
                    <code className="block-tag-code">&lt;pub-date&gt; & &lt;permissions&gt;</code>
                  </div>
                  <a
                    href="https://creativecommons.org/cc-licenses/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block-link"
                  >
                    Guía de Licencias Creative Commons ↗
                  </a>
                </div>

                <div className="fields-row">
                  <label className="editor-field">
                    <FieldLabel title="Fecha Publicación Electrónica" tag="<pub-date pub-type='epub'>" />
                    <div className="date-group">
                      <AutoInput
                        type="number"
                        placeholder="DD"
                        value={front.pubDay || ''}
                        minChars={2}
                        className={`date-input ${getFrontFieldError('pubDate') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('pubDay', e.target.value)}
                      />
                      <span className="date-separator">/</span>
                      <AutoInput
                        type="number"
                        placeholder="MM"
                        value={front.pubMonth || ''}
                        minChars={2}
                        className={`date-input ${getFrontFieldError('pubDate') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('pubMonth', e.target.value)}
                      />
                      <span className="date-separator">/</span>
                      <AutoInput
                        type="number"
                        placeholder="AAAA"
                        value={front.pubYear || ''}
                        minChars={4}
                        className={`date-input ${getFrontFieldError('pubDate') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('pubYear', e.target.value)}
                      />
                    </div>
                    {getFrontFieldError('pubDate') && <span className="field-error-msg">{getFrontFieldError('pubDate')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Año Colección" tag="date-type='collection'" />
                    <AutoInput
                      type="number"
                      placeholder="AAAA"
                      value={front.collectionYear || ''}
                      minChars={6}
                      className={getFrontFieldError('collectionYear') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('collectionYear', e.target.value)}
                    />
                    {getFrontFieldError('collectionYear') && <span className="field-error-msg">{getFrontFieldError('collectionYear')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Volumen" tag="<volume>" />
                    <AutoInput
                      placeholder="22"
                      value={front.volume || ''}
                      minChars={6}
                      onChange={(e) => updateFrontField('volume', e.target.value)}
                    />
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Fascículo / Número" tag="<issue>" />
                    <AutoInput
                      placeholder="1"
                      value={front.issue || ''}
                      minChars={6}
                      onChange={(e) => updateFrontField('issue', e.target.value)}
                    />
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Elocation-ID" tag="<elocation-id>" />
                    <AutoInput
                      placeholder="e6101"
                      value={front.elocationId || ''}
                      minChars={8}
                      onChange={(e) => updateFrontField('elocationId', e.target.value)}
                    />
                  </label>
                </div>

                {/* Subsección Historial Editorial */}
                <div className="editor-subsection-title">
                  <span className="subsection-bullet"></span>
                  Historial del Ciclo Editorial (&lt;history&gt;)
                </div>
                <div className="fields-row">
                  <label className="editor-field">
                    <FieldLabel title="Fecha Recepción" tag="date-type='received'" />
                    <div className="date-group">
                      <AutoInput
                        type="number"
                        placeholder="DD"
                        value={front.historyReceivedDay || ''}
                        minChars={2}
                        className={`date-input ${getFrontFieldError('historyReceived') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyReceivedDay', e.target.value)}
                      />
                      <span className="date-separator">/</span>
                      <AutoInput
                        type="number"
                        placeholder="MM"
                        value={front.historyReceivedMonth || ''}
                        minChars={2}
                        className={`date-input ${getFrontFieldError('historyReceived') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyReceivedMonth', e.target.value)}
                      />
                      <span className="date-separator">/</span>
                      <AutoInput
                        type="number"
                        placeholder="AAAA"
                        value={front.historyReceivedYear || ''}
                        minChars={4}
                        className={`date-input ${getFrontFieldError('historyReceived') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyReceivedYear', e.target.value)}
                      />
                    </div>
                    {getFrontFieldError('historyReceived') && <span className="field-error-msg">{getFrontFieldError('historyReceived')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Fecha Aceptación" tag="date-type='accepted'" />
                    <div className="date-group">
                      <AutoInput
                        type="number"
                        placeholder="DD"
                        value={front.historyAcceptedDay || ''}
                        minChars={2}
                        className={`date-input ${getFrontFieldError('historyAccepted') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyAcceptedDay', e.target.value)}
                      />
                      <span className="date-separator">/</span>
                      <AutoInput
                        type="number"
                        placeholder="MM"
                        value={front.historyAcceptedMonth || ''}
                        minChars={2}
                        className={`date-input ${getFrontFieldError('historyAccepted') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyAcceptedMonth', e.target.value)}
                      />
                      <span className="date-separator">/</span>
                      <AutoInput
                        type="number"
                        placeholder="AAAA"
                        value={front.historyAcceptedYear || ''}
                        minChars={4}
                        className={`date-input ${getFrontFieldError('historyAccepted') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyAcceptedYear', e.target.value)}
                      />
                    </div>
                    {getFrontFieldError('historyAccepted') && <span className="field-error-msg">{getFrontFieldError('historyAccepted')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Fecha Publicación" tag="date-type='pub'" />
                    <div className="date-group">
                      <AutoInput
                        type="number"
                        placeholder="DD"
                        value={front.historyPubDay || ''}
                        minChars={2}
                        className={`date-input ${getFrontFieldError('historyPub') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyPubDay', e.target.value)}
                      />
                      <span className="date-separator">/</span>
                      <AutoInput
                        type="number"
                        placeholder="MM"
                        value={front.historyPubMonth || ''}
                        minChars={2}
                        className={`date-input ${getFrontFieldError('historyPub') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyPubMonth', e.target.value)}
                      />
                      <span className="date-separator">/</span>
                      <AutoInput
                        type="number"
                        placeholder="AAAA"
                        value={front.historyPubYear || ''}
                        minChars={4}
                        className={`date-input ${getFrontFieldError('historyPub') ? 'field-input-error' : ''}`}
                        onChange={(e) => updateFrontField('historyPubYear', e.target.value)}
                      />
                    </div>
                    {getFrontFieldError('historyPub') && <span className="field-error-msg">{getFrontFieldError('historyPub')}</span>}
                  </label>
                </div>

                {/* Subsección Permisos y Licencias */}
                <div className="editor-subsection-title">
                  <span className="subsection-bullet"></span>
                  Permisos y Licencia de Acceso Abierto (&lt;permissions&gt;)
                </div>
                <div className="fields-row">
                  <label className="editor-field" style={{ minWidth: '240px' }}>
                    <FieldLabel title="Plantilla Licencia Creative Commons" tag="<license>" />
                    <select
                      className="form-select"
                      onChange={(e) => handleLicensePresetChange(e.target.value)}
                      defaultValue="by-4.0"
                    >
                      {Object.entries(CC_LICENSES).map(([k, lic]) => (
                        <option key={k} value={k}>{lic.name}</option>
                      ))}
                    </select>
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="URL de la Licencia" tag="license xlink:href='...'" />
                    <AutoInput
                      placeholder="https://creativecommons.org/licenses/by/4.0/"
                      value={front.licenseUrl || ''}
                      minChars={35}
                      className={getFrontFieldError('licenseUrl') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('licenseUrl', e.target.value)}
                    />
                    {getFrontFieldError('licenseUrl') && <span className="field-error-msg">{getFrontFieldError('licenseUrl')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Declaración de Copyright" tag="<copyright-statement>" />
                    <AutoInput
                      placeholder="© 2026 Universidad Nacional de Lanús"
                      value={front.copyrightStatement || ''}
                      minChars={30}
                      onChange={(e) => updateFrontField('copyrightStatement', e.target.value)}
                    />
                  </label>
                </div>
              </div>

              {/* BLOQUE 5 · CONTENIDO DEL MANUSCRITO & AUTORES */}
              <div className="block-card">
                <div className="block-header">
                  <div className="block-header-left">
                    <span className="block-num-pill">05</span>
                    <span className="block-tag">Contenido del Manuscrito & Autores</span>
                    <code className="block-tag-code">&lt;title-group&gt; & &lt;contrib-group&gt;</code>
                  </div>
                  <span className="block-header-sub">Títulos, Resúmenes, Palabras Clave y Filiaciones</span>
                </div>

                <div className="fields-row">
                  <label className="editor-field">
                    <FieldLabel title="Título Principal" tag="<article-title>" />
                    <AutoInput
                      value={front.articleTitle || ''}
                      placeholder="Título principal del artículo"
                      minChars={30}
                      className={getFrontFieldError('articleTitle') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('articleTitle', e.target.value)}
                    />
                    {getFrontFieldError('articleTitle') && <span className="field-error-msg">{getFrontFieldError('articleTitle')}</span>}
                  </label>
                  <label className="editor-field">
                    <FieldLabel title="Subtítulo" tag="<subtitle>" />
                    <AutoInput
                      value={front.subtitle || ''}
                      placeholder="Subtítulo opcional"
                      minChars={20}
                      onChange={(e) => updateFrontField('subtitle', e.target.value)}
                    />
                  </label>
                  <label className="editor-field">
                    <FieldLabel title="Título Traducido al Inglés" tag="trans-title xml:lang='en'" />
                    <AutoInput
                      value={front.transTitleEn || ''}
                      placeholder="Translated title"
                      minChars={30}
                      onChange={(e) => updateFrontField('transTitleEn', e.target.value)}
                    />
                  </label>
                </div>

                <div className="abstracts-grid">
                  <label className="editor-field">
                    <FieldLabel title="Resumen Español" tag="abstract xml:lang='es'" />
                    <textarea
                      rows={4}
                      value={front.abstractEs || ''}
                      onChange={(e) => updateFrontField('abstractEs', e.target.value)}
                      placeholder="Resumen del artículo en español..."
                      className={`abstract-textarea ${getFrontFieldError('abstractEs') ? 'field-input-error' : ''}`}
                    />
                    {getFrontFieldError('abstractEs') && <span className="field-error-msg">{getFrontFieldError('abstractEs')}</span>}
                  </label>

                  <label className="editor-field">
                    <FieldLabel title="Abstract Inglés" tag="trans-abstract xml:lang='en'" />
                    <textarea
                      rows={4}
                      value={front.abstractEn || ''}
                      onChange={(e) => updateFrontField('abstractEn', e.target.value)}
                      placeholder="Article abstract in English..."
                      className="abstract-textarea"
                    />
                  </label>
                </div>

                <div className="fields-row">
                  <label className="editor-field">
                    <FieldLabel title="Palabras clave (es) · separadas por coma" tag="kwd-group xml:lang='es'" />
                    <AutoInput
                      value={Array.isArray(front.keywordsEs) ? front.keywordsEs.join(', ') : (front.keywordsEs || '')}
                      placeholder="palabra 1, palabra 2"
                      minChars={25}
                      className={getFrontFieldError('keywordsEs') ? 'field-input-error' : ''}
                      onChange={(e) => updateFrontField('keywordsEs', e.target.value)}
                    />
                    {getFrontFieldError('keywordsEs') && <span className="field-error-msg">{getFrontFieldError('keywordsEs')}</span>}
                  </label>
                  <label className="editor-field">
                    <FieldLabel title="Palabras clave (en) · separadas por coma" tag="kwd-group xml:lang='en'" />
                    <AutoInput
                      value={Array.isArray(front.keywordsEn) ? front.keywordsEn.join(', ') : (front.keywordsEn || '')}
                      placeholder="keyword 1, keyword 2"
                      minChars={25}
                      onChange={(e) => updateFrontField('keywordsEn', e.target.value)}
                    />
                  </label>
                </div>

                {/* Autores */}
                <div className="authors-edit">
                  <div className="authors-edit-header">
                    <div className="authors-title-wrap">
                      <FieldLabel title="Autores e Investigadores" tag="<contrib-group>" />
                      <span className="authors-counter">
                        {front.authors?.length || 0} autor{(front.authors?.length || 0) === 1 ? '' : 'es'} registrado{(front.authors?.length || 0) === 1 ? '' : 's'}
                      </span>
                    </div>
                    <button type="button" className="add-author-btn" onClick={addAuthor}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      <span>Añadir Autor</span>
                    </button>
                  </div>
                  {getFrontFieldError('authors') && <span className="field-error-msg" style={{ marginBottom: '10px' }}>{getFrontFieldError('authors')}</span>}

                  {front.authors && front.authors.map((author, i) => (
                    <div key={i} className="author-card">
                      <div className="author-card-header">
                        <div className="author-badge">
                          <span className="author-num-pill">#{i + 1}</span>
                          <strong className="author-name-preview">
                            {author.givenNames || author.surname
                              ? `${author.givenNames} ${author.surname}`.trim()
                              : `Autor ${i + 1}`}
                          </strong>
                        </div>
                        <button
                          type="button"
                          className="delete-author-btn"
                          onClick={() => removeAuthor(i)}
                          title="Eliminar autor de la lista"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                          <span>Eliminar</span>
                        </button>
                      </div>

                      <div className="author-fields-grid">
                        <label className="editor-field">
                          <FieldLabel title="Nombre/s" tag="<given-names>" />
                          <AutoInput
                            placeholder="Nombre/s"
                            value={author.givenNames || ''}
                            minChars={14}
                            className={getAuthorFieldError(i, 'givenNames') ? 'field-input-error' : ''}
                            onChange={(e) => updateAuthorField(i, 'givenNames', e.target.value)}
                          />
                          {getAuthorFieldError(i, 'givenNames') && <span className="field-error-msg">{getAuthorFieldError(i, 'givenNames')}</span>}
                        </label>
                        <label className="editor-field">
                          <FieldLabel title="Apellido" tag="<surname>" />
                          <AutoInput
                            placeholder="Apellido"
                            value={author.surname || ''}
                            minChars={14}
                            className={getAuthorFieldError(i, 'surname') ? 'field-input-error' : ''}
                            onChange={(e) => updateAuthorField(i, 'surname', e.target.value)}
                          />
                          {getAuthorFieldError(i, 'surname') && <span className="field-error-msg">{getAuthorFieldError(i, 'surname')}</span>}
                        </label>
                        <label className="editor-field">
                          <FieldLabel title="ORCID" tag="<contrib-id>" />
                          <AutoInput
                            placeholder="0000-0000-0000-0000"
                            value={author.orcid || ''}
                            minChars={20}
                            className={getAuthorFieldError(i, 'orcid') ? 'field-input-error' : ''}
                            onChange={(e) => updateAuthorField(i, 'orcid', e.target.value)}
                          />
                          {getAuthorFieldError(i, 'orcid') && <span className="field-error-msg">{getAuthorFieldError(i, 'orcid')}</span>}
                        </label>
                        <label className="editor-field">
                          <FieldLabel title="Correo electrónico" tag="<email>" />
                          <AutoInput
                            type="email"
                            placeholder="correo@ejemplo.com"
                            value={author.email || ''}
                            minChars={20}
                            className={getAuthorFieldError(i, 'email') ? 'field-input-error' : ''}
                            onChange={(e) => updateAuthorField(i, 'email', e.target.value)}
                          />
                          {getAuthorFieldError(i, 'email') && <span className="field-error-msg">{getAuthorFieldError(i, 'email')}</span>}
                        </label>
                      </div>

                      <div className="author-aff-field">
                        <label className="editor-field" style={{ width: '100%' }}>
                          <FieldLabel title="Afiliación Institucional" tag="<aff> / <institution>" />
                          <AutoInput
                            placeholder="Ej: Universidad Nacional de Lanús, Lanús, Argentina"
                            value={author.affiliation || ''}
                            minChars={40}
                            style={{ width: '100%' }}
                            onChange={(e) => updateAuthorField(i, 'affiliation', e.target.value)}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {frontValidation.list.length === 0 ? (
              <div className="front-validation-summary ok">
                ✓ Todos los campos obligatorios y formatos JATS del editor estructural son válidos.
              </div>
            ) : frontValidationAttempted ? (
              <div className="front-validation-summary error">
                <strong>⚠️ Corregí {frontValidation.list.length} error{frontValidation.list.length === 1 ? '' : 'es'} antes de aplicar los cambios al XML:</strong>
                <ul>
                  {frontValidation.list.map((errMsg, idx) => (
                    <li key={idx}>{errMsg}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="editor-actions-bar">
              <button className="primary-editor-btn" onClick={handleApplyFront} disabled={applyingFront}>
                {applyingFront ? (
                  <>
                    <span className="btn-spinner"></span>
                    <span>Aplicando cambios al XML…</span>
                  </>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                    <span>APLICAR CAMBIOS AL XML</span>
                  </>
                )}
              </button>
              <button className="secondary-editor-btn" onClick={handleExportEditedXml} disabled={exportingXml || !xml}>
                {exportingXml ? (
                  <>
                    <span className="btn-spinner dark"></span>
                    <span>Generando XML…</span>
                  </>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    <span>DESCARGAR XML EDITADO (.XML)</span>
                  </>
                )}
              </button>
              <button
                className="secondary-editor-btn"
                onClick={handleSaveToDb}
                disabled={savingDb || !xml}
                title="Persistir el XML actual en la tabla documentos_xml de la base de datos"
              >
                {savingDb ? (
                  <>
                    <span className="btn-spinner dark"></span>
                    <span>Guardando en BD…</span>
                  </>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                    <span>GUARDAR EN BASE DE DATOS</span>
                  </>
                )}
              </button>
              <button
                type="button"
                className="secondary-editor-btn"
                onClick={() => setWantsToEdit(false)}
                style={{ marginLeft: 'auto' }}
                title="Cerrar la interfaz de edición y volver a solo lectura"
              >
                ✕ Cerrar editor
              </button>
            </div>
          </>
        )}
      </div>
    )}

        {/* CENTRO DE CALIDAD Y STYLECHECKERS FORMALES (Solo Editores) */}
        {!isAdmin && xml && (
          <div className="sheet quality-sheet" data-label="CALIDAD EDITORIAL & STYLECHECKERS">
            <div className="quality-header">
              <div className="quality-info">
                <h3>Verificación Formal de Calidad y Estándares</h3>
                <p>
                  Conforme a los criterios de <strong>SciELO (SPS 1.9 / 1.10)</strong> y <strong>PubMed Central (PMC Style Checker)</strong>,
                  la calidad y validez del marcado XML JATS no se mide por similitud del peso en bytes, sino por
                  la <strong>precisión semántica y la estricta conformidad del esquema DTD / Schematron</strong>.
                </p>
              </div>
            </div>

            {/* AUDITORÍA AUTOMATIZADA PMC & SCIELO */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--rule)', background: '#fafaf8' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>
                  Auditoría Automatizada de Conformidad Técnica
                </strong>
                <button
                  type="button"
                  className="secondary"
                  style={{ padding: '6px 12px', fontSize: '11.5px' }}
                  onClick={() => runComplianceAudit(xml)}
                  disabled={auditingCompliance}
                >
                  {auditingCompliance ? 'Auditando…' : '↻ Re-auditar'}
                </button>
              </div>

              {auditingCompliance ? (
                <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)', padding: '10px 0' }}>
                  ⏳ Evaluando reglas de conformidad técnica para PubMed Central y SciELO…
                </div>
              ) : complianceReport ? (
                (() => {
                  const pmcChecks = complianceReport.checksPmc || []
                  const scieloChecks = complianceReport.checksScielo || complianceReport.checksRedalyc || []
                  const scieloApto = complianceReport.scieloApto ?? complianceReport.redalycApto ?? false

                  const pmcPassed = pmcChecks.filter((c) => c.cumplido).length
                  const pmcTotal = pmcChecks.length
                  const pmcPct = pmcTotal > 0 ? Math.round((pmcPassed / pmcTotal) * 100) : 0

                  const scieloPassed = scieloChecks.filter((c) => c.cumplido).length
                  const scieloTotal = scieloChecks.length
                  const scieloPct = scieloTotal > 0 ? Math.round((scieloPassed / scieloTotal) * 100) : 0

                  const totalPassed = pmcPassed + scieloPassed
                  const totalChecks = pmcTotal + scieloTotal
                  const overallPct = totalChecks > 0 ? Math.round((totalPassed / totalChecks) * 100) : 0

                  const pmcErrors = pmcChecks.filter((c) => !c.cumplido && c.severidad !== 'WARNING').length
                  const pmcWarnings = pmcChecks.filter((c) => !c.cumplido && c.severidad === 'WARNING').length
                  const scieloErrors = scieloChecks.filter((c) => !c.cumplido && c.severidad !== 'WARNING').length
                  const scieloWarnings = scieloChecks.filter((c) => !c.cumplido && c.severidad === 'WARNING').length

                  const getScoreColor = (pct) => {
                    if (pct >= 90) return '#800000'
                    if (pct >= 70) return '#9e2a2b'
                    return '#5c0000'
                  }

                  const ringRadius = 28
                  const ringCircumference = 2 * Math.PI * ringRadius
                  const ringOffset = ringCircumference - (overallPct / 100) * ringCircumference
                  const overallColor = getScoreColor(overallPct)
                  const pmcColor = getScoreColor(pmcPct)
                  const scieloColor = getScoreColor(scieloPct)

                  return (
                    <>
                      {/* Banner Resumen de Efectividad Global */}
                      <div className="compliance-overview-banner">
                        <div className="compliance-overview-left">
                          <div className="compliance-ring-wrap">
                            <svg className="compliance-ring-svg" viewBox="0 0 68 68">
                              <circle className="compliance-ring-bg" cx="34" cy="34" r={ringRadius} />
                              <circle
                                className="compliance-ring-progress"
                                cx="34"
                                cy="34"
                                r={ringRadius}
                                stroke={overallColor}
                                strokeDasharray={ringCircumference}
                                strokeDashoffset={ringOffset}
                              />
                            </svg>
                            <div className="compliance-ring-text" style={{ color: overallColor }}>
                              {overallPct}%
                            </div>
                          </div>
                          <div>
                            <h4 className="compliance-overview-title">Efectividad Global del XML Generado</h4>
                            <p className="compliance-overview-sub">
                              <strong>{totalPassed}</strong> de <strong>{totalChecks}</strong> reglas técnicas superadas entre PubMed Central y SciELO.
                            </p>
                          </div>
                        </div>

                        <div className="compliance-overview-pills">
                          <div className="compliance-stat-pill">
                            <span className="compliance-stat-pill-label">PMC Style</span>
                            <span className="compliance-stat-pill-val" style={{ color: pmcColor }}>
                              {pmcPct}% <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--ink-soft)' }}>({pmcPassed}/{pmcTotal})</span>
                            </span>
                          </div>
                          <div className="compliance-stat-pill">
                            <span className="compliance-stat-pill-label">SciELO SPS</span>
                            <span className="compliance-stat-pill-val" style={{ color: scieloColor }}>
                              {scieloPct}% <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--ink-soft)' }}>({scieloPassed}/{scieloTotal})</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                        {/* Tarjeta PubMed Central (PMC) */}
                        <div style={{
                          border: '1px solid var(--rule)',
                          borderRadius: '6px',
                          padding: '14px',
                          background: '#fff',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '6px' }}>
                            <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>PubMed Central (PMC)</strong>
                            <span style={{
                              padding: '3px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: 700,
                              fontFamily: "'JetBrains Mono', monospace",
                              background: complianceReport.pmcApto ? '#fdf2f2' : '#fee2e2',
                              color: complianceReport.pmcApto ? '#800000' : '#dc2626',
                              border: `1px solid ${complianceReport.pmcApto ? '#e6b8b8' : '#ef4444'}`
                            }}>
                              {complianceReport.pmcApto ? '✓ APTO PARA PMC' : '⚠️ REQUIERE AJUSTES'}
                            </span>
                          </div>

                          <div className="compliance-meter">
                            <div className="compliance-meter-header">
                              <span className="compliance-meter-pct" style={{ color: pmcColor }}>{pmcPct}%</span>
                              <span className="compliance-meter-count">{pmcPassed} / {pmcTotal} reglas cumplidas</span>
                            </div>
                            <div className="compliance-progress-track">
                              <div
                                className="compliance-progress-fill"
                                style={{ width: `${pmcPct}%`, background: `linear-gradient(90deg, #5c0000 0%, ${pmcColor} 100%)` }}
                              />
                            </div>
                          </div>

                          <p style={{ margin: 0, fontSize: '12px', color: 'var(--ink-soft)' }}>
                            {complianceReport.pmcApto
                              ? (pmcWarnings > 0
                                  ? `Apto para PMC (${pmcWarnings} advertencia(s) no bloqueante(s)).`
                                  : `Cumple con los ${pmcTotal} requisitos formales del PMC Style Checker.`)
                              : `Se detectaron ${pmcErrors} error(es) bloqueante(s)${pmcWarnings > 0 ? ` y ${pmcWarnings} advertencia(s)` : ''}.`}
                          </p>
                          <button
                            type="button"
                            className="secondary"
                            style={{ padding: '5px 10px', fontSize: '11px', width: 'fit-content' }}
                            onClick={() => setShowPmcDetails(!showPmcDetails)}
                          >
                            {showPmcDetails ? '▲ Ocultar checklist' : `▼ Ver checklist de reglas (${pmcTotal})`}
                          </button>
                          {showPmcDetails && (
                            <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {pmcChecks.map(c => {
                                const isWarn = !c.cumplido && c.severidad === 'WARNING'
                                return (
                                <div key={c.codigo} style={{
                                  padding: '6px 8px',
                                  borderRadius: '4px',
                                  background: c.cumplido ? '#fdf9f9' : (isWarn ? '#fffbeb' : '#fee2e2'),
                                  border: `1px solid ${c.cumplido ? '#ecdada' : (isWarn ? '#f59e0b' : '#ef4444')}`,
                                  borderLeft: c.cumplido ? '1px solid #ecdada' : `4px solid ${isWarn ? '#d97706' : '#dc2626'}`,
                                  fontSize: '11.5px'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: c.cumplido ? '#800000' : (isWarn ? '#b45309' : '#b91c1c') }}>
                                    <span>{c.cumplido ? '✓' : (isWarn ? '⚠' : '✕')}</span>
                                    <span>[{c.codigo}] {c.nombre}</span>
                                    {!c.cumplido && (
                                      <span style={{
                                        fontSize: '9.5px',
                                        padding: '1px 5px',
                                        borderRadius: '3px',
                                        background: isWarn ? '#fef3c7' : '#fecaca',
                                        color: isWarn ? '#92400e' : '#991b1b',
                                        fontFamily: "'JetBrains Mono', monospace"
                                      }}>
                                        {isWarn ? 'WARNING' : 'ERROR'}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '11px', color: c.cumplido ? 'var(--ink-soft)' : (isWarn ? '#78350f' : '#7f1d1d'), marginTop: '2px', paddingLeft: '14px' }}>
                                    {c.detalle}
                                  </div>
                                </div>
                              )})}
                            </div>
                          )}
                        </div>

                        {/* Tarjeta SciELO (SPS 1.9 / 1.10) */}
                        <div style={{
                          border: '1px solid var(--rule)',
                          borderRadius: '6px',
                          padding: '14px',
                          background: '#fff',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '6px' }}>
                            <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>SciELO (SPS 1.9 / 1.10)</strong>
                            <span style={{
                              padding: '3px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: 700,
                              fontFamily: "'JetBrains Mono', monospace",
                              background: scieloApto ? '#fdf2f2' : '#fee2e2',
                              color: scieloApto ? '#800000' : '#dc2626',
                              border: `1px solid ${scieloApto ? '#e6b8b8' : '#ef4444'}`
                            }}>
                              {scieloApto ? '✓ APTO PARA SCIELO' : '⚠️ REQUIERE AJUSTES'}
                            </span>
                          </div>

                          <div className="compliance-meter">
                            <div className="compliance-meter-header">
                              <span className="compliance-meter-pct" style={{ color: scieloColor }}>{scieloPct}%</span>
                              <span className="compliance-meter-count">{scieloPassed} / {scieloTotal} reglas cumplidas</span>
                            </div>
                            <div className="compliance-progress-track">
                              <div
                                className="compliance-progress-fill"
                                style={{ width: `${scieloPct}%`, background: `linear-gradient(90deg, #5c0000 0%, ${scieloColor} 100%)` }}
                              />
                            </div>
                          </div>

                          <p style={{ margin: 0, fontSize: '12px', color: 'var(--ink-soft)' }}>
                            {scieloApto
                              ? (scieloWarnings > 0
                                  ? `Apto para SciELO SPS (${scieloWarnings} advertencia(s) no bloqueante(s)).`
                                  : `Cumple con los ${scieloTotal} criterios oficiales del SciELO Publishing Schema.`)
                              : `Se detectaron ${scieloErrors} error(es) bloqueante(s)${scieloWarnings > 0 ? ` y ${scieloWarnings} advertencia(s)` : ''}.`}
                          </p>
                          <button
                            type="button"
                            className="secondary"
                            style={{ padding: '5px 10px', fontSize: '11px', width: 'fit-content' }}
                            onClick={() => setShowScieloDetails(!showScieloDetails)}
                          >
                            {showScieloDetails ? '▲ Ocultar checklist' : `▼ Ver checklist de reglas (${scieloTotal})`}
                          </button>
                          {showScieloDetails && (
                            <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {scieloChecks.map(c => {
                                const isWarn = !c.cumplido && c.severidad === 'WARNING'
                                return (
                                <div key={c.codigo} style={{
                                  padding: '6px 8px',
                                  borderRadius: '4px',
                                  background: c.cumplido ? '#fdf9f9' : (isWarn ? '#fffbeb' : '#fee2e2'),
                                  border: `1px solid ${c.cumplido ? '#ecdada' : (isWarn ? '#f59e0b' : '#ef4444')}`,
                                  borderLeft: c.cumplido ? '1px solid #ecdada' : `4px solid ${isWarn ? '#d97706' : '#dc2626'}`,
                                  fontSize: '11.5px'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: c.cumplido ? '#800000' : (isWarn ? '#b45309' : '#b91c1c') }}>
                                    <span>{c.cumplido ? '✓' : (isWarn ? '⚠' : '✕')}</span>
                                    <span>[{c.codigo}] {c.nombre}</span>
                                    {!c.cumplido && (
                                      <span style={{
                                        fontSize: '9.5px',
                                        padding: '1px 5px',
                                        borderRadius: '3px',
                                        background: isWarn ? '#fef3c7' : '#fecaca',
                                        color: isWarn ? '#92400e' : '#991b1b',
                                        fontFamily: "'JetBrains Mono', monospace"
                                      }}>
                                        {isWarn ? 'WARNING' : 'ERROR'}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '11px', color: c.cumplido ? 'var(--ink-soft)' : (isWarn ? '#78350f' : '#7f1d1d'), marginTop: '2px', paddingLeft: '14px' }}>
                                    {c.detalle}
                                  </div>
                                </div>
                              )})}
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )
                })()
              ) : (
                <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                  Hacé clic en &quot;Re-auditar&quot; o convertí un manuscrito para obtener el informe automático de aptitud.
                </div>
              )}
            </div>

            <div className="stylechecker-actions">
              <a
                href="https://manager.scielo.org/tools/validators/stylechecker/"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-validator scielo-btn"
              >
                <span className="validator-icon">✓</span>
                <span>Validar en <strong>SciELO Stylechecker</strong> ↗</span>
              </a>

              <a
                href="https://pmc.ncbi.nlm.nih.gov/tools/stylechecker/"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-validator pmc-btn"
              >
                <span className="validator-icon">✓</span>
                <span>Validar en <strong>PMC Stylechecker</strong> ↗</span>
              </a>

              <button
                type="button"
                className="btn-validator copy-btn"
                onClick={handleCopyXml}
              >
                <span>{copied ? '✓ ¡XML Copiado al Portapapeles!' : '📋 Copiar XML al Portapapeles'}</span>
              </button>
            </div>
          </div>
        )}

        {/* BLOQUE 03 · EDITOR Y VISOR DE CÓDIGO XML (Solo Editores) */}
        {!isAdmin && xml && (
          <div className="sheet xml-editor-sheet" data-label={`03 · PREVISUALIZACIÓN & EDITOR XML${imageCount ? ` · ${imageCount} IMAGEN(ES)` : ''}`}>
            <div className="xml-editor-header">
              <div className="xml-editor-title-group">
                <div className="xml-tab active">
                  <span className="xml-tab-icon">‹/›</span>
                  <span className="xml-tab-name">{file ? `${stripExtension(file.name)}.xml` : 'documento-jats.xml'}</span>
                  <span className="xml-format-pill">{front?.spsVersion || 'sps-1.9'}</span>
                </div>
                <div className="xml-editor-meta">
                  <span className="xml-meta-chip">
                    <strong>{xmlLines.length.toLocaleString()}</strong> líneas
                  </span>
                  <span className="xml-meta-chip">
                    <strong>{(new Blob([xml]).size / 1024).toFixed(1)}</strong> KB
                  </span>
                  <span className="xml-meta-chip validation-chip valid">
                    ● JATS XML Válido
                  </span>
                </div>
              </div>

              <div className="xml-toolbar-actions">
                {/* Switcher: Resaltador / Editor Directo */}
                <div className="xml-view-mode-switch">
                  <button
                    type="button"
                    className={`mode-btn ${editorMode === 'preview' ? 'active' : ''}`}
                    onClick={() => setEditorMode('preview')}
                    title="Vista de sólo lectura con resaltado de sintaxis profesional"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    <span>Visor Resaltado</span>
                  </button>
                  <button
                    type="button"
                    className={`mode-btn ${editorMode === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      if (!requireEditorAccess()) return
                      setRawXmlDraft(xml)
                      setRawXmlError('')
                      setEditorMode('edit')
                      setWantsToEdit(true)
                    }}
                    disabled={!isEditor}
                    title={!isEditor ? 'Solo los usuarios con rol Editor pueden editar directamente el XML' : 'Editar directamente las etiquetas y texto del XML'}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                    <span>Editor Directo</span>
                  </button>
                </div>

                {/* Buscador */}
                <div className="xml-search-bar">
                  <svg className="search-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  <input
                    type="text"
                    placeholder="Buscar etiqueta o texto…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="xml-search-input"
                  />
                  {searchQuery && (
                    <span className="search-counter">
                      {matchCount} coincidencia{matchCount === 1 ? '' : 's'}
                    </span>
                  )}
                  {searchQuery && (
                    <button type="button" className="clear-search-btn" onClick={() => setSearchQuery('')}>×</button>
                  )}
                </div>

                {/* Wrap toggle */}
                <button
                  type="button"
                  className={`toolbar-icon-btn ${wrapLines ? 'active' : ''}`}
                  onClick={() => setWrapLines(!wrapLines)}
                  title={wrapLines ? 'Desactivar ajuste de línea' : 'Activar ajuste de línea'}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg>
                  <span>Ajustar</span>
                </button>

                {/* Expand / Minimize */}
                <button
                  type="button"
                  className={`toolbar-icon-btn ${isExpanded ? 'active' : ''}`}
                  onClick={() => setIsExpanded(!isExpanded)}
                  title={isExpanded ? 'Reducir altura' : 'Expandir ventana del editor'}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    {isExpanded ? (
                      <path d="M4 14h6v6m10-10h-6V4m0 6l7-7M3 21l7-7" />
                    ) : (
                      <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                    )}
                  </svg>
                  <span>{isExpanded ? 'Reducir' : 'Expandir'}</span>
                </button>

                {/* Copiar XML */}
                <button
                  type="button"
                  className={`toolbar-icon-btn copy-action-btn ${copied ? 'copied' : ''}`}
                  onClick={handleCopyXml}
                  title="Copiar código XML completo al portapapeles"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  <span>{copied ? '¡Copiado!' : 'Copiar'}</span>
                </button>
              </div>
            </div>

            {/* CUERPO DEL EDITOR */}
            {editorMode === 'preview' ? (
              <div className={`xml-code-wrapper ${wrapLines ? 'wrap' : ''} ${isExpanded ? 'expanded' : ''}`}>
                <table className="xml-code-table">
                  <tbody>
                    {highlightedLines.map((lineHtml, i) => (
                      <tr key={i} className="xml-code-row">
                        <td className="xml-gutter-cell" aria-hidden="true">
                          <span className="gutter-num">{i + 1}</span>
                        </td>
                        <td
                          className="xml-line-content"
                          dangerouslySetInnerHTML={{ __html: lineHtml || '&nbsp;' }}
                        />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className={`xml-direct-edit-container ${isExpanded ? 'expanded' : ''}`}>
                <div className="direct-edit-banner">
                  <div className="direct-edit-info">
                    <span className="edit-pill">MODO EDICIÓN DIRECTA</span>
                    <span>Modificá el código XML. Al guardar, se sincronizarán los metadatos y la estructura en tiempo real.</span>
                  </div>
                  <div className="direct-edit-actions">
                    <button
                      type="button"
                      className="save-direct-btn"
                      onClick={handleSaveRawXml}
                    >
                      ✓ Guardar y Sincronizar XML
                    </button>
                    <button
                      type="button"
                      className="discard-direct-btn"
                      onClick={() => {
                        setRawXmlDraft(xml)
                        setRawXmlError('')
                        setEditorMode('preview')
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>

                {rawXmlError && (
                  <div className="xml-edit-error-banner">
                    ⚠️ {rawXmlError}
                  </div>
                )}
                {rawXmlSaved && (
                  <div className="xml-edit-success-banner">
                    ✓ XML actualizado y validado con éxito
                  </div>
                )}

                <div className="direct-textarea-wrapper">
                  <textarea
                    className={`xml-raw-textarea ${wrapLines ? 'wrap' : ''}`}
                    value={rawXmlDraft}
                    onChange={(e) => {
                      setRawXmlDraft(e.target.value)
                      setRawXmlError('')
                      setRawXmlSaved(false)
                    }}
                    spellCheck="false"
                    placeholder="Contenido XML..."
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="credit">UNLa · spring boot · apache poi · react — conversor docx→jats</footer>
    </div>
  )
}