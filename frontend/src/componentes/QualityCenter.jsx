import '../estilos/QualityCenter.css'

function ChecklistItems({ checks }) {
  return (
    <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {checks.map((c) => {
        const isWarn = !c.cumplido && c.severidad === 'WARNING'
        return (
          <div
            key={c.codigo}
            style={{
              padding: '6px 8px',
              borderRadius: '4px',
              background: c.cumplido ? '#fdf9f9' : isWarn ? '#fffbeb' : '#fee2e2',
              border: `1px solid ${c.cumplido ? '#ecdada' : isWarn ? '#f59e0b' : '#ef4444'}`,
              borderLeft: c.cumplido ? '1px solid #ecdada' : `4px solid ${isWarn ? '#d97706' : '#dc2626'}`,
              fontSize: '11.5px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 700,
                color: c.cumplido ? '#800000' : isWarn ? '#b45309' : '#b91c1c',
              }}
            >
              <span>{c.cumplido ? '✓' : isWarn ? '⚠' : '✕'}</span>
              <span>[{c.codigo}] {c.nombre}</span>
              {!c.cumplido && (
                <span
                  style={{
                    fontSize: '9.5px',
                    padding: '1px 5px',
                    borderRadius: '3px',
                    background: isWarn ? '#fef3c7' : '#fecaca',
                    color: isWarn ? '#92400e' : '#991b1b',
                    fontFamily: "'JetBrains Mono', monospace",
                  }}
                >
                  {isWarn ? 'WARNING' : 'ERROR'}
                </span>
              )}
            </div>
            <div
              style={{
                fontSize: '11px',
                color: c.cumplido ? 'var(--ink-soft)' : isWarn ? '#78350f' : '#7f1d1d',
                marginTop: '2px',
                paddingLeft: '14px',
              }}
            >
              {c.detalle}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function QualityCenter({
  xml,
  auditingCompliance,
  complianceReport,
  runComplianceAudit,
  showPmcDetails,
  setShowPmcDetails,
  showScieloDetails,
  setShowScieloDetails,
  copied,
  handleCopyXml,
}) {
  if (!xml) return null

  const renderAuditReport = () => {
    if (auditingCompliance) {
      return (
        <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)', padding: '10px 0' }}>
          ⏳ Evaluando reglas de conformidad técnica para PubMed Central y SciELO…
        </div>
      )
    }

    if (!complianceReport) {
      return (
        <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
          Hacé clic en &quot;Re-auditar&quot; o convertí un manuscrito para obtener el informe automático de aptitud.
        </div>
      )
    }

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

        <div className="compliance-cards-grid">
          <div className="compliance-card">
            <div className="compliance-card-header">
              <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>PubMed Central (PMC)</strong>
              <span className={`compliance-status-badge ${complianceReport.pmcApto ? 'apto' : 'warn'}`}>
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
                ? pmcWarnings > 0
                  ? `Apto para PMC (${pmcWarnings} advertencia(s) no bloqueante(s)).`
                  : `Cumple con los ${pmcTotal} requisitos formales del PMC Style Checker.`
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
            {showPmcDetails && <ChecklistItems checks={pmcChecks} />}
          </div>

          <div className="compliance-card">
            <div className="compliance-card-header">
              <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>SciELO (SPS 1.9 / 1.10)</strong>
              <span className={`compliance-status-badge ${scieloApto ? 'apto' : 'warn'}`}>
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
                ? scieloWarnings > 0
                  ? `Apto para SciELO SPS (${scieloWarnings} advertencia(s) no bloqueante(s)).`
                  : `Cumple con los ${scieloTotal} criterios oficiales del SciELO Publishing Schema.`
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
            {showScieloDetails && <ChecklistItems checks={scieloChecks} />}
          </div>
        </div>
      </>
    )
  }

  return (
    <div className="sheet quality-sheet" data-label="CALIDAD EDITORIAL & STYLECHECKERS">
      <div className="quality-header" style={{ padding: '18px 20px 0' }}>
        <div className="quality-info">
          <h3>Verificación Formal de Calidad y Estándares</h3>
          <p>
            Conforme a los criterios de <strong>SciELO (SPS 1.9 / 1.10)</strong> y <strong>PubMed Central (PMC Style Checker)</strong>,
            la calidad y validez del marcado XML JATS no se mide por similitud del peso en bytes, sino por
            la <strong>precisión semántica y la estricta conformidad del esquema DTD / Schematron</strong>.
          </p>
        </div>
      </div>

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

        {renderAuditReport()}
      </div>

      <div className="stylechecker-actions" style={{ padding: '0 20px 18px' }}>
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
  )
}

