package com.converter.docxjats.dto;

/**
 * DTO que representa el resultado de la previsualización de una conversión.
 */
public record ConversionPreviewDto(String xml, int imageCount, Long articuloId) {
    public ConversionPreviewDto(String xml, int imageCount) {
        this(xml, imageCount, null);
    }
}

