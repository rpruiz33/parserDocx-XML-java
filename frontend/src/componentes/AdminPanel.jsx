import '../estilos/AdminPanel.css'

export default function AdminPanel({
  isAdmin,
  adminSummary,
  dbDocs,
  adminUsers,
  adminError,
  loadingAdmin,
  currentUser,
  fetchAdminData,
  handleChangeUserRole,
  handleToggleUserActive,
}) {
  if (!isAdmin) return null

  const renderSummary = () => {
    if (!adminSummary) return null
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
        <div className="admin-kpi-grid">
          <div className="admin-kpi-card highlight">
            <div className="admin-kpi-label">TOTAL XMLS</div>
            <div className="admin-kpi-value">{totalDocs}</div>
          </div>
          <div className="admin-kpi-card highlight">
            <div className="admin-kpi-label">EFECTIVIDAD PROMEDIO</div>
            <div className="admin-kpi-value accent">
              {adminSummary.promedioEfectividadGlobal ?? validPct}%
            </div>
            <div className="admin-kpi-sub">
              PMC {adminSummary.promedioEfectividadPmc ?? 0}% · SciELO {adminSummary.promedioEfectividadScielo ?? 0}%
            </div>
          </div>
          <div className="admin-kpi-card">
            <div className="admin-kpi-label">EDITORES ACTIVOS</div>
            <div className="admin-kpi-value">
              {adminSummary.editoresActivos}{' '}
              <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--ink-soft)' }}>
                de {adminSummary.totalUsuarios}
              </span>
            </div>
          </div>
          <div className="admin-kpi-card">
            <div className="admin-kpi-label">ADMINS ACTIVOS</div>
            <div className="admin-kpi-value">{adminSummary.adminsActivos}</div>
          </div>
        </div>

        <div className="admin-charts-grid">
          <div className="admin-chart-card">
            <div className="admin-chart-title">Estado de Documentos Generados</div>
            <div className="admin-stacked-bar">
              <div style={{ width: `${validPct}%`, background: 'var(--accent)', transition: 'width 0.4s ease' }} />
              <div style={{ width: `${totalDocs > 0 ? 100 - validPct : 0}%`, background: '#dc2626', transition: 'width 0.4s ease' }} />
            </div>
            <div className="admin-stacked-legend">
              <span style={{ color: 'var(--accent)', fontWeight: 600 }}>● Válidos JATS: {validDocs}</span>
              <span style={{ color: '#dc2626', fontWeight: 600 }}>● Con errores: {errorDocs}</span>
            </div>
          </div>

          <div className="admin-chart-card">
            <div className="admin-chart-title">Conversiones por Editor</div>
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
                      <div className="admin-creator-track">
                        <div className="admin-creator-fill" style={{ width: `${pct}%` }} />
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
  }

  return (
    <div className="sheet" data-label="ADMINISTRACIÓN · GESTIÓN DE USUARIOS Y AUDITORÍA">
      <div className="admin-panel-body">
        <div className="admin-panel-header">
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

        {renderSummary()}

        {adminError && <div className="modal-error" style={{ marginBottom: 0 }}>{adminError}</div>}

        <div className="admin-users-table-wrap">
          <table className="admin-users-table">
            <thead>
              <tr>
                <th>USUARIO</th>
                <th>NOMBRE</th>
                <th>EMAIL</th>
                <th>ROL</th>
                <th>ESTADO</th>
                <th style={{ textAlign: 'right' }}>GESTIÓN</th>
              </tr>
            </thead>
            <tbody>
              {adminUsers.map((u) => {
                const isSelf = currentUser?.id === u.id
                return (
                  <tr key={u.id}>
                    <td style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>
                      {u.username} {isSelf && <span style={{ fontSize: '10px', color: 'var(--ink-soft)' }}>(vos)</span>}
                    </td>
                    <td>{u.nombreCompleto}</td>
                    <td style={{ color: 'var(--ink-soft)' }}>{u.email || '—'}</td>
                    <td>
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
                    <td>
                      <span style={{
                        color: u.activo ? 'var(--accent)' : 'var(--mark)',
                        fontWeight: 600,
                        fontSize: '11px',
                        fontFamily: "'JetBrains Mono', monospace"
                      }}>
                        {u.activo ? '● ACTIVO' : '○ INACTIVO'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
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
  )
}

