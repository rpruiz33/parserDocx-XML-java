import AutoInput from './AutoInput'
import FieldLabel from './FieldLabel'
import { CC_LICENSES } from '../utils/frontValidation'
import '../estilos/FrontEditorSection.css'

export default function FrontEditorSection({
  front,
  wantsToEdit,
  setWantsToEdit,
  isEditor,
  requireEditorAccess,
  applyPreset,
  updateFrontField,
  getFrontFieldError,
  getAuthorFieldError,
  handleLicensePresetChange,
  addAuthor,
  removeAuthor,
  updateAuthorField,
  frontValidation,
  frontValidationAttempted,
  handleApplyFront,
  applyingFront,
  handleExportEditedXml,
  exportingXml,
  handleSaveToDb,
  savingDb,
  xml,
}) {
  if (!front) return null

  return (
    <div
      className="sheet editor-sheet"
      data-label={
        wantsToEdit
          ? '02 · CONFIGURACIÓN Y METADATOS EDITORIALES (MODO EDICIÓN)'
          : '02 · METADATOS EDITORIALES (MODO LECTURA)'
      }
    >
      {!wantsToEdit ? (
        <div style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                <h2 style={{ margin: 0, fontSize: '22px', fontFamily: "'Source Serif 4', serif", color: 'var(--ink)' }}>
                  Metadatos Editoriales JATS
                </h2>
                <span className="readonly-badge">SOLO LECTURA</span>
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
                opacity: isEditor ? 1 : 0.55,
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
              <span>HABILITAR MODO EDICIÓN</span>
            </button>
          </div>

          <div className="readonly-summary-grid">
            <div>
              <span className="readonly-label">Título del Artículo:</span>
              <div className="readonly-value ellipsis" title={front.articleTitle || 'Sin título'}>
                {front.articleTitle || 'Sin título'}
              </div>
            </div>
            <div>
              <span className="readonly-label">Revista / Publicación:</span>
              <div className="readonly-value">
                {front.journalTitle || 'No especificada'}
              </div>
            </div>
            <div>
              <span className="readonly-label">Autores ({front.authors?.length || 0}):</span>
              <div className="readonly-value ellipsis">
                {front.authors?.map((a) => `${a.givenNames || ''} ${a.surname || ''}`.trim()).filter(Boolean).join(', ') || 'Sin autores'}
              </div>
            </div>
            <div>
              <span className="readonly-label">Estándar SPS & Tipo:</span>
              <div className="readonly-value" style={{ color: 'var(--accent)' }}>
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
                <span className="editing-badge">MODO EDICIÓN ACTIVO</span>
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
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg>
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
                    placeholder="Ej. 10.1234/revista.2026.001"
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
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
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
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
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
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>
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
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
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
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></svg>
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
  )
}

