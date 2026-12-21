import '../estilos/AuthModal.css'

function EyeIcon({ visible }) {
  return visible ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
      <line x1="1" y1="1" x2="23" y2="23"></line>
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
      <circle cx="12" cy="12" r="3"></circle>
    </svg>
  )
}

export default function AuthModal({
  show,
  onClose,
  authTab,
  setAuthTab,
  authError,
  setAuthError,
  authLoading,
  loginForm,
  setLoginForm,
  showLoginPassword,
  setShowLoginPassword,
  handleLoginSubmit,
  registerForm,
  setRegisterForm,
  showRegisterPassword,
  setShowRegisterPassword,
  showConfirmPassword,
  setShowConfirmPassword,
  handleRegisterSubmit,
}) {
  if (!show) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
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
                  <EyeIcon visible={showLoginPassword} />
                </button>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="modal-btn-cancel"
                onClick={onClose}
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
                  <EyeIcon visible={showRegisterPassword} />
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
                  <EyeIcon visible={showConfirmPassword} />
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
                onClick={onClose}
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
  )
}

