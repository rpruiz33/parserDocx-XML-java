-- MySQL Workbench Forward Engineering

SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0;
SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0;
SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

-- -----------------------------------------------------
-- Schema mydb
-- -----------------------------------------------------
-- -----------------------------------------------------
-- Schema docx_jats_db
-- -----------------------------------------------------

-- -----------------------------------------------------
-- Schema docx_jats_db
-- -----------------------------------------------------
CREATE SCHEMA IF NOT EXISTS `docx_jats_db` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ;
USE `docx_jats_db` ;

-- -----------------------------------------------------
-- Table `docx_jats_db`.`usuarios`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `docx_jats_db`.`usuarios` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL,
  `password_hash` VARCHAR(120) NOT NULL,
  `nombre_completo` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NULL DEFAULT NULL,
  `rol` VARCHAR(30) NOT NULL COMMENT 'ROLE_EDITOR, ROLE_ADMIN (único administrador)',
  `doi` VARCHAR(150) NULL DEFAULT NULL,
  `otra_revista` TINYINT(1) NOT NULL DEFAULT '0',
  `orcid` VARCHAR(100) NULL DEFAULT NULL,
  `activo` TINYINT(1) NOT NULL DEFAULT '1',
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `idx_usuario_username` (`username` ASC) VISIBLE)
ENGINE = InnoDB
AUTO_INCREMENT = 3
DEFAULT CHARACTER SET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


-- -----------------------------------------------------
-- Table `docx_jats_db`.`articulos`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `docx_jats_db`.`articulos` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre_archivo` VARCHAR(255) NOT NULL,
  `codigo_articulo` VARCHAR(50) NULL DEFAULT NULL,
  `titulo` TEXT NULL DEFAULT NULL,
  `tipo_contenido` VARCHAR(120) NULL DEFAULT NULL,
  `tamano_bytes` BIGINT NOT NULL,
  `contenido_docx` LONGTEXT NOT NULL,
  `contenido_texto` LONGTEXT NULL DEFAULT NULL,
  `usuario_subida` VARCHAR(50) NULL DEFAULT NULL,
  `fecha_subida` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_articulo_codigo` (`codigo_articulo` ASC) VISIBLE,
  INDEX `idx_articulo_nombre` (`nombre_archivo` ASC) VISIBLE,
  INDEX `fk_articulo_usuario` (`usuario_subida` ASC) VISIBLE,
  CONSTRAINT `fk_articulo_usuario`
    FOREIGN KEY (`usuario_subida`)
    REFERENCES `docx_jats_db`.`usuarios` (`username`)
    ON DELETE SET NULL
    ON UPDATE CASCADE)
ENGINE = InnoDB
AUTO_INCREMENT = 3
DEFAULT CHARACTER SET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


-- -----------------------------------------------------
-- Table `docx_jats_db`.`documentos_xml`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `docx_jats_db`.`documentos_xml` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `nombre_archivo` VARCHAR(200) NOT NULL COMMENT 'Nombre del archivo .xml (ej: articulo-6032.xml)',
  `codigo_articulo` VARCHAR(50) NULL DEFAULT NULL COMMENT 'Identificador del artículo si se conoce (ej: 6032, 5939)',
  `contenido_xml` LONGTEXT NOT NULL,
  `es_valido` TINYINT(1) NOT NULL DEFAULT '1' COMMENT 'Indica si pasó la validación de estructura JATS',
  `usuario_creador` VARCHAR(50) NULL DEFAULT NULL,
  `articulo_id` BIGINT NULL DEFAULT NULL,
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Fecha y hora de guardado',
  PRIMARY KEY (`id`),
  INDEX `idx_codigo` (`codigo_articulo` ASC) VISIBLE,
  INDEX `idx_nombre` (`nombre_archivo` ASC) VISIBLE,
  INDEX `fk_documento_xml_articulo` (`articulo_id` ASC) VISIBLE,
  INDEX `fk_documento_xml_usuario` (`usuario_creador` ASC) VISIBLE,
  CONSTRAINT `fk_documento_xml_articulo`
    FOREIGN KEY (`articulo_id`)
    REFERENCES `docx_jats_db`.`articulos` (`id`)
    ON DELETE SET NULL,
  CONSTRAINT `fk_documento_xml_usuario`
    FOREIGN KEY (`usuario_creador`)
    REFERENCES `docx_jats_db`.`usuarios` (`username`)
    ON DELETE SET NULL
    ON UPDATE CASCADE)
ENGINE = InnoDB
AUTO_INCREMENT = 3
DEFAULT CHARACTER SET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


-- -----------------------------------------------------
-- Table `docx_jats_db`.`imagenes_articulo`
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS `docx_jats_db`.`imagenes_articulo` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `articulo_id` BIGINT NOT NULL,
  `nombre_archivo` VARCHAR(150) NOT NULL,
  `mime_type` VARCHAR(80) NOT NULL,
  `tamano_bytes` LONGBLOB NOT NULL,
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_imagen_articulo_id` (`articulo_id` ASC) VISIBLE,
  CONSTRAINT `fk_imagen_articulo`
    FOREIGN KEY (`articulo_id`)
    REFERENCES `docx_jats_db`.`articulos` (`id`)
    ON DELETE CASCADE)
ENGINE = InnoDB
AUTO_INCREMENT = 9
DEFAULT CHARACTER SET = utf8mb4
COLLATE = utf8mb4_unicode_ci;


SET SQL_MODE=@OLD_SQL_MODE;
SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS;
SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS;
