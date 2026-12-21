import logoUnla from '../assets/unla-logo.png'
import '../estilos/Masthead.css'

export default function Masthead({ currentUser, onOpenLogin }) {
  return (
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
            onClick={onOpenLogin}
          >
            Iniciar Sesión
          </button>
        )}
        <img src={logoUnla} alt="Universidad Nacional de Lanús" className="unla-logo" />
      </div>
    </header>
  )
}

