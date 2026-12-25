package com.converter.docxjats.repository;

import com.converter.docxjats.entity.ImagenArticulo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ImagenArticuloRepository extends JpaRepository<ImagenArticulo, Long> {
    List<ImagenArticulo> findByArticuloIdOrderByIdAsc(Long articuloId);
    void deleteByArticuloId(Long articuloId);
}

