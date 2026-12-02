package com.converter.docxjats.repository;

import com.converter.docxjats.entity.Articulo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

/**
 * Repositorio Spring Data JPA para la entidad {@link Articulo}.
 */
@Repository
public interface ArticuloRepository extends JpaRepository<Articulo, Long> {

    List<Articulo> findAllByOrderByIdDesc();

    List<Articulo> findByUsuarioSubidaOrderByIdDesc(String usuarioSubida);
}

