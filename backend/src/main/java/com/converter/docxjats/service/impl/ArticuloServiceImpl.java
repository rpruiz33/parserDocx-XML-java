package com.converter.docxjats.service.impl;

import com.converter.docxjats.dto.ArticuloResumenDto;
import com.converter.docxjats.entity.Articulo;
import com.converter.docxjats.entity.DocumentoXml;
import com.converter.docxjats.entity.ImagenArticulo;
import com.converter.docxjats.repository.ArticuloRepository;
import com.converter.docxjats.repository.DocumentoXmlRepository;
import com.converter.docxjats.repository.ImagenArticuloRepository;
import com.converter.docxjats.service.interfaces.IArticuloService;
import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Implementación del servicio de persistencia de artículos Word (.docx) en base de datos.
 */
@Service
@Transactional
public class ArticuloServiceImpl implements IArticuloService {

    private final ArticuloRepository articuloRepository;
    private final DocumentoXmlRepository documentoXmlRepository;
    private final ImagenArticuloRepository imagenArticuloRepository;

    public ArticuloServiceImpl(ArticuloRepository articuloRepository,
                               DocumentoXmlRepository documentoXmlRepository,
                               ImagenArticuloRepository imagenArticuloRepository) {
        this.articuloRepository = articuloRepository;
        this.documentoXmlRepository = documentoXmlRepository;
        this.imagenArticuloRepository = imagenArticuloRepository;
    }

    @Override
    public Articulo guardar(String nombreArchivo, String codigoArticulo, String tipoContenido, byte[] contenidoDocx, String usuarioSubida) {
        if (contenidoDocx == null || contenidoDocx.length == 0) {
            throw new IllegalArgumentException("El archivo Word (.docx) no puede estar vacío.");
        }
        String archivo = (nombreArchivo != null && !nombreArchivo.isBlank()) ? nombreArchivo.trim() : "articulo.docx";
        String base64Docx = Base64.getEncoder().encodeToString(contenidoDocx);
        String plainText = extractPlainText(contenidoDocx);
        Articulo articulo = new Articulo(archivo, codigoArticulo, tipoContenido, base64Docx, plainText, contenidoDocx.length, usuarioSubida);
        return articuloRepository.save(articulo);
    }

    @Override
    public void guardarImagenes(Articulo articulo, Map<String, byte[]> images) {
        if (articulo == null || images == null || images.isEmpty()) return;
        for (Map.Entry<String, byte[]> entry : images.entrySet()) {
            byte[] bytes = entry.getValue();
            if (bytes == null || bytes.length == 0) continue;
            String nombre = entry.getKey();
            String base64 = Base64.getEncoder().encodeToString(bytes);
            imagenArticuloRepository.save(new ImagenArticulo(
                    articulo,
                    nombre,
                    detectMimeType(nombre),
                    bytes.length,
                    base64
            ));
        }
    }

    private String detectMimeType(String filename) {
        if (filename == null) return "application/octet-stream";
        String lower = filename.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".tif") || lower.endsWith(".tiff")) return "image/tiff";
        return "application/octet-stream";
    }

    private String extractPlainText(byte[] docxBytes) {
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(docxBytes));
             XWPFWordExtractor extractor = new XWPFWordExtractor(doc)) {
            return extractor.getText();
        } catch (Exception e) {
            return "";
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Articulo> obtenerPorId(Long id) {
        if (id == null) return Optional.empty();
        return articuloRepository.findById(id);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ArticuloResumenDto> listarResumenes() {
        return articuloRepository.findAllByOrderByIdDesc().stream()
                .map(this::toResumenDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ArticuloResumenDto> listarResumenesPorUsuario(String usuarioSubida) {
        if (usuarioSubida == null || usuarioSubida.isBlank()) {
            return List.of();
        }
        return articuloRepository.findByUsuarioSubidaOrderByIdDesc(usuarioSubida.trim()).stream()
                .map(this::toResumenDto)
                .toList();
    }

    private ArticuloResumenDto toResumenDto(Articulo a) {
        return new ArticuloResumenDto(
                a.getId(),
                a.getNombreArchivo(),
                a.getCodigoArticulo(),
                a.getTamanoBytes(),
                a.getUsuarioSubida(),
                a.getFechaSubida()
        );
    }

    @Override
    public boolean eliminarPorId(Long id) {
        if (id == null || !articuloRepository.existsById(id)) {
            return false;
        }
        // Desvincular cualquier XML asociado antes de eliminar para mantener integridad referencial
        List<DocumentoXml> vinculados = documentoXmlRepository.findByArticuloId(id);
        for (DocumentoXml doc : vinculados) {
            doc.setArticulo(null);
        }
        if (!vinculados.isEmpty()) {
            documentoXmlRepository.saveAll(vinculados);
        }
        imagenArticuloRepository.deleteByArticuloId(id);
        articuloRepository.deleteById(id);
        return true;
    }
}

