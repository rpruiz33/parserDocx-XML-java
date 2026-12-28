import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './index.css'
import AuthBar from './componentes/AuthBar'
import AuthModal from './componentes/AuthModal'
import Masthead from './componentes/Masthead'
import UploadSection from './componentes/UploadSection'
import DatabaseRecords from './componentes/DatabaseRecords'
import AdminPanel from './componentes/AdminPanel'
import FrontEditorSection from './componentes/FrontEditorSection'
import QualityCenter from './componentes/QualityCenter'
import XmlViewerSection from './componentes/XmlViewerSection'
import {
  getXmlTagValue,
  highlightXmlLine,
  parseAuthorsFromXml,
  stripExtension,
} from './utils/xmlUtils'
import {
  CC_LICENSES,
  PRESET_GENERICO,
  PRESET_SALUD_COLECTIVA,
  validateFrontMetadata,
} from './utils/frontValidation'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080'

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
  const [downloadingZip, setDownloadingZip] = useState(false)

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
  const [editorMode, setEditorMode] = useState('preview')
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
  const [authTab, setAuthTab] = useState('login')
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

  useEffect(() => {
    if (authToken) {
      fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${authToken}` },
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
      if (!res.ok) throw new Error(data.error || 'Credenciales inválidas')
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
      if (!res.ok) throw new Error(data.error || 'Error al registrar usuario')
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
    } catch {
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
        fetch(`${API_BASE}/api/documentos`, { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch(`${API_BASE}/api/articulos`, { headers: { Authorization: `Bearer ${authToken}` } }),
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
    } catch {
      setDbError('No se pudo conectar con la base de datos. Asegurate de que el servicio esté iniciado en tu máquina.')
    } finally {
      setLoadingDb(false)
    }
  }, [authToken, canViewDb])

  useEffect(() => {
    fetchDbDocs()
  }, [fetchDbDocs])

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
        if (res.ok) data = await res.json()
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
        : ((directMetadata?.authors && directMetadata.authors.length) ? directMetadata.authors : parsedAuthors)

      const normalizedAuthors = (rawAuthors || []).map((author, index) => {
        const parsedAuthor = parsedAuthors[index] || {}
        return {
          ...parsedAuthor,
          ...author,
          affiliation: author.affiliation || parsedAuthor.affiliation || '',
          email: author.email || parsedAuthor.email || '',
        }
      })

      setFront({
        articleType: data.articleType || defaultFrontValues.articleType,
        dtdVersion: data.dtdVersion || defaultFrontValues.dtdVersion,
        spsVersion: data.spsVersion || defaultFrontValues.spsVersion,
        xmlLang: data.xmlLang || defaultFrontValues.xmlLang,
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
        articleTitle: data.articleTitle || directMetadata?.articleTitle || parsedFromXml.articleTitle || defaultFrontValues.articleTitle,
        subtitle: data.subtitle || directMetadata?.subtitle || parsedFromXml.subtitle || defaultFrontValues.subtitle,
        transTitleEn: data.transTitle || directMetadata?.transTitleEn || parsedFromXml.transTitleEn || defaultFrontValues.transTitleEn,
        abstractEs: data.abstractText || directMetadata?.abstractEs || parsedFromXml.abstractEs || defaultFrontValues.abstractEs,
        abstractEn: data.transAbstractText || directMetadata?.abstractEn || parsedFromXml.abstractEn || defaultFrontValues.abstractEn,
        keywordsEs: (data.keywordsEs && data.keywordsEs.length) ? data.keywordsEs : (directMetadata?.keywordsEs || []),
        keywordsEn: (data.keywordsEn && data.keywordsEn.length) ? data.keywordsEn : (directMetadata?.keywordsEn || []),
        authors: normalizedAuthors,
      })
      setFrontValidationAttempted(false)
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setLoadingFront(false)
    }
  }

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

  const handlePreview = async () => {
    if (!requireEditorAccess() || !file) return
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

  const updateFrontField = (key, value) => setFront((prev) => ({ ...prev, [key]: value }))

  const applyPreset = (presetKey) => {
    const preset = presetKey === 'salud-colectiva' ? PRESET_SALUD_COLECTIVA : PRESET_GENERICO
    setFront((prev) => ({
      ...prev,
      ...preset,
      ...(presetKey !== 'salud-colectiva' ? { authors: [] } : {}),
    }))
    setFrontValidationAttempted(false)
    setStatus({
      type: 'ok',
      message: `Plantilla aplicada: ${presetKey === 'salud-colectiva' ? 'Salud Colectiva (UNLa)' : 'Revista Científica Multirevista (campos limpios)'}`,
    })
  }

  const handleLicensePresetChange = (key) => {
    const lic = CC_LICENSES[key]
    if (lic) setFront((prev) => ({ ...prev, licenseUrl: lic.url, licenseText: lic.text }))
  }

  const updateAuthorField = (index, key, value) => {
    setFront((prev) => ({
      ...prev,
      authors: prev.authors.map((a, i) => (i === index ? { ...a, [key]: value } : a)),
    }))
  }

  const addAuthor = () => {
    setFront((prev) => ({
      ...prev,
      authors: [...prev.authors, { givenNames: '', surname: '', orcid: '', email: '', affiliation: '' }],
    }))
  }

  const removeAuthor = (index) => {
    setFront((prev) => ({
      ...prev,
      authors: prev.authors.filter((_, i) => i !== index),
    }))
  }

  const splitKeywords = (value) => (Array.isArray(value) ? value : (value || '').split(',').map((k) => k.trim()).filter(Boolean))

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
    if (!requireEditorAccess() || !front || !xml) return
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
      setStatus(
        data.valid
          ? { type: 'ok', message: 'Cambios aplicados con éxito · El XML cumple con la estructura requerida' }
          : { type: 'error', message: `Cambios aplicados con advertencias: ${data.validationErrors?.join('; ') || ''}` },
      )
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setApplyingFront(false)
    }
  }

  const handleExportEditedXml = async () => {
    if (!requireEditorAccess() || !xml) return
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
    } catch {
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

  const handleDownloadZip = async () => {
    if (!requireEditorAccess() || !file) return
    setDownloadingZip(true)
    setStatus(null)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch(`${API_BASE}/api/convert/package`, {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        body: form,
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || 'No se pudo generar el paquete ZIP')
      }
      const blob = await res.blob()
      const baseName = stripExtension(file.name)
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `${baseName}-jats.zip`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      setStatus({ type: 'ok', message: `Paquete ZIP (${baseName}-jats.zip) con article.xml + images/ descargado con éxito.` })
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setDownloadingZip(false)
    }
  }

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
        fetch(`${API_BASE}/api/admin/usuarios`, { headers: { Authorization: `Bearer ${authToken}` } }),
        fetch(`${API_BASE}/api/admin/resumen`, { headers: { Authorization: `Bearer ${authToken}` } }),
      ])
      if (!usersRes.ok) {
        const err = await usersRes.json().catch(() => ({}))
        throw new Error(err.error || 'No se pudieron cargar los usuarios')
      }
      const usersData = await usersRes.json()
      setAdminUsers(Array.isArray(usersData) ? usersData : [])
      if (summaryRes.ok) setAdminSummary(await summaryRes.json())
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
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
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
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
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
    if (!requireEditorAccess() || !xml) return
    setSavingDb(true)
    setStatus(null)
    try {
      const rawName = file?.name || 'documento.xml'
      const xmlFileName = `${stripExtension(rawName)}.xml`
      const match = rawName.match(/\d+/)
      const extractedId = front?.publisherId || (match ? match[0] : '')
      const isValidXml = Boolean(complianceReport?.pmcApto && (complianceReport?.scieloApto ?? complianceReport?.redalycApto))
      const res = await fetch(`${API_BASE}/api/documentos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          nombreArchivo: xmlFileName,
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
      setStatus({ type: 'ok', message: `✓ XML guardado con éxito en la base de datos (Registro ID: #${guardado.id})` })
      await fetchDbDocs()
    } catch (err) {
      setStatus({ type: 'error', message: err.message })
    } finally {
      setSavingDb(false)
    }
  }

  const handleLoadFromDb = async (doc) => {
    if (!doc || !doc.id || !canViewDb) return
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
      setStatus({ type: 'ok', message: `XML del artículo cargado desde la base de datos (ID: #${fullDoc.id} · ${fullDoc.nombreArchivo})` })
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
    if (!canViewDb || !window.confirm('¿Eliminar este archivo Word de la tabla articulos?')) return
    try {
      const res = await fetch(`${API_BASE}/api/articulos/${id}`, {
        method: 'DELETE',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      })
      if (res.ok) {
        setStatus({ type: 'ok', message: `Artículo Word #${id} eliminado de la base de datos` })
        await fetchDbDocs()
      }
    } catch {
      setStatus({ type: 'error', message: 'Error al eliminar el artículo Word' })
    }
  }

  const handleDeleteFromDb = async (id) => {
    if (!canViewDb || !window.confirm('¿Eliminar este registro de la base de datos?')) return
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
    } catch {
      setStatus({ type: 'error', message: 'Error al eliminar el registro de la base de datos' })
    }
  }

  return (
    <div className="container">
      <AuthBar currentUser={currentUser} onLogout={handleLogout} />

      <AuthModal
        show={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        authTab={authTab}
        setAuthTab={setAuthTab}
        authError={authError}
        setAuthError={setAuthError}
        authLoading={authLoading}
        loginForm={loginForm}
        setLoginForm={setLoginForm}
        showLoginPassword={showLoginPassword}
        setShowLoginPassword={setShowLoginPassword}
        handleLoginSubmit={handleLoginSubmit}
        registerForm={registerForm}
        setRegisterForm={setRegisterForm}
        showRegisterPassword={showRegisterPassword}
        setShowRegisterPassword={setShowRegisterPassword}
        showConfirmPassword={showConfirmPassword}
        setShowConfirmPassword={setShowConfirmPassword}
        handleRegisterSubmit={handleRegisterSubmit}
      />

      <Masthead
        currentUser={currentUser}
        onOpenLogin={() => {
          setAuthError('')
          setShowLoginModal(true)
        }}
      />

      <main className="workspace">
        {!isAdmin && (
          <UploadSection
            inputRef={inputRef}
            file={file}
            dragging={dragging}
            setDragging={setDragging}
            onDrop={onDrop}
            pickFile={pickFile}
            isEditor={isEditor}
            currentUser={currentUser}
            onOpenLogin={() => {
              setAuthError('')
              setShowLoginModal(true)
            }}
            loading={loading}
            downloadingByArticleId={false}
            downloadingZip={downloadingZip}
            handlePreview={handlePreview}
            handleDownload={handleDownload}
            handleDownloadZip={handleDownloadZip}
          />
        )}

        {status && (
          <div className={`status ${status.type}`}>
            {status.type === 'error' ? '✕ ' : '✓ '}{status.message}
          </div>
        )}

        <DatabaseRecords
          canViewDb={canViewDb}
          isEditor={isEditor}
          dbDocs={dbDocs}
          articulosDb={articulosDb}
          loadingDb={loadingDb}
          dbError={dbError}
          fetchDbDocs={fetchDbDocs}
          handleLoadFromDb={handleLoadFromDb}
          handleDownloadFromDb={handleDownloadFromDb}
          handleDeleteFromDb={handleDeleteFromDb}
          handleDownloadArticulo={handleDownloadArticulo}
          handleDeleteArticulo={handleDeleteArticulo}
        />

        <AdminPanel
          isAdmin={isAdmin}
          adminSummary={adminSummary}
          dbDocs={dbDocs}
          adminUsers={adminUsers}
          adminError={adminError}
          loadingAdmin={loadingAdmin}
          currentUser={currentUser}
          fetchAdminData={fetchAdminData}
          handleChangeUserRole={handleChangeUserRole}
          handleToggleUserActive={handleToggleUserActive}
        />

        {loadingFront && <div className="status">Cargando y parseando metadatos del XML…</div>}

        {!isAdmin && (
          <FrontEditorSection
            front={front}
            wantsToEdit={wantsToEdit}
            setWantsToEdit={setWantsToEdit}
            isEditor={isEditor}
            requireEditorAccess={requireEditorAccess}
            applyPreset={applyPreset}
            updateFrontField={updateFrontField}
            getFrontFieldError={getFrontFieldError}
            getAuthorFieldError={getAuthorFieldError}
            handleLicensePresetChange={handleLicensePresetChange}
            addAuthor={addAuthor}
            removeAuthor={removeAuthor}
            updateAuthorField={updateAuthorField}
            frontValidation={frontValidation}
            frontValidationAttempted={frontValidationAttempted}
            handleApplyFront={handleApplyFront}
            applyingFront={applyingFront}
            handleExportEditedXml={handleExportEditedXml}
            exportingXml={exportingXml}
            handleSaveToDb={handleSaveToDb}
            savingDb={savingDb}
            xml={xml}
          />
        )}

        {!isAdmin && (
          <QualityCenter
            xml={xml}
            auditingCompliance={auditingCompliance}
            complianceReport={complianceReport}
            runComplianceAudit={runComplianceAudit}
            showPmcDetails={showPmcDetails}
            setShowPmcDetails={setShowPmcDetails}
            showScieloDetails={showScieloDetails}
            setShowScieloDetails={setShowScieloDetails}
            copied={copied}
            handleCopyXml={handleCopyXml}
          />
        )}

        {!isAdmin && (
          <XmlViewerSection
            xml={xml}
            file={file}
            front={front}
            imageCount={imageCount}
            xmlLines={xmlLines}
            highlightedLines={highlightedLines}
            editorMode={editorMode}
            setEditorMode={setEditorMode}
            isEditor={isEditor}
            requireEditorAccess={requireEditorAccess}
            setRawXmlDraft={setRawXmlDraft}
            setRawXmlError={setRawXmlError}
            setWantsToEdit={setWantsToEdit}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            matchCount={matchCount}
            wrapLines={wrapLines}
            setWrapLines={setWrapLines}
            isExpanded={isExpanded}
            setIsExpanded={setIsExpanded}
            copied={copied}
            handleCopyXml={handleCopyXml}
            rawXmlDraft={rawXmlDraft}
            rawXmlError={rawXmlError}
            rawXmlSaved={rawXmlSaved}
            setRawXmlSaved={setRawXmlSaved}
            handleSaveRawXml={handleSaveRawXml}
          />
        )}
      </main>

      <footer className="credit">UNLa · spring boot · apache poi · react — Parser Colectivo</footer>
    </div>
  )
}
