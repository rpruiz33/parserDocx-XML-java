package com.converter.docxjats.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.LocalDateTime;

/**
 * DTO de resumen para listar artículos Word (.docx) almacenados sin cargar el binario LONGBLOB.
 */
public record ArticuloResumenDto(
        Long id,
        String nombreArchivo,
        String codigoArticulo,
        long tamanoBytes,
        String usuarioSubida,
        @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss")
        LocalDateTime fechaSubida
) {}

