/**
 * Resaltador de sintaxis XML procesado línea por línea para evitar bloqueos
 * en el hilo de UI con XMLs grandes (> 100 KB). Soporta declaraciones,
 * comentarios, etiquetas JATS, atributos, valores entrecomillados y búsqueda.
 */
export function highlightXmlLine(rawLine) {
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

export function highlightXml(xml, searchQuery = '') {
  if (!xml) return ''

  const lines = xml.split('\n')
  let result = lines.map(highlightXmlLine).join('\n')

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

export function stripExtension(name) {
  if (!name) return 'documento'
  const idx = name.lastIndexOf('.')
  return idx > 0 ? name.slice(0, idx) : name
}

export function getXmlTagValue(xml, tagName) {
  if (!xml) return ''
  try {
    const document = new DOMParser().parseFromString(xml, 'application/xml')
    const node = Array.from(document.getElementsByTagName('*')).find((element) => element.localName === tagName)
    return node?.textContent?.trim() || ''
  } catch {
    return ''
  }
}

export function firstDescendant(element, tagName) {
  return Array.from(element?.getElementsByTagName('*') || [])
    .find((node) => node.localName === tagName) || null
}

export function descendants(element, tagName) {
  return Array.from(element?.getElementsByTagName('*') || [])
    .filter((node) => node.localName === tagName)
}

export function elementText(element) {
  return element?.textContent?.replace(/\s+/g, ' ').trim() || ''
}

export function formatAffiliation(affiliation) {
  if (!affiliation) return ''

  const institutions = descendants(affiliation, 'institution').map(elementText).filter(Boolean)
  const locations = ['city', 'state', 'country']
    .flatMap((tag) => descendants(affiliation, tag).map(elementText))
    .filter(Boolean)
  const values = [...new Set([...institutions, ...locations])]
  return values.length ? values.join(', ') : elementText(affiliation)
}

export function parseAuthorsFromXml(xmlText) {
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
  } catch {
    return []
  }
}

