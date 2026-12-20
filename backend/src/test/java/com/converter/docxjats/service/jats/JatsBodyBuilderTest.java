package com.converter.docxjats.service.jats;

import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.junit.jupiter.api.Test;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;

class JatsBodyBuilderTest {

    @Test
    void leavesEmptyTableCellsWithoutEmptyParagraphs() throws Exception {
        try (XWPFDocument document = new XWPFDocument()) {
            var table = document.createTable(2, 2);
            table.getRow(0).getCell(0).setText("Columna 1");
            table.getRow(0).getCell(1).setText("Columna 2");
            table.getRow(1).getCell(0).setText("Dato");
            JatsBodyBuilder builder = new JatsBodyBuilder();

            builder.appendTable(table, "Tabla 1", "Resultados", null, null);
            String xml = builder.build();

            assertThat(xml, containsString("<td></td>"));
            assertThat(xml, not(containsString("<p/>")));
            assertThat(xml, not(containsString("<p></p>")));
        }
    }
}