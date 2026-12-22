package com.converter.docxjats.controller;

import com.converter.docxjats.dto.DocumentoXmlResumenDto;
import com.converter.docxjats.entity.Articulo;
import com.converter.docxjats.entity.DocumentoXml;
import com.converter.docxjats.security.AuthTokenManager;
import com.converter.docxjats.security.EditorAccessGuard;
import com.converter.docxjats.service.interfaces.IArticuloService;
import com.converter.docxjats.service.interfaces.IDocumentoXmlService;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Optional;

/**
 * Controlador REST para interactuar con la base de datos de documentos XML JATS.
 *
 * <p>El endpoint {@code GET /api/documentos} devuelve solo metadatos (sin el XML completo)
 * para evitar respuestas JSON masivas. Para cargar el contenido completo de un documento,
 * usar {@code GET /api/documentos/{id}}.</p>
 */
@RestController
@RequestMapping("/api/documentos")
@CrossOrigin(origins = "*")
public class DocumentoXmlController {

    private final IDocumentoXmlService documentoService;
    private final EditorAccessGuard editorAccessGuard;
    private final IArticuloService articuloService;

    public DocumentoXmlController(IDocumentoXmlService documentoService,
                                  EditorAccessGuard editorAccessGuard,
                                  IArticuloService articuloService) {
        this.documentoService = documentoService;
        this.editorAccessGuard = editorAccessGuard;
        this.articuloService = articuloService;
    }

    /**
     * Guarda un XML en la base de datos.
     * Payload JSON: { "nombreArchivo": "articulo-6032.docx", "codigoArticulo": "6032", "xml": "...", "esValido": true }
     */
    @PostMapping
    public ResponseEntity<?> guardar(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> body) {
        ResponseEntity<?> accessError = editorAccessGuard.checkEditor(authHeader);
        if (accessError != null) return accessError;
        try {
            String xml = (String) body.get("xml");
            String nombreArchivo = (String) body.getOrDefault("nombreArchivo", "documento.xml");
            String codigoArticulo = (String) body.get("codigoArticulo");
            boolean esValido = Boolean.TRUE.equals(body.getOrDefault("esValido", true));

            var session = editorAccessGuard.getSession(authHeader);
            String creador = session != null ? session.username() : null;
            Articulo articulo = null;
            Object artIdObj = body.get("articuloId");
            if (artIdObj instanceof Number num) {
                Optional<Articulo> artOpt = articuloService.obtenerPorId(num.longValue());
                if (artOpt.isPresent()) {
                    Articulo candidate = artOpt.get();
                    if (creador != null && creador.equals(candidate.getUsuarioSubida())) {
                        articulo = candidate;
                    }
                }
            }
            DocumentoXml guardado = documentoService.guardar(nombreArchivo, codigoArticulo, xml, esValido, creador, articulo);
            // Devolver resumen (sin contenidoXml) para no hinchar la respuesta
            return ResponseEntity.status(HttpStatus.CREATED).body(new DocumentoXmlResumenDto(
                    guardado.getId(),
                    guardado.getNombreArchivo(),
                    guardado.getCodigoArticulo(),
                    guardado.isEsValido(),
                    guardado.getUsuarioCreador(),
                    guardado.getArticulo() != null ? guardado.getArticulo().getId() : null,
                    guardado.getArticulo() != null ? guardado.getArticulo().getNombreArchivo() : null,
                    guardado.getFechaCreacion()
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Error al guardar en base de datos: " + e.getMessage()));
        }
    }

    /**
     * Lista todos los documentos como DTOs de resumen (SIN el campo contenidoXml).
     * Para obtener el XML completo de un documento, usar GET /api/documentos/{id}.
     */
    @GetMapping
    public ResponseEntity<?> listar(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        ResponseEntity<?> accessError = editorAccessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        AuthTokenManager.UserSession session = editorAccessGuard.getSession(authHeader);
        if (editorAccessGuard.isAdmin(session)) {
            return ResponseEntity.ok(documentoService.listarResumenes());
        }
        return ResponseEntity.ok(documentoService.listarResumenesPorUsuario(session.username()));
    }

    /**
     * Obtiene un documento completo (con contenidoXml) por su ID.
     * Este es el endpoint a usar cuando el usuario hace clic en "Cargar".
     */
    @GetMapping("/{id}")
    public ResponseEntity<?> obtenerPorId(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id) {
        ResponseEntity<?> accessError = editorAccessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        Optional<DocumentoXml> opt = documentoService.obtenerPorId(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        DocumentoXml doc = opt.get();
        AuthTokenManager.UserSession session = editorAccessGuard.getSession(authHeader);
        if (!tieneAcceso(session, doc)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "No tenés permisos para acceder a un documento que pertenece a otro usuario."));
        }
        return ResponseEntity.ok(doc);
    }

    /**
     * Descarga el XML de un documento guardado como archivo adjunto.
     */
    @GetMapping("/{id}/xml")
    public ResponseEntity<?> descargarXml(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id) {
        ResponseEntity<?> accessError = editorAccessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        Optional<DocumentoXml> opt = documentoService.obtenerPorId(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        DocumentoXml doc = opt.get();
        AuthTokenManager.UserSession session = editorAccessGuard.getSession(authHeader);
        if (!tieneAcceso(session, doc)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "No tenés permisos para descargar un documento que pertenece a otro usuario."));
        }

        byte[] bytes = doc.getContenidoXml().getBytes(StandardCharsets.UTF_8);
        String filename = doc.getNombreArchivo();
        if (filename == null || filename.isBlank()) {
            filename = "documento.xml";
        } else if (!filename.toLowerCase().endsWith(".xml")) {
            filename = filename.replaceAll("(?i)\\.(docx?)$", "") + ".xml";
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(new MediaType("application", "xml", StandardCharsets.UTF_8));
        headers.setContentDisposition(ContentDisposition.attachment().filename(filename).build());

        return new ResponseEntity<>(bytes, headers, HttpStatus.OK);
    }

    /**
     * Elimina un documento por su ID.
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id) {
        ResponseEntity<?> accessError = editorAccessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        Optional<DocumentoXml> opt = documentoService.obtenerPorId(id);
        if (opt.isEmpty()) return ResponseEntity.notFound().build();

        AuthTokenManager.UserSession session = editorAccessGuard.getSession(authHeader);
        if (!tieneAcceso(session, opt.get())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "No tenés permisos para eliminar un documento que pertenece a otro usuario."));
        }

        documentoService.eliminarPorId(id);
        return ResponseEntity.ok(Map.of("mensaje", "Documento eliminado correctamente."));
    }

    private boolean tieneAcceso(AuthTokenManager.UserSession session, DocumentoXml doc) {
        if (editorAccessGuard.isAdmin(session)) return true;
        return session != null && session.username() != null
                && session.username().equals(doc.getUsuarioCreador());
    }
}

