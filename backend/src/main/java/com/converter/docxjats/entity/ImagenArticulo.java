package com.converter.docxjats.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Entidad JPA correspondiente a la tabla {@code imagenes_articulo}.
 * Almacena cada imagen extraída de un manuscrito .docx en formato Base64 (LONGTEXT)
 * vinculada al artículo de origen.
 */
@Entity
@Table(name = "imagenes_articulo", indexes = {
        @Index(name = "idx_imagen_articulo_id", columnList = "articulo_id")
})
public class ImagenArticulo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "articulo_id", nullable = false, foreignKey = @ForeignKey(name = "fk_imagen_articulo"))
    private Articulo articulo;

    @Column(name = "nombre_archivo", nullable = false, length = 150)
    private String nombreArchivo;

    @Column(name = "mime_type", length = 80)
    private String mimeType;

    @Column(name = "tamano_bytes", nullable = false)
    private long tamanoBytes;

    @Lob
    @Basic(fetch = FetchType.LAZY)
    @Column(name = "contenido_base64", nullable = false, columnDefinition = "LONGTEXT")
    private String contenidoBase64;

    @Column(name = "fecha_creacion", nullable = false)
    private LocalDateTime fechaCreacion;

    public ImagenArticulo() {
        this.fechaCreacion = LocalDateTime.now();
    }

    public ImagenArticulo(Articulo articulo, String nombreArchivo, String mimeType, long tamanoBytes, String contenidoBase64) {
        this.articulo = articulo;
        this.nombreArchivo = nombreArchivo;
        this.mimeType = mimeType;
        this.tamanoBytes = tamanoBytes;
        this.contenidoBase64 = contenidoBase64;
        this.fechaCreacion = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Articulo getArticulo() {
        return articulo;
    }

    public void setArticulo(Articulo articulo) {
        this.articulo = articulo;
    }

    public String getNombreArchivo() {
        return nombreArchivo;
    }

    public void setNombreArchivo(String nombreArchivo) {
        this.nombreArchivo = nombreArchivo;
    }

    public String getMimeType() {
        return mimeType;
    }

    public void setMimeType(String mimeType) {
        this.mimeType = mimeType;
    }

    public long getTamanoBytes() {
        return tamanoBytes;
    }

    public void setTamanoBytes(long tamanoBytes) {
        this.tamanoBytes = tamanoBytes;
    }

    public String getContenidoBase64() {
        return contenidoBase64;
    }

    public void setContenidoBase64(String contenidoBase64) {
        this.contenidoBase64 = contenidoBase64;
    }

    public LocalDateTime getFechaCreacion() {
        return fechaCreacion;
    }

    public void setFechaCreacion(LocalDateTime fechaCreacion) {
        this.fechaCreacion = fechaCreacion;
    }
}

