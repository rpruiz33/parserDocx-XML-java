package com.converter.docxjats.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Entidad JPA correspondiente a la tabla {@code articulos}.
 * Almacena los archivos Microsoft Word (.docx) originales subidos para conversión.
 */
@Entity
@Table(name = "articulos", indexes = {
        @Index(name = "idx_articulo_codigo", columnList = "codigo_articulo"),
        @Index(name = "idx_articulo_nombre", columnList = "nombre_archivo")
})
public class Articulo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "nombre_archivo", nullable = false, length = 255)
    private String nombreArchivo;

    @Column(name = "codigo_articulo", length = 50)
    private String codigoArticulo;

    @Column(name = "titulo", columnDefinition = "TEXT")
    private String titulo;

    @Column(name = "tipo_contenido", length = 120)
    private String tipoContenido;

    @Column(name = "tamano_bytes", nullable = false)
    private long tamanoBytes;

    @Lob
    @Basic(fetch = FetchType.LAZY)
    @Column(name = "contenido_docx", nullable = false, columnDefinition = "LONGTEXT")
    private String contenidoDocx;

    @Lob
    @Basic(fetch = FetchType.LAZY)
    @Column(name = "contenido_texto", columnDefinition = "LONGTEXT")
    private String contenidoTexto;

    @Column(name = "usuario_subida", length = 100)
    private String usuarioSubida;

    @Column(name = "fecha_subida", nullable = false)
    private LocalDateTime fechaSubida;

    public Articulo() {
        this.fechaSubida = LocalDateTime.now();
    }

    public Articulo(String nombreArchivo, String codigoArticulo, String tipoContenido,
                    String contenidoDocxBase64, String contenidoTexto, long tamanoBytes, String usuarioSubida) {
        this.nombreArchivo = nombreArchivo;
        this.codigoArticulo = codigoArticulo != null ? codigoArticulo : "";
        this.titulo = nombreArchivo;
        this.tipoContenido = tipoContenido;
        this.contenidoDocx = contenidoDocxBase64;
        this.contenidoTexto = contenidoTexto;
        this.tamanoBytes = tamanoBytes;
        this.usuarioSubida = usuarioSubida;
        this.fechaSubida = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getNombreArchivo() {
        return nombreArchivo;
    }

    public void setNombreArchivo(String nombreArchivo) {
        this.nombreArchivo = nombreArchivo;
    }

    public String getCodigoArticulo() {
        return codigoArticulo;
    }

    public void setCodigoArticulo(String codigoArticulo) {
        this.codigoArticulo = codigoArticulo;
    }

    public String getTipoContenido() {
        return tipoContenido;
    }

    public void setTipoContenido(String tipoContenido) {
        this.tipoContenido = tipoContenido;
    }

    public long getTamanoBytes() {
        return tamanoBytes;
    }

    public void setTamanoBytes(long tamanoBytes) {
        this.tamanoBytes = tamanoBytes;
    }

    public String getContenidoDocx() {
        return contenidoDocx;
    }

    public void setContenidoDocx(String contenidoDocx) {
        this.contenidoDocx = contenidoDocx;
    }

    public String getContenidoTexto() {
        return contenidoTexto;
    }

    public void setContenidoTexto(String contenidoTexto) {
        this.contenidoTexto = contenidoTexto;
    }

    public String getUsuarioSubida() {
        return usuarioSubida;
    }

    public void setUsuarioSubida(String usuarioSubida) {
        this.usuarioSubida = usuarioSubida;
    }

    public LocalDateTime getFechaSubida() {
        return fechaSubida;
    }

    public void setFechaSubida(LocalDateTime fechaSubida) {
        this.fechaSubida = fechaSubida;
    }

    public String getTitulo() {
        return titulo;
    }

    public void setTitulo(String titulo) {
        this.titulo = titulo;
    }
}

