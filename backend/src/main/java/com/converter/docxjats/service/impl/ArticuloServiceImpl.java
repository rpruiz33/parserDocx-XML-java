package com.converter.docxjats.service.impl;

import com.converter.docxjats.dto.ArticuloResumenDto;
import com.converter.docxjats.entity.Articulo;
import com.converter.docxjats.entity.DocumentoXml;
import com.converter.docxjats.repository.ArticuloRepository;
import com.converter.docxjats.repository.DocumentoXmlRepository;
import com.converter.docxjats.service.interfaces.IArticuloService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * Implementación del servicio de persistencia de artículos Word (.docx) en base de datos.
 */
@Service
@Transactional
public class ArticuloServiceImpl implements IArticuloService {

    private final ArticuloRepository articuloRepository;
    private final DocumentoXmlRepository documentoXmlRepository;

    public ArticuloServiceImpl(ArticuloRepository articuloRepository,
                               DocumentoXmlRepository documentoXmlRepository) {
        this.articuloRepository = articuloRepository;
        this.documentoXmlRepository = documentoXmlRepository;
    }

    @Override
    public Articulo guardar(String nombreArchivo, String codigoArticulo, String tipoContenido, byte[] contenidoDocx, String usuarioSubida) {
        if (contenidoDocx == null || contenidoDocx.length == 0) {
            throw new IllegalArgumentException("El archivo Word (.docx) no puede estar vacío.");
        }
        String archivo = (nombreArchivo != null && !nombreArchivo.isBlank()) ? nombreArchivo.trim() : "articulo.docx";
        Articulo articulo = new Articulo(archivo, codigoArticulo, tipoContenido, contenidoDocx, usuarioSubida);
        return articuloRepository.save(articulo);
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
        articuloRepository.deleteById(id);
        return true;
    }
}

