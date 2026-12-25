package com.converter.docxjats.service.interfaces;

import com.converter.docxjats.dto.ArticuloResumenDto;
import com.converter.docxjats.entity.Articulo;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Servicio para almacenar y consultar los artículos Word (.docx) subidos al sistema.
 */
public interface IArticuloService {

    Articulo guardar(String nombreArchivo, String codigoArticulo, String tipoContenido, byte[] contenidoDocx, String usuarioSubida);

    void guardarImagenes(Articulo articulo, Map<String, byte[]> images);

    Optional<Articulo> obtenerPorId(Long id);

    List<ArticuloResumenDto> listarResumenes();

    List<ArticuloResumenDto> listarResumenesPorUsuario(String usuarioSubida);

    boolean eliminarPorId(Long id);
}

