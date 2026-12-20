package com.converter.docxjats.service.jats;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;

import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;

/**
 * Construye el bloque {@code <body>} del artículo JATS: secciones anidadas
 * ({@code <sec>}), párrafos, listas, tablas e imágenes en figura.
 * El llamador (orquestador) decide, a partir de los estilos del .docx,
 * qué método invocar por cada elemento del documento.
 */
public class JatsBodyBuilder {

    private final StringBuilder body = new StringBuilder();
    private final Deque<Integer> openSectionLevels = new ArrayDeque<>();
    private final ListTracker listTracker = new ListTracker();
    private int tableCounter = 0;
    private int figCounter = 0;

    /** Devuelve la cantidad de figuras emitidas hasta ahora. */
    public int getFigCount() { return figCounter; }

    /** Devuelve la cantidad de tablas emitidas hasta ahora. */
    public int getTableCount() { return tableCounter; }

    /** Abre un <sec> en el nivel indicado, cerrando los niveles iguales o más profundos que estén abiertos. */
    public void openSection(int level, String title) {
        openSection(level, title, null);
    }

    /** Abre un <sec> con sec-type opcional en el nivel indicado. */
    public void openSection(int level, String title, String secType) {
        listTracker.closeIfOpen(body);
        while (!openSectionLevels.isEmpty() && openSectionLevels.peek() >= level) {
            body.append("</sec>\n");
            openSectionLevels.pop();
        }
        body.append("<sec");
        if (secType != null && !secType.isBlank()) {
            body.append(" sec-type=\"").append(XmlUtils.escape(secType)).append("\"");
        }
        body.append(">\n<title>").append(XmlUtils.escape(title)).append("</title>\n");
        openSectionLevels.push(level);
    }

    public void appendParagraph(String runsXml) {
        if (runsXml == null || runsXml.isBlank()) return;
        listTracker.closeIfOpen(body);
        body.append("<p>").append(runsXml).append("</p>\n");
    }

    public void appendDispQuote(String runsXml) {
        if (runsXml == null || runsXml.isBlank()) return;
        listTracker.closeIfOpen(body);
        body.append("<disp-quote><p>").append(runsXml).append("</p></disp-quote>\n");
    }

    public void appendListItem(String listType, String numId, String runsXml) {
        listTracker.open(body, listType, numId);
        body.append("<list-item list-item-type=\"").append(listType).append("\"><p>").append(runsXml).append("</p></list-item>\n");
    }

    public void closeListIfOpen() {
        listTracker.closeIfOpen(body);
    }

    public void appendFigure(String filename) {
        appendFigure(filename, null, null, null);
    }

    public void appendFigure(String filename, String label, String caption, String attrib) {
        listTracker.closeIfOpen(body);
        figCounter++;
        String id = "f" + figCounter;
        body.append("<fig id=\"").append(id).append("\">\n");
        if (label != null && !label.isBlank()) {
            body.append("<label>").append(XmlUtils.escape(label)).append("</label>\n");
        }
        if (caption != null && !caption.isBlank()) {
            body.append("<caption><title>").append(XmlUtils.escape(caption)).append("</title></caption>\n");
        } else {
            body.append("<caption><p></p></caption>\n");
        }
        body.append("<graphic xlink:href=\"images/").append(XmlUtils.escape(filename)).append("\"/>\n");
        if (attrib != null && !attrib.isBlank()) {
            body.append("<attrib>").append(XmlUtils.escape(attrib)).append("</attrib>\n");
        }
        body.append("</fig>\n");
    }

    public void appendTable(XWPFTable table, String label, String caption, RunRenderer runRenderer) {
        appendTable(table, label, caption, null, runRenderer);
    }

    public void appendTable(XWPFTable table, String label, String caption, String footnote, RunRenderer runRenderer) {
        listTracker.closeIfOpen(body);
        tableCounter++;
        body.append("<table-wrap id=\"t").append(tableCounter).append("\" specific-use=\"sps-1.9\">\n");
        if (label != null && !label.isBlank()) {
            body.append("<label>").append(XmlUtils.escape(label)).append("</label>\n");
        }
        if (caption != null && !caption.isBlank()) {
            body.append("<caption><title>").append(XmlUtils.escape(caption)).append("</title></caption>\n");
        }
        body.append("<table frame=\"hsides\" rules=\"groups\">\n<colgroup>\n");
        int columnCount = table.getRows().isEmpty() ? 0 : table.getRows().get(0).getTableCells().size();
        if (columnCount > 0) body.append("<col span=\"").append(columnCount).append("\"/>\n");
        body.append("</colgroup>\n");
        List<XWPFTableRow> rows = table.getRows();
        boolean firstRow = true;
        for (XWPFTableRow row : rows) {
            if (firstRow) {
                body.append("<thead>\n<tr>\n");
                for (XWPFTableCell cell : row.getTableCells()) {
                    body.append("<th>").append(renderCell(cell, runRenderer, false)).append("</th>\n");
                }
                body.append("</tr>\n</thead>\n<tbody>\n");
                firstRow = false;
            } else {
                body.append("<tr>\n");
                for (XWPFTableCell cell : row.getTableCells()) {
                    body.append("<td>").append(renderCell(cell, runRenderer, true)).append("</td>\n");
                }
                body.append("</tr>\n");
            }
        }
        body.append("</tbody>\n</table>\n");
        if (footnote != null && !footnote.isBlank()) {
            body.append("<table-wrap-foot>\n<fn><p>").append(XmlUtils.escape(footnote)).append("</p></fn>\n</table-wrap-foot>\n");
        }
        body.append("</table-wrap>\n");
    }

    private String renderCell(XWPFTableCell cell, RunRenderer runRenderer, boolean paragraphWrapper) {
        StringBuilder result = new StringBuilder();
        for (var paragraph : cell.getParagraphs()) {
            String content = runRenderer == null
                    ? XmlUtils.escape(paragraph.getText())
                    : runRenderer.render(paragraph);
            if (!content.isBlank()) {
                result.append(paragraphWrapper ? "<p>" : "")
                        .append(content)
                        .append(paragraphWrapper ? "</p>" : "");
            }
        }
        // Las celdas vacías se dejan sin contenido: PMC rechaza los párrafos vacíos.
        return result.toString();
    }

    /** Cierra listas y secciones pendientes y devuelve el XML final del <body>. */
    public String build() {
        listTracker.closeIfOpen(body);
        while (!openSectionLevels.isEmpty()) {
            body.append("</sec>\n");
            openSectionLevels.pop();
        }
        return "<body>\n" + body + "</body>\n";
    }

    /** Agrupa párrafos de lista consecutivos con el mismo numId dentro de <list>...</list>. */
    private static class ListTracker {
        private String openNumId = null;

        void open(StringBuilder target, String listType, String numId) {
            if (openNumId != null && !openNumId.equals(numId)) {
                target.append("</list>\n");
                openNumId = null;
            }
            if (openNumId == null) {
                target.append("<list list-type=\"").append(listType).append("\">\n");
                openNumId = numId;
            }
        }

        void closeIfOpen(StringBuilder target) {
            if (openNumId != null) {
                target.append("</list>\n");
                openNumId = null;
            }
        }
    }
}
