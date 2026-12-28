import '../estilos/UploadSection.css'

export default function UploadSection({
  inputRef,
  file,
  dragging,
  setDragging,
  onDrop,
  pickFile,
  isEditor,
  currentUser,
  onOpenLogin,
  loading,
  downloadingByArticleId,
  downloadingZip,
  handlePreview,
  handleDownload,
  handleDownloadZip,
}) {
  return (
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
        <div className="upload-auth-warning">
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
              onClick={onOpenLogin}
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
        <button
          className="secondary"
          onClick={handleDownloadZip}
          disabled={!file || downloadingZip || !isEditor}
          title={!isEditor ? 'Requiere iniciar sesión como Editor' : 'Descarga article.xml + carpeta images/ en .zip'}
        >
          {downloadingZip ? 'Generando .zip…' : 'DESCARGAR PAQUETE ZIP (.ZIP)'}
        </button>
      </div>
    </div>
  )
}

