package com.converter.docxjats.controller;

import com.converter.docxjats.dto.DocumentoXmlResumenDto;
import com.converter.docxjats.entity.Usuario;
import com.converter.docxjats.repository.UsuarioRepository;
import com.converter.docxjats.security.AuthTokenManager;
import com.converter.docxjats.security.EditorAccessGuard;
import com.converter.docxjats.service.interfaces.IDocumentoXmlService;
import com.fasterxml.jackson.annotation.JsonFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Controlador REST exclusivo para el rol Administrador ({@code ROLE_ADMIN}).
 * Permite gestionar usuarios (activar/desactivar, cambiar rol) y consultar métricas de auditoría.
 */
@RestController
@RequestMapping("/api/admin")
@CrossOrigin(origins = "*")
public class AdminController {

    private final UsuarioRepository usuarioRepository;
    private final IDocumentoXmlService documentoService;
    private final EditorAccessGuard accessGuard;

    public AdminController(UsuarioRepository usuarioRepository,
                           IDocumentoXmlService documentoService,
                           EditorAccessGuard accessGuard) {
        this.usuarioRepository = usuarioRepository;
        this.documentoService = documentoService;
        this.accessGuard = accessGuard;
    }

    @GetMapping("/usuarios")
    public ResponseEntity<?> listarUsuarios(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        ResponseEntity<?> accessError = accessGuard.checkAdmin(authHeader);
        if (accessError != null) return accessError;

        List<UsuarioResumenDto> usuarios = usuarioRepository.findAll().stream()
                .map(u -> new UsuarioResumenDto(
                        u.getId(),
                        u.getUsername(),
                        u.getNombreCompleto(),
                        u.getEmail(),
                        u.getRol(),
                        u.isActivo(),
                        u.getFechaCreacion()
                ))
                .toList();
        return ResponseEntity.ok(usuarios);
    }

    @PatchMapping("/usuarios/{id}/activo")
    public ResponseEntity<?> actualizarActivo(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id,
            @RequestBody Map<String, Object> body) {
        ResponseEntity<?> accessError = accessGuard.checkAdmin(authHeader);
        if (accessError != null) return accessError;

        AuthTokenManager.UserSession session = accessGuard.getSession(authHeader);
        if (session != null && session.userId().equals(id)) {
            return ResponseEntity.badRequest().body(Map.of("error", "No podés desactivar tu propia cuenta de administrador."));
        }

        Object activoObj = body != null ? body.get("activo") : null;
        if (!(activoObj instanceof Boolean activo)) {
            return ResponseEntity.badRequest().body(Map.of("error", "El campo 'activo' debe ser booleano."));
        }

        return usuarioRepository.findById(id)
                .map(u -> {
                    u.setActivo(activo);
                    Usuario guardado = usuarioRepository.save(u);
                    return ResponseEntity.<Object>ok(toResumen(guardado));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/usuarios/{id}/rol")
    public ResponseEntity<?> actualizarRol(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id,
            @RequestBody Map<String, String> body) {
        ResponseEntity<?> accessError = accessGuard.checkAdmin(authHeader);
        if (accessError != null) return accessError;

        AuthTokenManager.UserSession session = accessGuard.getSession(authHeader);
        if (session != null && session.userId().equals(id)) {
            return ResponseEntity.badRequest().body(Map.of("error", "No podés cambiar tu propio rol de administrador."));
        }

        String nuevoRol = body != null ? body.get("rol") : null;
        if (!"ROLE_EDITOR".equals(nuevoRol) && !"ROLE_ADMIN".equals(nuevoRol)) {
            return ResponseEntity.badRequest().body(Map.of("error", "Rol inválido. Valores permitidos: ROLE_EDITOR, ROLE_ADMIN."));
        }

        return usuarioRepository.findById(id)
                .map(u -> {
                    u.setRol(nuevoRol);
                    Usuario guardado = usuarioRepository.save(u);
                    return ResponseEntity.<Object>ok(toResumen(guardado));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/resumen")
    public ResponseEntity<?> obtenerResumen(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        ResponseEntity<?> accessError = accessGuard.checkAdmin(authHeader);
        if (accessError != null) return accessError;

        List<DocumentoXmlResumenDto> docs = documentoService.listarResumenes();
        List<Usuario> usuarios = usuarioRepository.findAll();

        long totalDocs = docs.size();
        long docsValidos = docs.stream().filter(DocumentoXmlResumenDto::esValido).count();
        long docsConErrores = totalDocs - docsValidos;
        long totalUsuarios = usuarios.size();
        long editoresActivos = usuarios.stream().filter(u -> u.isActivo() && "ROLE_EDITOR".equalsIgnoreCase(u.getRol())).count();
        long adminsActivos = usuarios.stream().filter(u -> u.isActivo() && "ROLE_ADMIN".equalsIgnoreCase(u.getRol())).count();

        return ResponseEntity.ok(Map.of(
                "totalDocumentos", totalDocs,
                "documentosValidos", docsValidos,
                "documentosConErrores", docsConErrores,
                "totalUsuarios", totalUsuarios,
                "editoresActivos", editoresActivos,
                "adminsActivos", adminsActivos
        ));
    }

    private UsuarioResumenDto toResumen(Usuario u) {
        return new UsuarioResumenDto(
                u.getId(),
                u.getUsername(),
                u.getNombreCompleto(),
                u.getEmail(),
                u.getRol(),
                u.isActivo(),
                u.getFechaCreacion()
        );
    }

    public record UsuarioResumenDto(
            Long id,
            String username,
            String nombreCompleto,
            String email,
            String rol,
            boolean activo,
            @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss")
            LocalDateTime fechaCreacion
    ) {}
}

