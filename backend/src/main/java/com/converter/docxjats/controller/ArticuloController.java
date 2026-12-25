package com.converter.docxjats.controller;

import com.converter.docxjats.entity.Articulo;
import com.converter.docxjats.security.AuthTokenManager;
import com.converter.docxjats.security.EditorAccessGuard;
import com.converter.docxjats.service.interfaces.IArticuloService;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

/**
 * Controlador REST para consultar y descargar los artículos Word (.docx) almacenados en la tabla {@code articulos}.
 */
@RestController
@RequestMapping("/api/articulos")
@CrossOrigin(origins = "*")
public class ArticuloController {

    private final IArticuloService articuloService;
    private final EditorAccessGuard accessGuard;

    public ArticuloController(IArticuloService articuloService, EditorAccessGuard accessGuard) {
        this.articuloService = articuloService;
        this.accessGuard = accessGuard;
    }

    @GetMapping
    public ResponseEntity<?> listar(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        ResponseEntity<?> accessError = accessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        AuthTokenManager.UserSession session = accessGuard.getSession(authHeader);
        if (accessGuard.isAdmin(session)) {
            return ResponseEntity.ok(articuloService.listarResumenes());
        }
        return ResponseEntity.ok(articuloService.listarResumenesPorUsuario(session.username()));
    }

    @GetMapping("/{id}/docx")
    public ResponseEntity<?> descargarDocx(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id) {
        ResponseEntity<?> accessError = accessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        Optional<Articulo> opt = articuloService.obtenerPorId(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        Articulo art = opt.get();
        AuthTokenManager.UserSession session = accessGuard.getSession(authHeader);
        if (!tieneAcceso(session, art)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "No tenés permisos para acceder a un artículo que pertenece a otro usuario."));
        }

        String filename = art.getNombreArchivo() != null ? art.getNombreArchivo() : ("articulo-" + id + ".docx");
        MediaType mediaType = MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(mediaType);
        headers.setContentDisposition(ContentDisposition.attachment().filename(filename).build());
        byte[] docxBytes = java.util.Base64.getDecoder().decode(art.getContenidoDocx());
        return new ResponseEntity<>(docxBytes, headers, HttpStatus.OK);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id) {
        ResponseEntity<?> accessError = accessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        Optional<Articulo> opt = articuloService.obtenerPorId(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        AuthTokenManager.UserSession session = accessGuard.getSession(authHeader);
        if (!tieneAcceso(session, opt.get())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "No tenés permisos para eliminar un artículo que pertenece a otro usuario."));
        }

        articuloService.eliminarPorId(id);
        return ResponseEntity.ok(Map.of("mensaje", "Artículo Word eliminado correctamente."));
    }

    private boolean tieneAcceso(AuthTokenManager.UserSession session, Articulo articulo) {
        if (accessGuard.isAdmin(session)) return true;
        return session != null && session.username() != null
                && session.username().equals(articulo.getUsuarioSubida());
    }
}

