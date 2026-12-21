import '../estilos/AuthBar.css'

export default function AuthBar({ currentUser, onLogout }) {
  if (!currentUser) return null

  return (
    <div className="top-bar-auth">
      <div className="auth-user-pill">
        {currentUser.avatarUrl ? (
          <img
            src={currentUser.avatarUrl}
            alt={currentUser.nombreCompleto || currentUser.username}
            className="auth-avatar-img"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="auth-avatar">
            {(currentUser.nombreCompleto || currentUser.username || 'U')[0].toUpperCase()}
          </span>
        )}
        <span className="auth-user-name">{currentUser.nombreCompleto || currentUser.username}</span>
        <span className="auth-user-role">{currentUser.rol === 'ROLE_ADMIN' ? 'ADMIN' : 'EDITOR'}</span>
        <button type="button" className="auth-btn-logout" onClick={onLogout} title="Cerrar sesión">
          Salir
        </button>
      </div>
    </div>
  )
}

