package com.converter.docxjats.service.impl;

import com.converter.docxjats.dto.DocumentoXmlResumenDto;
import com.converter.docxjats.entity.Articulo;
import com.converter.docxjats.entity.DocumentoXml;
import com.converter.docxjats.repository.DocumentoXmlRepository;
import com.converter.docxjats.service.interfaces.IDocumentoXmlService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * Implementación del servicio de persistencia de documentos XML en MySQL / JPA.
 */
@Service
@Transactional
public class DocumentoXmlServiceImpl implements IDocumentoXmlService {

    private final DocumentoXmlRepository repository;

    public DocumentoXmlServiceImpl(DocumentoXmlRepository repository) {
        this.repository = repository;
    }

    @Override
    public DocumentoXml guardar(String nombreArchivo, String codigoArticulo, String contenidoXml, boolean esValido) {
        return guardar(nombreArchivo, codigoArticulo, contenidoXml, esValido, null);
    }

    @Override
    public DocumentoXml guardar(String nombreArchivo, String codigoArticulo, String contenidoXml, boolean esValido, String usuarioCreador) {
        return guardar(nombreArchivo, codigoArticulo, contenidoXml, esValido, usuarioCreador, null);
    }

    @Override
    public DocumentoXml guardar(String nombreArchivo, String codigoArticulo, String contenidoXml, boolean esValido, String usuarioCreador, Articulo articulo) {
        if (contenidoXml == null || contenidoXml.isBlank()) {
            throw new IllegalArgumentException("El contenido XML no puede estar vacío.");
        }
        String archivo = normalizeXmlFilename(nombreArchivo);
        DocumentoXml entidad = new DocumentoXml(archivo, codigoArticulo, contenidoXml, esValido);
        if (usuarioCreador != null && !usuarioCreador.isBlank()) {
            entidad.setUsuarioCreador(usuarioCreador.trim());
        }
        if (articulo != null) {
            entidad.setArticulo(articulo);
        }
        return repository.save(entidad);
    }

    private String normalizeXmlFilename(String nombreArchivo) {
        if (nombreArchivo == null || nombreArchivo.isBlank()) {
            return "documento.xml";
        }
        String trimmed = nombreArchivo.trim().replaceAll("(?i)\\.(docx?|xml)$", "");
        return (trimmed.isEmpty() ? "documento" : trimmed) + ".xml";
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<DocumentoXml> obtenerPorId(Long id) {
        if (id == null) return Optional.empty();
        return repository.findById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<DocumentoXml> obtenerUltimoPorCodigo(String codigoArticulo) {
        if (codigoArticulo == null || codigoArticulo.isBlank()) return Optional.empty();
        return repository.findTopByCodigoArticuloOrderByIdDesc(codigoArticulo.trim());
    }

    /**
     * Devuelve DTOs de resumen SIN el campo contenidoXml para evitar cargar
     * LOBs masivos al listar todos los documentos. Para obtener el XML completo,
     * usar {@link #obtenerPorId(Long)}.
     */
    @Override
    @Transactional(readOnly = true)
    public List<DocumentoXmlResumenDto> listarResumenes() {
        return repository.findAllByOrderByIdDesc().stream()
                .map(this::toResumenDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<DocumentoXmlResumenDto> listarResumenesPorUsuario(String usuarioCreador) {
        if (usuarioCreador == null || usuarioCreador.isBlank()) {
            return List.of();
        }
        return repository.findByUsuarioCreadorOrderByIdDesc(usuarioCreador.trim()).stream()
                .map(this::toResumenDto)
                .toList();
    }

    private DocumentoXmlResumenDto toResumenDto(DocumentoXml doc) {
        return new DocumentoXmlResumenDto(
                doc.getId(),
                normalizeXmlFilename(doc.getNombreArchivo()),
                doc.getCodigoArticulo(),
                doc.isEsValido(),
                doc.getUsuarioCreador(),
                doc.getArticulo() != null ? doc.getArticulo().getId() : null,
                doc.getArticulo() != null ? doc.getArticulo().getNombreArchivo() : null,
                doc.getFechaCreacion()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<DocumentoXml> listarTodos() {
        return repository.findAllByOrderByIdDesc();
    }

    @Override
    public boolean eliminarPorId(Long id) {
        if (id != null && repository.existsById(id)) {
            repository.deleteById(id);
            return true;
        }
        return false;
    }
}

