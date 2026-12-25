-- =====================================================================
-- Esquema Completo para Almacenar Usuarios, Artículos DOCX y XML JATS
-- Compatible con Ingeniería Reversa (DER) en MySQL Workbench
-- =====================================================================

CREATE DATABASE IF NOT EXISTS docx_jats_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE docx_jats_db;

-- ---------------------------------------------------------------------
-- 1. Tabla: usuarios
-- Gestiona editores y administradores del sistema editorial
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS usuarios (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL,
    password_hash VARCHAR(120) NOT NULL,
    nombre_completo VARCHAR(100) NOT NULL,
    email VARCHAR(100) NULL,
    rol VARCHAR(30) NOT NULL COMMENT 'ROLE_EDITOR, ROLE_ADMIN (único administrador)',
    doi VARCHAR(150) NULL,
    otra_revista BOOLEAN NOT NULL DEFAULT FALSE,
    orcid VARCHAR(100) NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE INDEX idx_usuario_username (username),
    CONSTRAINT chk_usuario_rol CHECK (rol IN ('ROLE_EDITOR', 'ROLE_ADMIN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. Tabla: articulos
-- Almacena los manuscritos originales en formato Microsoft Word (.docx)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS articulos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre_archivo VARCHAR(255) NOT NULL,
    codigo_articulo VARCHAR(50) NULL,
    titulo TEXT NULL,
    tipo_contenido VARCHAR(120) NULL,
    tamano_bytes BIGINT NOT NULL,
    contenido_docx LONGTEXT NOT NULL COMMENT 'Archivo .docx codificado en Base64',
    contenido_texto LONGTEXT NULL COMMENT 'Texto plano extraído del .docx para inspección directa',
    usuario_subida VARCHAR(50) NULL,
    fecha_subida DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_articulo_codigo (codigo_articulo),
    INDEX idx_articulo_nombre (nombre_archivo),
    CONSTRAINT fk_articulo_usuario
        FOREIGN KEY (usuario_subida) REFERENCES usuarios (username)
        ON UPDATE CASCADE
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. Tabla: documentos_xml
-- Almacena el contenido completo del XML JATS generado y su relación
-- con el artículo Word de origen y el usuario creador
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS documentos_xml (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre_archivo VARCHAR(200) NOT NULL COMMENT 'Nombre del archivo .xml (ej: articulo-6032.xml)',
    codigo_articulo VARCHAR(50) NULL COMMENT 'Identificador del artículo si se conoce (ej: 6032, 5939)',
    contenido_xml LONGTEXT NOT NULL COMMENT 'Contenido XML JATS completo',
    es_valido BOOLEAN NOT NULL DEFAULT TRUE COMMENT 'Indica si pasó la validación de estructura JATS',
    usuario_creador VARCHAR(50) NULL,
    articulo_id BIGINT NULL,
    fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Fecha y hora de guardado',
    INDEX idx_codigo (codigo_articulo),
    INDEX idx_nombre (nombre_archivo),
    CONSTRAINT fk_documento_xml_articulo
        FOREIGN KEY (articulo_id) REFERENCES articulos (id)
        ON DELETE SET NULL,
    CONSTRAINT fk_documento_xml_usuario
        FOREIGN KEY (usuario_creador) REFERENCES usuarios (username)
        ON UPDATE CASCADE
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. Tabla: imagenes_articulo
-- Almacena cada imagen extraída del .docx en formato Base64 (LONGTEXT)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS imagenes_articulo (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    articulo_id BIGINT NOT NULL,
    nombre_archivo VARCHAR(150) NOT NULL,
    mime_type VARCHAR(80) NULL,
    tamano_bytes BIGINT NOT NULL,
    contenido_base64 LONGTEXT NOT NULL COMMENT 'Imagen extraída codificada en Base64',
    fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_imagen_articulo_id (articulo_id),
    CONSTRAINT fk_imagen_articulo
        FOREIGN KEY (articulo_id) REFERENCES articulos (id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
