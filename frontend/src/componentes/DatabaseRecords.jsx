import '../estilos/DatabaseRecords.css'

export default function DatabaseRecords({
  canViewDb,
  isEditor,
  dbDocs,
  articulosDb,
  loadingDb,
  dbError,
  fetchDbDocs,
  handleLoadFromDb,
  handleDownloadFromDb,
  handleDeleteFromDb,
  handleDownloadArticulo,
  handleDeleteArticulo,
}) {
  if (!canViewDb) return null

  return (
    <>
      {/* REGISTROS EN BASE DE DATOS */}
      <div className="sheet" data-label={`BASE DE DATOS · DOCUMENTOS XML GUARDADOS (${dbDocs.length})`}>
        <div className="db-section-body">
          <div className="db-section-header">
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
            <div className="db-error-box">
              ⚠️ <strong>Aviso de Base de Datos:</strong> {dbError}
              <div style={{ marginTop: '6px', fontSize: '11.5px', color: '#8d6e63' }}>
                Asegurate de que el servicio de base de datos esté iniciado en tu máquina.
              </div>
            </div>
          )}

          {dbDocs.length === 0 ? (
            <div className="db-empty-box">
              No hay documentos guardados en la base de datos aún.
            </div>
          ) : (
            <div className="db-table-wrap">
              <table className="db-table db-table-fixed">
                <thead>
                  <tr>
                    <th style={{ width: '52px' }}>ID</th>
                    <th style={{ width: '68px' }}>CÓDIGO</th>
                    <th>ARCHIVO XML</th>
                    <th style={{ width: '74px' }}>WORD (FK)</th>
                    <th style={{ width: '100px' }}>GENERADO POR</th>
                    <th style={{ width: '108px' }}>ESTADO</th>
                    <th style={{ width: '125px' }}>FECHA GUARDADO</th>
                    <th style={{ width: '215px', textAlign: 'right' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {dbDocs.map((doc) => {
                    const xmlDisplayName = doc.nombreArchivo
                      ? (doc.nombreArchivo.toLowerCase().endsWith('.xml')
                        ? doc.nombreArchivo
                        : `${doc.nombreArchivo.replace(/\.(docx?)$/i, '')}.xml`)
                      : 'documento.xml'
                    return (
                    <tr key={doc.id}>
                      <td data-label="ID" className="db-cell-mono-bold">#{doc.id}</td>
                      <td data-label="Código" className="db-cell-ellipsis">
                        <span className="field-tag-badge" style={{ margin: 0 }}>{doc.codigoArticulo || '—'}</span>
                      </td>
                      <td data-label="Archivo XML" title={xmlDisplayName} className="db-cell-ellipsis">
                        {xmlDisplayName}
                      </td>
                      <td data-label="Word (FK)" className="db-cell-meta">
                        {doc.articuloId ? `Art. #${doc.articuloId}` : '—'}
                      </td>
                      <td data-label="Generado por" title={doc.usuarioCreador || '—'} className="db-cell-meta db-cell-ellipsis">
                        {doc.usuarioCreador || '—'}
                      </td>
                      <td data-label="Estado" style={{ whiteSpace: 'nowrap' }}>
                        <span style={{ color: doc.esValido ? 'var(--accent)' : 'var(--mark)', fontWeight: 600, fontSize: '10.5px', fontFamily: "'JetBrains Mono', monospace" }}>
                          {doc.esValido ? '✓ VÁLIDO JATS' : '⚠️ ERRORES'}
                        </span>
                      </td>
                      <td data-label="Fecha guardado" style={{ color: 'var(--ink-soft)', fontSize: '11.5px', lineHeight: 1.3 }}>
                        {doc.fechaCreacion ? new Date(doc.fechaCreacion).toLocaleString() : '—'}
                      </td>
                      <td data-label="Acciones" className="db-actions-cell">
                        <div className="db-actions-group">
                          {isEditor && (
                            <button
                              type="button"
                              className="secondary db-btn-sm"
                              onClick={() => handleLoadFromDb(doc)}
                              title="Cargar este XML en el previsualizador"
                            >
                              Cargar
                            </button>
                          )}
                          <button
                            type="button"
                            className="secondary db-btn-sm"
                            onClick={() => handleDownloadFromDb(doc)}
                            title="Descargar XML directamente"
                          >
                            Descargar
                          </button>
                          <button
                            type="button"
                            className="secondary db-btn-del"
                            onClick={() => handleDeleteFromDb(doc.id)}
                            title="Eliminar de la base de datos"
                          >
                            ✕
                          </button>
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* APARTADO ARTÍCULOS WORD (.DOCX) SUBIDOS */}
      <div className="sheet" data-label={`ARTÍCULOS · ARCHIVOS WORD (.DOCX) SUBIDOS (${articulosDb.length})`}>
        <div className="db-section-body" style={{ gap: '14px' }}>
          <div>
            <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>Tabla: articulos</strong>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--ink-soft)' }}>
              Manuscritos Word (.docx) originales subidos al sistema y vinculados por clave foránea (<code>articulo_id</code>) con sus XML JATS generados.
            </p>
          </div>
          {articulosDb.length === 0 ? (
            <div className="db-empty-box" style={{ padding: '14px', fontSize: '12.5px' }}>
              No hay archivos Word (.docx) guardados aún.
            </div>
          ) : (
            <div className="db-table-wrap" style={{ overflowX: 'auto' }}>
              <table className="db-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>CÓDIGO</th>
                    <th>ARCHIVO WORD</th>
                    <th>TAMAÑO</th>
                    <th>SUBIDO POR</th>
                    <th>FECHA SUBIDA</th>
                    <th style={{ textAlign: 'right' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {articulosDb.map((art) => (
                    <tr key={art.id}>
                      <td data-label="ID" className="db-cell-mono-bold">#{art.id}</td>
                      <td data-label="Código">
                        <span className="field-tag-badge" style={{ margin: 0 }}>{art.codigoArticulo || '—'}</span>
                      </td>
                      <td data-label="Archivo Word" className="db-cell-ellipsis" style={{ maxWidth: '240px' }}>
                        {art.nombreArchivo}
                      </td>
                      <td data-label="Tamaño" className="db-cell-meta">
                        {(art.tamanoBytes / 1024).toFixed(1)} KB
                      </td>
                      <td data-label="Subido por" className="db-cell-meta">
                        {art.usuarioSubida || '—'}
                      </td>
                      <td data-label="Fecha subida" style={{ color: 'var(--ink-soft)', fontSize: '12px' }}>
                        {art.fechaSubida ? new Date(art.fechaSubida).toLocaleString() : '—'}
                      </td>
                      <td data-label="Acciones" className="db-actions-cell">
                        <div className="db-actions-group">
                          <button
                            type="button"
                            className="secondary db-btn-sm"
                            onClick={() => handleDownloadArticulo(art)}
                            title="Descargar Word (.docx) original"
                          >
                            Descargar .docx
                          </button>
                          <button
                            type="button"
                            className="secondary db-btn-del"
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
    </>
  )
}

