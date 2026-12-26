package com.converter.docxjats.controller;

import com.converter.docxjats.entity.Articulo;
import com.converter.docxjats.entity.DocumentoXml;
import com.converter.docxjats.repository.ArticuloRepository;
import com.converter.docxjats.repository.DocumentoXmlRepository;
import com.converter.docxjats.repository.ImagenArticuloRepository;
import com.converter.docxjats.security.AuthTokenManager;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.io.ByteArrayOutputStream;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public class PersistenceIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuthTokenManager authTokenManager;

    @Autowired
    private ArticuloRepository articuloRepository;

    @Autowired
    private DocumentoXmlRepository documentoXmlRepository;

    @Autowired
    private ImagenArticuloRepository imagenArticuloRepository;

    private byte[] createSampleDocx(String paragraphText) throws Exception {
        try (XWPFDocument doc = new XWPFDocument();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            doc.createParagraph().createRun().setText(paragraphText);
            doc.write(out);
            return out.toByteArray();
        }
    }

    @Test
    public void testConversionPersistsXmlExtensionAndLongTextAndEnforcesIdor() throws Exception {
        String editorAToken = authTokenManager.createSessionToken(10L, "editor_a", "Editor A", "ROLE_EDITOR");
        String editorBToken = authTokenManager.createSessionToken(11L, "editor_b", "Editor B", "ROLE_EDITOR");
        String adminToken = authTokenManager.createSessionToken(1L, "admin", "Admin", "ROLE_ADMIN");

        byte[] docxBytes = createSampleDocx("Artículo de prueba de integración JATS.");
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "articulo-7777.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                docxBytes
        );

        // Admin no puede convertir ni editar XML -> 403
        mockMvc.perform(multipart("/api/convert/preview").file(file)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // Editor A convierte -> 200 OK y persiste en BD
        mockMvc.perform(multipart("/api/convert/preview").file(file)
                        .header("Authorization", "Bearer " + editorAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.xml").isNotEmpty())
                .andExpect(jsonPath("$.articuloId").isNumber());

        // Verificar que en BD el XML se guardó con extensión .xml y no .docx
        DocumentoXml savedXml = documentoXmlRepository.findByUsuarioCreadorOrderByIdDesc("editor_a")
                .stream().findFirst().orElseThrow();
        assertThat(savedXml.getNombreArchivo()).isEqualTo("articulo-7777.xml");
        assertThat(savedXml.getCodigoArticulo()).isEqualTo("7777");

        // Verificar que el artículo se guardó como Base64 LONGTEXT + texto legible
        Articulo savedArt = articuloRepository.findByUsuarioSubidaOrderByIdDesc("editor_a")
                .stream().findFirst().orElseThrow();
        assertThat(savedArt.getContenidoTexto()).contains("Artículo de prueba de integración JATS.");
        assertThat(Base64.getDecoder().decode(savedArt.getContenidoDocx())).isEqualTo(docxBytes);

        // Protección IDOR: Editor B no puede leer el XML ni descargar el Word de Editor A -> 403
        mockMvc.perform(get("/api/documentos/" + savedXml.getId())
                        .header("Authorization", "Bearer " + editorBToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/articulos/" + savedArt.getId() + "/docx")
                        .header("Authorization", "Bearer " + editorBToken))
                .andExpect(status().isForbidden());

        // Editor A sí puede descargar su propio .docx y XML
        mockMvc.perform(get("/api/articulos/" + savedArt.getId() + "/docx")
                        .header("Authorization", "Bearer " + editorAToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/documentos/" + savedXml.getId() + "/xml")
                        .header("Authorization", "Bearer " + editorAToken))
                .andExpect(status().isOk());
    }
}

