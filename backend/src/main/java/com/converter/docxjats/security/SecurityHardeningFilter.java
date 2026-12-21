package com.converter.docxjats.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Deque;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Filtro de endurecimiento HTTP (OWASP):
 * 1. Inyecta cabeceras de seguridad (CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy).
 * 2. Deshabilita caché en rutas de autenticación y administración.
 * 3. Aplica rate limiting anti fuerza bruta en /api/auth/* y tope general en /api/*.
 * 4. Detecta rutas trampa (honeypot) y registra alertas de seguridad sin exponer PII.
 */
@Component
public class SecurityHardeningFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(SecurityHardeningFilter.class);
    private static final int MAX_AUTH_ATTEMPTS_PER_MINUTE = 15;
    private static final int MAX_API_REQUESTS_PER_MINUTE = 60;
    private static final long WINDOW_MS = 60_000L;
    private static final Set<String> HONEYPOT_PATHS = Set.of("/.env", "/wp-admin", "/wp-login.php", "/phpmyadmin", "/api/internal/secret-key");

    private final ConcurrentHashMap<String, Deque<Long>> authAttemptsByIp = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Deque<Long>> apiRequestsByIp = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        // 1. Cabeceras de seguridad HTTP estándar OWASP
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        response.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
        response.setHeader("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; object-src 'none'");

        String path = request.getRequestURI();
        String clientIp = request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";

        // 2. Detección de rutas trampa (honeypot) y alertas tempranas
        if (path != null && HONEYPOT_PATHS.contains(path.toLowerCase())) {
            log.warn("[SECURITY-ALERT] Acceso a ruta trampa detectado: path={} ip={}", path, clientIp);
            response.setStatus(HttpStatus.NOT_FOUND.value());
            return;
        }

        if (path != null && (path.startsWith("/api/auth") || path.startsWith("/api/admin"))) {
            response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
            response.setHeader("Pragma", "no-cache");
        }

        // 3. Rate limiting estricto en login y registro
        if ("POST".equalsIgnoreCase(request.getMethod())
                && path != null
                && (path.equals("/api/auth/login") || path.equals("/api/auth/register"))) {
            if (isRateLimited(authAttemptsByIp, clientIp, MAX_AUTH_ATTEMPTS_PER_MINUTE)) {
                log.warn("[SECURITY-ALERT] Rate limit de autenticación excedido: path={} ip={}", path, clientIp);
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setContentType("application/json;charset=UTF-8");
                response.getWriter().write("{\"error\":\"Demasiados intentos de autenticación. Esperá un minuto antes de reintentar.\"}");
                return;
            }
        } else if (path != null && path.startsWith("/api/")) {
            // 4. Tope general de consumo sobre la API
            if (isRateLimited(apiRequestsByIp, clientIp, MAX_API_REQUESTS_PER_MINUTE)) {
                log.warn("[SECURITY-ALERT] Tope general de API excedido: path={} ip={}", path, clientIp);
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setContentType("application/json;charset=UTF-8");
                response.getWriter().write("{\"error\":\"Límite de solicitudes por minuto excedido. Intentá nuevamente en unos segundos.\"}");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean isRateLimited(ConcurrentHashMap<String, Deque<Long>> store, String clientIp, int limit) {
        long now = System.currentTimeMillis();
        Deque<Long> timestamps = store.computeIfAbsent(clientIp, k -> new ConcurrentLinkedDeque<>());
        while (!timestamps.isEmpty() && now - timestamps.peekFirst() > WINDOW_MS) {
            timestamps.pollFirst();
        }
        if (timestamps.size() >= limit) {
            return true;
        }
        timestamps.addLast(now);
        return false;
    }
}

