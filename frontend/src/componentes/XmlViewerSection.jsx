import { stripExtension } from '../utils/xmlUtils'
import '../estilos/XmlViewerSection.css'

export default function XmlViewerSection({
  xml,
  file,
  front,
  imageCount,
  xmlLines,
  highlightedLines,
  editorMode,
  setEditorMode,
  isEditor,
  requireEditorAccess,
  setRawXmlDraft,
  setRawXmlError,
  setWantsToEdit,
  searchQuery,
  setSearchQuery,
  matchCount,
  wrapLines,
  setWrapLines,
  isExpanded,
  setIsExpanded,
  copied,
  handleCopyXml,
  rawXmlDraft,
  rawXmlError,
  rawXmlSaved,
  setRawXmlSaved,
  handleSaveRawXml,
}) {
  if (!xml) return null

  return (
    <div
      className="sheet xml-editor-sheet"
      data-label={`03 · PREVISUALIZACIÓN & EDITOR XML${imageCount ? ` · ${imageCount} IMAGEN(ES)` : ''}`}
    >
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
          <div className="xml-view-mode-switch">
            <button
              type="button"
              className={`mode-btn ${editorMode === 'preview' ? 'active' : ''}`}
              onClick={() => setEditorMode('preview')}
              title="Vista de sólo lectura con resaltado de sintaxis profesional"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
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
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
              <span>Editor Directo</span>
            </button>
          </div>

          <div className="xml-search-bar">
            <svg className="search-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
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

          <button
            type="button"
            className={`toolbar-icon-btn ${wrapLines ? 'active' : ''}`}
            onClick={() => setWrapLines(!wrapLines)}
            title={wrapLines ? 'Desactivar ajuste de línea' : 'Activar ajuste de línea'}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 10 4 15 9 20" /><path d="M20 4v7a4 4 0 0 1-4 4H4" /></svg>
            <span>Ajustar</span>
          </button>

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

          <button
            type="button"
            className={`toolbar-icon-btn copy-action-btn ${copied ? 'copied' : ''}`}
            onClick={handleCopyXml}
            title="Copiar código XML completo al portapapeles"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
            <span>{copied ? '¡Copiado!' : 'Copiar'}</span>
          </button>
        </div>
      </div>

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
              <button type="button" className="save-direct-btn" onClick={handleSaveRawXml}>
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

          {rawXmlError && <div className="xml-edit-error-banner">⚠️ {rawXmlError}</div>}
          {rawXmlSaved && <div className="xml-edit-success-banner">✓ XML actualizado y validado con éxito</div>}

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
  )
}

