package com.converter.docxjats.service.impl;

import com.converter.docxjats.dto.DocumentoXmlResumenDto;
import com.converter.docxjats.entity.DocumentoXml;
import com.converter.docxjats.repository.DocumentoXmlRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class DocumentoXmlServiceImplTest {

    @Mock
    private DocumentoXmlRepository repository;

    @InjectMocks
    private DocumentoXmlServiceImpl service;

    @Test
    void guardarNormalizaExtensionDocYDocxAXml() {
        when(repository.save(any(DocumentoXml.class))).thenAnswer(inv -> inv.getArgument(0));

        service.guardar("articulo-6032.docx", "6032", "<article/>", true, "editor", null);
        service.guardar("manuscrito.doc", "5939", "<article/>", true, "editor", null);
        service.guardar("ya-listo.xml", "1000", "<article/>", true, "editor", null);
        service.guardar("sin-extension", "1001", "<article/>", true, "editor", null);

        ArgumentCaptor<DocumentoXml> captor = ArgumentCaptor.forClass(DocumentoXml.class);
        verify(repository, org.mockito.Mockito.times(4)).save(captor.capture());

        List<DocumentoXml> saved = captor.getAllValues();
        assertThat(saved.get(0).getNombreArchivo()).isEqualTo("articulo-6032.xml");
        assertThat(saved.get(1).getNombreArchivo()).isEqualTo("manuscrito.xml");
        assertThat(saved.get(2).getNombreArchivo()).isEqualTo("ya-listo.xml");
        assertThat(saved.get(3).getNombreArchivo()).isEqualTo("sin-extension.xml");
    }

    @Test
    void listarResumenesNormalizaRegistrosLegacy() {
        DocumentoXml legacyDoc = new DocumentoXml("viejo.doc", "10", "<article/>", true);
        legacyDoc.setId(1L);
        legacyDoc.setUsuarioCreador("editor");

        when(repository.findByUsuarioCreadorOrderByIdDesc("editor")).thenReturn(List.of(legacyDoc));

        List<DocumentoXmlResumenDto> resumenes = service.listarResumenesPorUsuario("editor");
        assertThat(resumenes).hasSize(1);
        assertThat(resumenes.get(0).nombreArchivo()).isEqualTo("viejo.xml");
    }

    @Test
    void guardarRechazaXmlVacio() {
        assertThatThrownBy(() -> service.guardar("test.xml", "1", "   ", true))
                .isInstanceOf(IllegalArgumentException.class);
    }
}

