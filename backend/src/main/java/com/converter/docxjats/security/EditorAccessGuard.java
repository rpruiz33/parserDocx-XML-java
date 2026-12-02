package com.converter.docxjats.security;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * Valida que el usuario autenticado posea estrictamente el rol {@code ROLE_EDITOR}
 * antes de permitir operaciones de conversión, generación o edición de XML JATS.
 */
@Component
public class EditorAccessGuard {

    private final AuthTokenManager tokenManager;

    public EditorAccessGuard(AuthTokenManager tokenManager) {
        this.tokenManager = tokenManager;
    }

    /**
     * Verifica el encabezado Authorization.
     *
     * @return {@code null} si el usuario es editor válido; de lo contrario, una respuesta HTTP 401 o 403.
     */
    public ResponseEntity<?> checkEditor(String authorizationHeader) {
        AuthTokenManager.UserSession session = tokenManager.getSession(authorizationHeader);
        if (session == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Debés iniciar sesión como editor para realizar esta acción."));
        }
        if (!"ROLE_EDITOR".equalsIgnoreCase(session.rol())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Solo los usuarios con rol Editor pueden editar, generar o convertir XML."));
        }
        return null;
    }

    /**
     * Verifica que el usuario esté autenticado como Editor o Administrador.
     *
     * @return {@code null} si es válido; de lo contrario, una respuesta HTTP 401 o 403.
     */
    public ResponseEntity<?> checkAuthenticated(String authorizationHeader) {
        AuthTokenManager.UserSession session = tokenManager.getSession(authorizationHeader);
        if (session == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Debés iniciar sesión para ver los documentos guardados."));
        }
        if (!"ROLE_EDITOR".equalsIgnoreCase(session.rol()) && !"ROLE_ADMIN".equalsIgnoreCase(session.rol())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "No tenés permisos para acceder a los documentos guardados."));
        }
        return null;
    }

    /**
     * Verifica que el usuario esté autenticado como Administrador ({@code ROLE_ADMIN}).
     *
     * @return {@code null} si es admin válido; de lo contrario, una respuesta HTTP 401 o 403.
     */
    public ResponseEntity<?> checkAdmin(String authorizationHeader) {
        AuthTokenManager.UserSession session = tokenManager.getSession(authorizationHeader);
        if (session == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Debés iniciar sesión como administrador para realizar esta acción."));
        }
        if (!"ROLE_ADMIN".equalsIgnoreCase(session.rol())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Solo los usuarios con rol Administrador pueden gestionar usuarios o ver la auditoría."));
        }
        return null;
    }

    public AuthTokenManager.UserSession getSession(String authorizationHeader) {
        return tokenManager.getSession(authorizationHeader);
    }

    public boolean isAdmin(AuthTokenManager.UserSession session) {
        return session != null && "ROLE_ADMIN".equalsIgnoreCase(session.rol());
    }
}

