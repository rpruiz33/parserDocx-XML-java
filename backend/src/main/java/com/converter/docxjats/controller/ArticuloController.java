package com.converter.docxjats.controller;

import com.converter.docxjats.security.EditorAccessGuard;
import com.converter.docxjats.service.interfaces.IArticuloService;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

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
        return ResponseEntity.ok(articuloService.listarResumenes());
    }

    @GetMapping("/{id}/docx")
    public ResponseEntity<?> descargarDocx(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id) {
        ResponseEntity<?> accessError = accessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        return articuloService.obtenerPorId(id)
                .map(art -> {
                    String filename = art.getNombreArchivo() != null ? art.getNombreArchivo() : ("articulo-" + id + ".docx");
                    MediaType mediaType = MediaType.parseMediaType(
                            "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
                    HttpHeaders headers = new HttpHeaders();
                    headers.setContentType(mediaType);
                    headers.setContentDisposition(ContentDisposition.attachment().filename(filename).build());
                    return new ResponseEntity<>(art.getContenidoDocx(), headers, HttpStatus.OK);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable("id") Long id) {
        ResponseEntity<?> accessError = accessGuard.checkAuthenticated(authHeader);
        if (accessError != null) return accessError;

        boolean eliminado = articuloService.eliminarPorId(id);
        if (eliminado) {
            return ResponseEntity.ok(Map.of("mensaje", "Artículo Word eliminado correctamente."));
        }
        return ResponseEntity.notFound().build();
    }
}

