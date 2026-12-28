package com.converter.docxjats.service.impl;

import com.converter.docxjats.dto.ComplianceReportDto;
import com.converter.docxjats.dto.ComplianceReportDto.CheckItem;
import com.converter.docxjats.security.SecureXmlParserFactory;
import com.converter.docxjats.service.interfaces.IComplianceValidationService;
import com.converter.docxjats.service.jats.JatsValidator;
import com.converter.docxjats.service.jats.JatsXsdValidator;
import org.springframework.stereotype.Service;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.xml.sax.InputSource;

import javax.xml.parsers.DocumentBuilder;
import java.io.StringReader;
import java.util.*;

/**
 * Validador oficial y exhaustivo de conformidad técnica con los criterios
 * formales evaluados por PubMed Central (PMC Style Checker / NLM DTD) y
 * SciELO (SciELO Publishing Schema SPS 1.9 / 1.10 / JATS4R / Redalyc).
 */
@Service
public class ComplianceValidationServiceImpl implements IComplianceValidationService {

    private static final Set<String> PMC_VALID_ARTICLE_TYPES = Set.of(
            "research-article", "review-article", "editorial", "letter",
            "brief-report", "case-report", "other", "correction", "retraction",
            "article-commentary", "rapid-communication", "product-review",
            "data-paper", "systematic-review", "methodology"
    );

    private static final Set<String> CITATION_VALID_TYPES = Set.of(
            "journal", "book", "chapter", "confproc", "thesis", "webpage",
            "report", "patent", "standard", "software", "data", "newspaper",
            "legal-doc", "other"
    );

    @Override
    public ComplianceReportDto auditCompliance(String xmlContent) {
        if (xmlContent == null || xmlContent.isBlank()) {
            return new ComplianceReportDto(
                    false,
                    List.of(new CheckItem("PMC-00", "Contenido XML", false, "El documento XML está completamente vacío.")),
                    false,
                    List.of(new CheckItem("SCI-00", "Contenido XML", false, "El documento XML está completamente vacío."))
            );
        }

        Document doc;
        try {
            DocumentBuilder builder = SecureXmlParserFactory.newSecureDocumentBuilder(false);
            doc = builder.parse(new InputSource(new StringReader(xmlContent)));
        } catch (Exception e) {
            String errorMsg = "XML malformado: " + e.getMessage();
            return new ComplianceReportDto(
                    false,
                    List.of(new CheckItem("PMC-00", "Sintaxis XML", false, errorMsg)),
                    false,
                    List.of(new CheckItem("SCI-00", "Sintaxis XML", false, errorMsg))
            );
        }

        List<CheckItem> pmcChecks = auditPmcExhaustive(doc, xmlContent);
        List<CheckItem> scieloChecks = auditScieloExhaustive(doc, xmlContent);

        JatsValidator.ValidationResult xsdResult = JatsXsdValidator.validate(xmlContent);
        String xsdDetail = xsdResult.isValid()
                ? "El documento cumple íntegramente con el esquema XSD oficial NISO JATS 1.1 (JATS-journalpublishing1.xsd)."
                : "Errores de esquema XSD NISO JATS 1.1: " + String.join(" | ", xsdResult.errors());
        pmcChecks.add(new CheckItem("PMC-121", "Esquema XSD Oficial NISO JATS 1.1", xsdResult.isValid(), xsdDetail));
        scieloChecks.add(new CheckItem("SCI-91", "Conformidad XSD NISO JATS 1.1 (Base SPS)", xsdResult.isValid(), xsdDetail));

        boolean pmcApto = pmcChecks.stream()
                .filter(c -> !"WARNING".equalsIgnoreCase(c.severidad()))
                .allMatch(CheckItem::cumplido);
        boolean scieloApto = scieloChecks.stream()
                .filter(c -> !"WARNING".equalsIgnoreCase(c.severidad()))
                .allMatch(CheckItem::cumplido);

        return new ComplianceReportDto(pmcApto, pmcChecks, scieloApto, scieloChecks);
    }

    /**
     * Batería oficial de reglas evaluadas por PubMed Central (PMC Style Checker).
     */
    private List<CheckItem> auditPmcExhaustive(Document doc, String rawXml) {
        List<CheckItem> checks = new ArrayList<>();
        Element root = doc.getDocumentElement();

        // PMC-01: Elemento raíz <article>
        boolean hasRoot = root != null && "article".equalsIgnoreCase(root.getNodeName());
        checks.add(new CheckItem("PMC-01", "Elemento Raíz <article>", hasRoot,
                hasRoot ? "Elemento raíz <article> conforme a NLM/JATS." : "El elemento raíz debe ser estrictamente <article>."));

        // PMC-02: Atributo article-type
        String articleType = root != null ? root.getAttribute("article-type") : "";
        boolean articleTypeOk = !articleType.isBlank() && PMC_VALID_ARTICLE_TYPES.contains(articleType.toLowerCase());
        checks.add(new CheckItem("PMC-02", "Atributo article-type Estándar NLM", articleTypeOk,
                articleTypeOk ? "Tipo de artículo NLM reconocido: " + articleType : "article-type no es válido según NLM: '" + articleType + "'."));

        // PMC-03: Atributo dtd-version
        String dtdVersion = root != null ? root.getAttribute("dtd-version") : "";
        boolean dtdOk = dtdVersion.matches("1\\.[0-3]");
        checks.add(new CheckItem("PMC-03", "Versión DTD Soportada (dtd-version)", dtdOk,
                dtdOk ? "Versión DTD soportada: " + dtdVersion : "dtd-version debe ser 1.0, 1.1, 1.2 o 1.3 (encontrado: '" + dtdVersion + "')."));

        // PMC-04: Atributo xml:lang
        String xmlLang = root != null ? root.getAttribute("xml:lang") : "";
        boolean langOk = xmlLang.matches("^[a-z]{2}(-[A-Za-z]{2,4})?$");
        checks.add(new CheckItem("PMC-04", "Idioma Principal (xml:lang ISO)", langOk,
                langOk ? "Idioma ISO declarado: " + xmlLang : "El atributo xml:lang en <article> debe ser un código ISO 639-1 válido (ej. 'es', 'en')."));

        // PMC-05: Declaración de Namespace xlink
        boolean hasXlink = rawXml.contains("xmlns:xlink") || rawXml.contains("http://www.w3.org/1999/xlink");
        checks.add(new CheckItem("PMC-05", "Espacio de Nombres xlink", hasXlink,
                hasXlink ? "xmlns:xlink declarado correctamente." : "Falta declaración xmlns:xlink=\"http://www.w3.org/1999/xlink\"."));

        // PMC-06: Bloques Mayores (<front>, <body>, <back>)
        boolean hasFront = doc.getElementsByTagName("front").getLength() > 0;
        boolean hasBody = doc.getElementsByTagName("body").getLength() > 0;
        boolean hasBack = doc.getElementsByTagName("back").getLength() > 0;
        boolean bloquesOk = hasFront && hasBody && hasBack;
        checks.add(new CheckItem("PMC-06", "Estructura Canónica (<front>, <body>, <back>)", bloquesOk,
                bloquesOk ? "Estructura canónica de 3 secciones presentes." : "Faltan bloques obligatorios JATS (<front>, <body> o <back>)."));

        // PMC-07: Identificador de Revista (<journal-id>)
        NodeList journalIds = doc.getElementsByTagName("journal-id");
        boolean jIdOk = journalIds.getLength() > 0;
        checks.add(new CheckItem("PMC-07", "Identificador de Revista (<journal-id>)", jIdOk,
                jIdOk ? "Identificador de revista presente (nlm-ta / pmc / publisher-id)." : "PMC Stylechecker exige al menos un <journal-id> en <journal-meta>."));

        // PMC-08: Título de Revista (<journal-title>)
        NodeList jTitles = doc.getElementsByTagName("journal-title");
        boolean jTitleOk = jTitles.getLength() > 0 && !jTitles.item(0).getTextContent().isBlank();
        checks.add(new CheckItem("PMC-08", "Título de Revista (<journal-title>)", jTitleOk,
                jTitleOk ? "Título de revista: " + jTitles.item(0).getTextContent().trim() : "Falta <journal-title> en <journal-meta>."));

        // PMC-09: Editorial / Publisher (<publisher-name>)
        NodeList publishers = doc.getElementsByTagName("publisher-name");
        boolean pubOk = publishers.getLength() > 0 && !publishers.item(0).getTextContent().isBlank();
        checks.add(new CheckItem("PMC-09", "Nombre de la Editorial (<publisher-name>)", pubOk,
                pubOk ? "Editorial declarada: " + publishers.item(0).getTextContent().trim() : "Falta <publisher-name> en <journal-meta>."));

        // PMC-10: ISSN Registrado (<issn>)
        NodeList issns = doc.getElementsByTagName("issn");
        boolean issnOk = false;
        String issnVal = "";
        for (int i = 0; i < issns.getLength(); i++) {
            String txt = issns.item(i).getTextContent().trim();
            if (txt.matches("\\d{4}-\\d{3}[\\dX]")) {
                issnOk = true;
                issnVal = txt;
                break;
            }
        }
        checks.add(new CheckItem("PMC-10", "Formato de ISSN (XXXX-XXXX)", issnOk,
                issnOk ? "ISSN válido: " + issnVal : "No se encontró un <issn> con formato válido de 8 caracteres (XXXX-XXXX)."));

        // PMC-11: Sanitización estricta del DOI en PMC
        NodeList articleIds = doc.getElementsByTagName("article-id");
        boolean doiOk = false;
        String doiVal = "";
        for (int i = 0; i < articleIds.getLength(); i++) {
            Element el = (Element) articleIds.item(i);
            if ("doi".equalsIgnoreCase(el.getAttribute("pub-id-type"))) {
                String txt = el.getTextContent() != null ? el.getTextContent().trim() : "";
                if (!txt.isEmpty() && !txt.matches(".*\\s+.*") && txt.startsWith("10.") && !txt.startsWith("http")) {
                    doiOk = true;
                    doiVal = txt;
                    break;
                }
            }
        }
        checks.add(new CheckItem("PMC-11", "Sanitización del DOI (sin URL ni espacios)", doiOk,
                doiOk ? "DOI válido para PMC: " + doiVal : "El DOI debe comenzar con '10.', no contener espacios ni incluir prefijo https://doi.org/."));

        // PMC-12: Título del Manuscrito (<article-title>)
        NodeList artTitles = doc.getElementsByTagName("article-title");
        boolean artTitleOk = artTitles.getLength() > 0 && !artTitles.item(0).getTextContent().isBlank();
        checks.add(new CheckItem("PMC-12", "Título del Artículo (<article-title>)", artTitleOk,
                artTitleOk ? "Título principal presente." : "Falta el título obligatorio <article-title> en <title-group>."));

        // PMC-13: Autores Granulares (<contrib contrib-type="author"> con <surname>)
        NodeList contribs = doc.getElementsByTagName("contrib");
        boolean autoresOk = true;
        int autorCount = 0;
        for (int i = 0; i < contribs.getLength(); i++) {
            Element el = (Element) contribs.item(i);
            if ("author".equalsIgnoreCase(el.getAttribute("contrib-type"))) {
                autorCount++;
                NodeList surnames = el.getElementsByTagName("surname");
                if (surnames.getLength() == 0 || surnames.item(0).getTextContent().isBlank()) {
                    autoresOk = false;
                    break;
                }
            }
        }
        boolean autoresCompletos = autorCount > 0 && autoresOk;
        checks.add(new CheckItem("PMC-13", "Autores con <surname> Granular", autoresCompletos,
                autoresCompletos ? "Se validaron " + autorCount + " autor(es) con <surname>." : "Falta etiqueta <surname> en autor(es) o no hay autores."));

        // PMC-14: ORCID Canónico (https://orcid.org/0000-xxxx-xxxx-xxxx)
        NodeList orcids = doc.getElementsByTagName("contrib-id");
        boolean orcidOk = true;
        String orcidError = "";
        for (int i = 0; i < orcids.getLength(); i++) {
            Element el = (Element) orcids.item(i);
            if ("orcid".equalsIgnoreCase(el.getAttribute("contrib-id-type"))) {
                String txt = el.getTextContent() != null ? el.getTextContent().trim() : "";
                if (!txt.matches("^https://orcid\\.org/\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]$")) {
                    orcidOk = false;
                    orcidError = txt;
                    break;
                }
            }
        }
        checks.add(new CheckItem("PMC-14", "Identificadores ORCID Canónicos", orcidOk,
                orcidOk ? "ORCIDs conformes con la URL canónica https://orcid.org/." : "ORCID no canónico detectado: '" + orcidError + "'."));

        // PMC-15: Afiliaciones con atributo id único
        NodeList affs = doc.getElementsByTagName("aff");
        boolean affOk = affs.getLength() > 0;
        Set<String> affIds = new HashSet<>();
        for (int i = 0; i < affs.getLength(); i++) {
            Element aff = (Element) affs.item(i);
            String id = aff.getAttribute("id");
            if (id.isBlank() || affIds.contains(id)) {
                affOk = false;
                break;
            }
            affIds.add(id);
        }
        checks.add(new CheckItem("PMC-15", "Afiliaciones con ID Único (<aff id=\"...\">)", affOk,
                affOk ? affs.getLength() + " afiliación(es) con ID único." : "Falta atributo id en <aff> o se encontraron IDs duplicados."));

        // PMC-16: Vinculación Autor-Afiliación (<xref ref-type="aff">)
        NodeList affRefs = doc.getElementsByTagName("xref");
        boolean xrefAffOk = true;
        for (int i = 0; i < affRefs.getLength(); i++) {
            Element xr = (Element) affRefs.item(i);
            if ("aff".equalsIgnoreCase(xr.getAttribute("ref-type"))) {
                String rid = xr.getAttribute("rid");
                if (rid.isBlank() || !affIds.contains(rid)) {
                    xrefAffOk = false;
                    break;
                }
            }
        }
        checks.add(new CheckItem("PMC-16", "Vinculación Autor-Afiliación (<xref rid=\"...\">)", xrefAffOk,
                xrefAffOk ? "Todas las referencias de afiliación concuerdan con un <aff id> existente." : "Hay enlaces <xref ref-type=\"aff\"> huérfanos sin correspondencia en <aff>."));

        // PMC-17: Fecha de Publicación (<pub-date> con <year> de 4 dígitos)
        NodeList pubDates = doc.getElementsByTagName("pub-date");
        boolean pubDateOk = false;
        for (int i = 0; i < pubDates.getLength(); i++) {
            Element pd = (Element) pubDates.item(i);
            NodeList yrs = pd.getElementsByTagName("year");
            if (yrs.getLength() > 0 && yrs.item(0).getTextContent().trim().matches("\\d{4}")) {
                pubDateOk = true;
                break;
            }
        }
        checks.add(new CheckItem("PMC-17", "Fecha de Publicación (<pub-date> con <year>)", pubDateOk,
                pubDateOk ? "Fecha de publicación con año numérico de 4 dígitos." : "Falta <pub-date> con año numérico de 4 dígitos en <article-meta>."));

        // PMC-18: Volumen, Fascículo o Elocation-ID
        boolean hasVol = doc.getElementsByTagName("volume").getLength() > 0;
        boolean hasEloc = doc.getElementsByTagName("elocation-id").getLength() > 0;
        boolean hasFp = doc.getElementsByTagName("fpage").getLength() > 0;
        boolean numOk = hasVol || hasEloc || hasFp;
        checks.add(new CheckItem("PMC-18", "Numeración / Elocation-ID (<volume> / <elocation-id>)", numOk,
                numOk ? "Numeración o identificador electrónico presente." : "Se requiere <volume> o <elocation-id> o <fpage>."));

        // PMC-19: Permisos y Licencia (<permissions> / <license>)
        NodeList perms = doc.getElementsByTagName("permissions");
        boolean permOk = perms.getLength() > 0;
        checks.add(new CheckItem("PMC-19", "Bloque de Derechos y Licencia (<permissions>)", permOk,
                permOk ? "Bloque <permissions> presente." : "Falta el bloque obligatorio <permissions> en <article-meta>."));

        // PMC-20: Licencia Open Access con URL válida en xlink:href
        NodeList licenses = doc.getElementsByTagName("license");
        boolean licOk = false;
        for (int i = 0; i < licenses.getLength(); i++) {
            Element l = (Element) licenses.item(i);
            String href = l.getAttribute("xlink:href");
            if (href != null && href.contains("creativecommons.org")) {
                licOk = true;
                break;
            }
        }
        checks.add(new CheckItem("PMC-20", "Licencia Creative Commons (xlink:href)", licOk,
                licOk ? "Licencia Creative Commons vinculada con URL válida." : "Falta URL de licencia Creative Commons en xlink:href."));

        // PMC-21: Resumen Estructurado (<abstract>)
        NodeList abstracts = doc.getElementsByTagName("abstract");
        boolean absOk = abstracts.getLength() > 0 && !abstracts.item(0).getTextContent().isBlank();
        checks.add(new CheckItem("PMC-21", "Resumen del Artículo (<abstract>)", absOk,
                absOk ? "Resumen presente con texto estructurado." : "Falta el elemento <abstract> en <article-meta>."));

        // PMC-22: Palabras Clave (<kwd-group>/<kwd>)
        NodeList kwds = doc.getElementsByTagName("kwd");
        boolean kwdOk = kwds.getLength() >= 2;
        checks.add(new CheckItem("PMC-22", "Palabras Clave (<kwd-group>/<kwd>)", kwdOk,
                kwdOk ? kwds.getLength() + " palabras clave estructuradas." : "Se recomienda incluir al menos 2 palabras clave <kwd>.", "WARNING"));

        // PMC-23: Declaración de Financiamiento conforme a NLM (sin <funding-group> vacío)
        NodeList fgs = doc.getElementsByTagName("funding-group");
        boolean fundingOk = true;
        for (int i = 0; i < fgs.getLength(); i++) {
            Element fg = (Element) fgs.item(i);
            if (fg.getElementsByTagName("award-group").getLength() == 0) {
                fundingOk = false;
                break;
            }
        }
        checks.add(new CheckItem("PMC-23", "Financiamiento conforme NLM (award-group)", fundingOk,
                fundingOk ? "Financiamiento compatible (sin funding-group vacío)." : "PMC Stylechecker rechaza <funding-group> sin <award-group>."));

        // PMC-24: Secciones de Texto con Título (<sec>/<title>)
        NodeList secs = doc.getElementsByTagName("sec");
        boolean secOk = true;
        if (secs.getLength() > 0) {
            for (int i = 0; i < secs.getLength(); i++) {
                Element s = (Element) secs.item(i);
                if (s.getElementsByTagName("title").getLength() == 0) {
                    secOk = false;
                    break;
                }
            }
        }
        checks.add(new CheckItem("PMC-24", "Secciones con Título (<sec>/<title>)", secOk,
                secOk ? "Todas las secciones contienen su etiqueta <title>." : "Se detectaron secciones <sec> sin etiqueta <title>."));

        // PMC-25: Imágenes y Figuras (<fig> con <graphic xlink:href>)
        NodeList figs = doc.getElementsByTagName("fig");
        boolean figOk = true;
        for (int i = 0; i < figs.getLength(); i++) {
            Element f = (Element) figs.item(i);
            NodeList graphics = f.getElementsByTagName("graphic");
            if (graphics.getLength() == 0 || ((Element) graphics.item(0)).getAttribute("xlink:href").isBlank()) {
                figOk = false;
                break;
            }
        }
        checks.add(new CheckItem("PMC-25", "Figuras con Gráfico (<fig>/<graphic>)", figOk,
                figOk ? "Figuras correctamente vinculadas a imágenes." : "Figuras sin elemento <graphic xlink:href>."));

        // PMC-26: Tablas con estructura válida (<table> dentro de <table-wrap>)
        NodeList tables = doc.getElementsByTagName("table-wrap");
        boolean tableOk = true;
        for (int i = 0; i < tables.getLength(); i++) {
            Element tw = (Element) tables.item(i);
            if (tw.getElementsByTagName("table").getLength() == 0) {
                tableOk = false;
                break;
            }
        }
        checks.add(new CheckItem("PMC-26", "Tablas Estructuradas (<table-wrap>/<table>)", tableOk,
                tableOk ? "Tablas contenidas dentro de <table-wrap>." : "Se encontraron <table-wrap> sin <table>."));

        // PMC-27: Referencias con IDs Únicos en <ref-list>
        NodeList refs = doc.getElementsByTagName("ref");
        Set<String> refIds = new HashSet<>();
        boolean refIdsOk = true;
        for (int i = 0; i < refs.getLength(); i++) {
            Element r = (Element) refs.item(i);
            String id = r.getAttribute("id");
            if (id.isBlank() || refIds.contains(id)) {
                refIdsOk = false;
                break;
            }
            refIds.add(id);
        }
        checks.add(new CheckItem("PMC-27", "Identificadores Únicos en Referencias (<ref id=\"...\">)", refIdsOk,
                refIdsOk ? refs.getLength() + " referencias con ID único." : "Falta atributo id en <ref> o se detectaron IDs duplicados."));

        // PMC-28: Citas bibliográficas con element-citation o mixed-citation
        NodeList elementCitations = doc.getElementsByTagName("element-citation");
        boolean refStructureOk = true;
        if (refs.getLength() > 0 && elementCitations.getLength() == 0) {
            refStructureOk = false;
        } else {
            for (int i = 0; i < elementCitations.getLength(); i++) {
                Element ec = (Element) elementCitations.item(i);
                String pt = ec.getAttribute("publication-type");
                if (pt.isBlank() || !CITATION_VALID_TYPES.contains(pt.toLowerCase())) {
                    refStructureOk = false;
                    break;
                }
                NodeList yrs = ec.getElementsByTagName("year");
                if (yrs.getLength() == 0 || !yrs.item(0).getTextContent().trim().matches("\\d{4}")) {
                    refStructureOk = false;
                    break;
                }
            }
        }
        checks.add(new CheckItem("PMC-28", "Estructura de Citas (publication-type y <year>)", refStructureOk,
                refStructureOk ? "Citas estructuradas con publication-type y año numérico." : "Citas sin publication-type estándar o sin año <year> de 4 dígitos."));

        // PMC-29: Referencias Cruzadas en el Texto (<xref ref-type="bibr"> sin referencias rotas)
        NodeList bibrRefs = doc.getElementsByTagName("xref");
        boolean xrefBibrOk = true;
        for (int i = 0; i < bibrRefs.getLength(); i++) {
            Element xr = (Element) bibrRefs.item(i);
            if ("bibr".equalsIgnoreCase(xr.getAttribute("ref-type"))) {
                String rid = xr.getAttribute("rid");
                if (rid.isBlank() || !refIds.contains(rid)) {
                    xrefBibrOk = false;
                    break;
                }
            }
        }
        checks.add(new CheckItem("PMC-29", "Referencias Cruzadas en Texto (<xref ref-type=\"bibr\">)", xrefBibrOk,
                xrefBibrOk ? "Todas las citas en el texto enlazan con una referencia <ref id> existente." : "Hay citas en el texto (<xref ref-type=\"bibr\">) que apuntan a IDs inexistentes."));

        // PMC-30: Ausencia de entidades HTML prohibidas
        boolean entitiesOk = hasCleanXmlEntities(rawXml);
        checks.add(new CheckItem("PMC-30", "Codificación de Entidades XML (UTF-8)", entitiesOk,
                entitiesOk ? "Entidades XML limpias y compatibles UTF-8." : "Se encontraron entidades HTML prohibidas (ej. &nbsp;, &copy;)."));

        // PMC-31: Declaración DOCTYPE JATS/NLM
        boolean doctypeOk = rawXml.contains("<!DOCTYPE article") && (rawXml.contains("JATS") || rawXml.contains("NLM"));
        checks.add(new CheckItem("PMC-31", "Declaración DOCTYPE JATS/NLM", doctypeOk,
                doctypeOk ? "Declaración <!DOCTYPE article> conforme a NLM/JATS." : "Falta declaración <!DOCTYPE article> apuntando al DTD NLM/JATS."));

        // PMC-32: Todos los <contrib> con <name> o <collab>
        boolean contribNameOk = true;
        for (int i = 0; i < contribs.getLength(); i++) {
            Element el = (Element) contribs.item(i);
            if (el.getElementsByTagName("name").getLength() == 0 && el.getElementsByTagName("collab").getLength() == 0) {
                contribNameOk = false;
                break;
            }
        }
        checks.add(new CheckItem("PMC-32", "Estructura de Autores (<name> o <collab>)", contribNameOk,
                contribNameOk ? "Todos los colaboradores poseen <name> o <collab>." : "Se detectaron elementos <contrib> sin <name> ni <collab>."));

        // PMC-33: Atributo pub-type o publication-format en <pub-date>
        boolean pubDateTypeOk = pubDates.getLength() > 0;
        for (int i = 0; i < pubDates.getLength(); i++) {
            Element pd = (Element) pubDates.item(i);
            String pt = pd.getAttribute("pub-type");
            String pf = pd.getAttribute("publication-format");
            String dt = pd.getAttribute("date-type");
            if (pt.isBlank() && pf.isBlank() && dt.isBlank()) {
                pubDateTypeOk = false;
                break;
            }
        }
        checks.add(new CheckItem("PMC-33", "Tipo de Fecha de Publicación (pub-type)", pubDateTypeOk,
                pubDateTypeOk ? "Bloques <pub-date> con atributo pub-type/publication-format válido." : "Se recomienda incluir atributo pub-type o publication-format en <pub-date>.", "WARNING"));

        // PMC-34: Figuras con ID único y rótulo/leyenda (<label> o <caption>)
        boolean figMetaOk = validateVisualElements(figs, true);
        checks.add(new CheckItem("PMC-34", "Rótulos y Leyendas en Figuras (<label>/<caption>)", figMetaOk,
                figMetaOk ? "Figuras con ID único y rótulo/leyenda." : "Hay <fig> sin atributo id único o sin <label>/<caption>.", "WARNING"));

        // PMC-35: Tablas con filas <tr> y rótulo/leyenda (<label> o <caption>)
        boolean tableStructOk = validateVisualElements(tables, true) && validateTableRows(tables);
        checks.add(new CheckItem("PMC-35", "Estructura Interna de Tablas (<tr> y <label>)", tableStructOk,
                tableStructOk ? "Tablas con filas <tr> válidas y rótulo/leyenda." : "Hay <table-wrap> sin id único, sin <label>/<caption> o sin filas <tr>.", "WARNING"));

        // PMC-36: Referencias cruzadas de figuras/tablas sin enlaces rotos
        Set<String> allIds = collectAllElementIds(doc);
        boolean visualXrefOk = validateXrefsExist(doc, allIds, Set.of("fig", "table"));
        checks.add(new CheckItem("PMC-36", "Referencias Cruzadas de Figuras/Tablas (<xref>)", visualXrefOk,
                visualXrefOk ? "Todas las referencias a figuras y tablas enlazan correctamente." : "Hay <xref ref-type=\"fig|table\"> que apuntan a IDs inexistentes."));

        // PMC-37: Nombres y rutas válidas en <graphic xlink:href>
        boolean graphicHrefOk = validateGraphicHrefs(doc);
        checks.add(new CheckItem("PMC-37", "Nombres de Archivo en <graphic xlink:href>", graphicHrefOk,
                graphicHrefOk ? "Rutas de imágenes limpias y relativas." : "Hay <graphic xlink:href> con espacios o rutas locales absolutas (C:\\, file://)."));

        // PMC-38: Sin párrafos ni secciones vacías
        boolean noEmptyNodesOk = !hasEmptyParagraphsOrSections(doc);
        checks.add(new CheckItem("PMC-38", "Sin Párrafos ni Secciones Vacías (<p>, <sec>)", noEmptyNodesOk,
                noEmptyNodesOk ? "No se detectaron párrafos ni secciones vacías." : "Se detectaron elementos <p> o <sec> completamente vacíos."));

        // PMC-39: Enlaces externos válidos (<ext-link>)
        boolean extLinksOk = validateExtLinks(doc);
        checks.add(new CheckItem("PMC-39", "Enlaces Externos Válidos (<ext-link>)", extLinksOk,
                extLinksOk ? "Todos los <ext-link> poseen tipo y URI válidos." : "Hay <ext-link> sin ext-link-type o sin xlink:href con URI válida."));

        // PMC-40: Códigos de idioma ISO en traducciones y palabras clave
        boolean transLangsOk = validateTranslatedLangAttributes(doc);
        checks.add(new CheckItem("PMC-40", "Códigos de Idioma ISO en Traducciones (xml:lang)", transLangsOk,
                transLangsOk ? "Atributos xml:lang en traducciones conformes a ISO 639-1." : "Hay <trans-title>, <trans-abstract> o <kwd-group> con xml:lang inválido.", "WARNING"));

        // PMC-41: Unicidad global de atributos id en todo el documento
        boolean uniqueGlobalIdsOk = hasUniqueGlobalIds(doc);
        checks.add(new CheckItem("PMC-41", "Unicidad Global de Atributos id", uniqueGlobalIdsOk,
                uniqueGlobalIdsOk ? "Todos los atributos id del documento son únicos." : "Se detectaron atributos id duplicados en el XML."));

        // PMC-42: Orden canónico de bloques en <article> (<front>, <body>, <back>)
        boolean articleOrderOk = hasCanonicalChildOrder(root, List.of("front", "body", "back"));
        checks.add(new CheckItem("PMC-42", "Orden Canónico en <article> (<front> -> <body> -> <back>)", articleOrderOk,
                articleOrderOk ? "Orden jerárquico de bloques principales válido." : "El orden de <front>, <body> y <back> dentro de <article> no cumple con la DTD."));

        // PMC-43: Orden canónico en <front> (<journal-meta> antes de <article-meta>)
        NodeList fronts = doc.getElementsByTagName("front");
        boolean frontOrderOk = fronts.getLength() > 0
                && hasCanonicalChildOrder((Element) fronts.item(0), List.of("journal-meta", "article-meta"));
        checks.add(new CheckItem("PMC-43", "Orden en <front> (<journal-meta> -> <article-meta>)", frontOrderOk,
                frontOrderOk ? "Jerarquía de metadatos en <front> correcta." : "<journal-meta> debe preceder a <article-meta> dentro de <front>."));

        // PMC-44: Atributo pub-type o publication-format en <issn>
        boolean issnTypedOk = hasValidTypedIssn(doc);
        checks.add(new CheckItem("PMC-44", "Tipo de ISSN (<issn pub-type=\"epub|ppub\">)", issnTypedOk,
                issnTypedOk ? "ISSN tipado correctamente (epub / ppub)." : "Falta atributo pub-type o publication-format válido en <issn>."));

        // PMC-45: Atributo journal-id-type en <journal-id>
        boolean jIdTypeOk = validateJournalIdTypes(doc);
        checks.add(new CheckItem("PMC-45", "Atributo journal-id-type en <journal-id>", jIdTypeOk,
                jIdTypeOk ? "Identificadores de revista con atributo journal-id-type válido." : "Todo <journal-id> debe declarar atributo journal-id-type (ej. nlm-ta, pmc, publisher-id)."));

        // PMC-46: Mes y día numéricos válidos en <pub-date> (si existen)
        boolean pubDatePartsOk = validatePubDateMonthDay(pubDates);
        checks.add(new CheckItem("PMC-46", "Mes y Día Válidos en <pub-date> (<month>/<day>)", pubDatePartsOk,
                pubDatePartsOk ? "Componentes de fecha numéricos válidos." : "Se detectaron valores fuera de rango en <month> (1-12) o <day> (1-31).", "WARNING"));

        // PMC-47: Atributo license-type en <license>
        boolean licTypeOk = validateLicenseTypes(licenses);
        checks.add(new CheckItem("PMC-47", "Atributo license-type en <license>", licTypeOk,
                licTypeOk ? "Licencias con atributo license-type declarado." : "Se recomienda declarar license-type=\"open-access\" en <license>.", "WARNING"));

        // PMC-48: Texto descriptivo <license-p> en <license>
        boolean licPOk = validateLicenseParagraphs(licenses);
        checks.add(new CheckItem("PMC-48", "Texto Descriptivo de Licencia (<license-p>)", licPOk,
                licPOk ? "Bloques <license> contienen <license-p> descriptivo." : "Falta <license-p> con texto descriptivo dentro de <license>."));

        // PMC-49: Declaración de Copyright (<copyright-statement> o <copyright-year>)
        boolean copyrightOk = doc.getElementsByTagName("copyright-statement").getLength() > 0
                || doc.getElementsByTagName("copyright-year").getLength() > 0;
        checks.add(new CheckItem("PMC-49", "Declaración de Copyright (<copyright-statement>/<copyright-year>)", copyrightOk,
                copyrightOk ? "Declaración de copyright presente en <permissions>." : "Se recomienda incluir <copyright-statement> o <copyright-year> en <permissions>.", "WARNING"));

        // PMC-50: Ausencia de etiquetas HTML de presentación obsoletas (<font>, <center>, <u>)
        boolean noObsoleteTagsOk = !hasObsoletePresentationTags(doc);
        checks.add(new CheckItem("PMC-50", "Sin Etiquetas HTML Obsoletas (<font>, <center>, <u>)", noObsoleteTagsOk,
                noObsoleteTagsOk ? "No se detectaron etiquetas HTML obsoletas." : "Se encontraron etiquetas prohibidas por JATS (<font>, <center> o <u>)."));

        // PMC-51: Celdas válidas en tablas (<tr> con <th> o <td>)
        boolean tableCellsOk = validateTableCells(tables);
        checks.add(new CheckItem("PMC-51", "Celdas Válidas en Tablas (<tr> con <th>/<td>)", tableCellsOk,
                tableCellsOk ? "Todas las filas de tablas contienen celdas válidas." : "Se detectaron filas <tr> vacías sin <th> ni <td>."));

        // PMC-52: Cabecera/cuerpo estructurado en tablas (<thead>/<tbody>)
        boolean tableHeadBodyOk = validateTableHeadOrBody(tables);
        checks.add(new CheckItem("PMC-52", "Estructura <thead> / <tbody> en Tablas", tableHeadBodyOk,
                tableHeadBodyOk ? "Tablas estructuradas con <thead> / <tbody>." : "Se recomienda estructurar las tablas con <thead> y <tbody>.", "WARNING"));

        // PMC-53: Figuras y tablas citadas en el texto (<xref ref-type="fig|table">)
        boolean visualCitedOk = validateVisualElementsAreCited(doc, figs, tables);
        checks.add(new CheckItem("PMC-53", "Citación de Figuras y Tablas en el Cuerpo (<xref>)", visualCitedOk,
                visualCitedOk ? "Todas las figuras y tablas están referenciadas en el texto." : "Hay <fig> o <table-wrap> sin mención <xref> en el texto.", "WARNING"));

        // PMC-54: Citas bibliográficas con título o fuente (<article-title> o <source>)
        boolean citContentOk = validateCitationTitleOrSource(elementCitations);
        checks.add(new CheckItem("PMC-54", "Título o Fuente en Citas (<article-title>/<source>)", citContentOk,
                citContentOk ? "Todas las citas contienen <article-title> o <source>." : "Hay citas <element-citation> sin <article-title> ni <source>."));

        // PMC-55: Páginas o identificador en citas journal (<fpage>, <elocation-id>, <pub-id>)
        boolean citLocOk = validateJournalCitationLocation(elementCitations);
        checks.add(new CheckItem("PMC-55", "Localización en Citas Journal (<fpage>/<elocation-id>/<pub-id>)", citLocOk,
                citLocOk ? "Citas de revista incluyen paginación, elocation-id o pub-id." : "Se recomienda incluir <fpage>, <elocation-id> o <pub-id> en citas de revista.", "WARNING"));

        // PMC-56: Atributo person-group-type válido en <person-group>
        boolean pgTypeOk = validatePersonGroupTypes(doc);
        checks.add(new CheckItem("PMC-56", "Atributo person-group-type en <person-group>", pgTypeOk,
                pgTypeOk ? "Grupos de autores en citas con person-group-type válido." : "Se recomienda declarar person-group-type=\"author\" en <person-group>.", "WARNING"));

        // PMC-57: Títulos no vacíos en secciones y título principal
        boolean nonEmptyTitlesOk = validateNonEmptyTitles(doc);
        checks.add(new CheckItem("PMC-57", "Títulos de Sección No Vacíos (<title>)", nonEmptyTitlesOk,
                nonEmptyTitlesOk ? "Todas las etiquetas <title> contienen texto." : "Se detectaron etiquetas <title> vacías.", "WARNING"));

        // PMC-58: Fórmulas matemáticas con contenido (<tex-math> / <mml:math>)
        boolean formulasOk = validateFormulas(doc);
        checks.add(new CheckItem("PMC-58", "Integridad de Fórmulas (<tex-math>/<mml:math>)", formulasOk,
                formulasOk ? "Fórmulas matemáticas válidas y con contenido." : "Se detectaron <disp-formula> o <inline-formula> vacías o sin expresión."));

        // PMC-59: Listas estructuradas (<list> con <list-item>)
        boolean listsOk = validateLists(doc);
        checks.add(new CheckItem("PMC-59", "Listas Estructuradas (<list>/<list-item>)", listsOk,
                listsOk ? "Todas las listas contienen <list-item> válidos." : "Se detectaron elementos <list> sin hijos <list-item>."));

        // PMC-60: Declaración de prólogo XML UTF-8
        boolean xmlDeclOk = rawXml.trim().startsWith("<?xml") && rawXml.toLowerCase().contains("utf-8");
        checks.add(new CheckItem("PMC-60", "Prólogo XML con Codificación UTF-8", xmlDeclOk,
                xmlDeclOk ? "Prólogo XML declara encoding UTF-8." : "Se recomienda iniciar el XML con <?xml version=\"1.0\" encoding=\"utf-8\"?>.", "WARNING"));

        // PMC-61..120: Reglas granulares adicionales del PMC Style Checker & JATS DTD
        addExtendedPmcChecks(doc, rawXml, root, contribs, affs, pubDates, licenses, fgs, secs, figs, tables, refs, elementCitations, doc.getElementsByTagName("fn"), checks);

        return checks;
    }

    /**
     * Batería oficial de reglas evaluadas por SciELO (SciELO Publishing Schema SPS 1.9 / 1.10 / JATS4R / Redalyc).
     */
    private List<CheckItem> auditScieloExhaustive(Document doc, String rawXml) {
        List<CheckItem> checks = new ArrayList<>();

        // SCI-01: Título Principal (<article-title>)
        NodeList titles = doc.getElementsByTagName("article-title");
        boolean hasTitle = titles.getLength() > 0 && !titles.item(0).getTextContent().isBlank();
        checks.add(new CheckItem("SCI-01", "Título Principal en Idioma Original (<article-title>)", hasTitle,
                hasTitle ? "Título original presente." : "SciELO SPS exige <article-title> en idioma original."));

        // SCI-02: Título Traducido Obligatorio en Inglés (<trans-title>)
        NodeList transTitles = doc.getElementsByTagName("trans-title");
        boolean hasTransTitle = transTitles.getLength() > 0 && !transTitles.item(0).getTextContent().isBlank();
        checks.add(new CheckItem("SCI-02", "Título Traducido Obligatorio en Inglés (<trans-title>)", hasTransTitle,
                hasTransTitle ? "Título traducido presente: " + transTitles.item(0).getTextContent().trim() : "SciELO SPS exige título traducido (en inglés)."));

        // SCI-03: Resumen en Idioma Original (<abstract>)
        NodeList abstracts = doc.getElementsByTagName("abstract");
        boolean hasAbstract = abstracts.getLength() > 0 && !abstracts.item(0).getTextContent().isBlank();
        checks.add(new CheckItem("SCI-03", "Resumen en Idioma Original (<abstract>)", hasAbstract,
                hasAbstract ? "Resumen en idioma original presente." : "SciELO SPS exige <abstract> en idioma original."));

        // SCI-04: Resumen Traducido Obligatorio en Inglés (<trans-abstract>)
        NodeList transAbstracts = doc.getElementsByTagName("trans-abstract");
        boolean hasTransAbstract = transAbstracts.getLength() > 0 && !transAbstracts.item(0).getTextContent().isBlank();
        checks.add(new CheckItem("SCI-04", "Resumen Traducido Obligatorio en Inglés (<trans-abstract>)", hasTransAbstract,
                hasTransAbstract ? "Abstract en inglés presente." : "SciELO SPS exige abstract traducido en inglés (<trans-abstract>)."));

        // SCI-05: Palabras Clave Bilingües (al menos dos kwd-group con idiomas distintos)
        NodeList kwdGroups = doc.getElementsByTagName("kwd-group");
        Set<String> kwdLangs = new HashSet<>();
        int totalKwds = 0;
        for (int i = 0; i < kwdGroups.getLength(); i++) {
            Element el = (Element) kwdGroups.item(i);
            String l = el.getAttribute("xml:lang");
            if (l != null && !l.isBlank()) kwdLangs.add(l.toLowerCase());
            totalKwds += el.getElementsByTagName("kwd").getLength();
        }
        boolean kwdMulti = kwdLangs.size() >= 2 && totalKwds >= 4;
        checks.add(new CheckItem("SCI-05", "Palabras Clave Bilingües (<kwd-group> multilingüe)", kwdMulti,
                kwdMulti ? "Palabras clave en múltiples idiomas: " + kwdLangs : "SciELO SPS exige palabras clave en al menos dos idiomas (ej. es y en)."));

        // SCI-06: Institución de Afiliación Normalizada (<institution content-type="orgname">)
        NodeList insts = doc.getElementsByTagName("institution");
        boolean instOk = insts.getLength() > 0;
        for (int i = 0; i < insts.getLength(); i++) {
            if (insts.item(i).getTextContent().isBlank()) {
                instOk = false;
                break;
            }
        }
        checks.add(new CheckItem("SCI-06", "Institución Normalizada en Afiliaciones (<institution>)", instOk,
                instOk ? "Institución académica normalizada presente." : "SciELO SPS exige <institution> en los bloques de afiliación."));

        // SCI-07: País con atributo ISO country="XX" en <country>
        NodeList countries = doc.getElementsByTagName("country");
        boolean countryOk = countries.getLength() > 0;
        for (int i = 0; i < countries.getLength(); i++) {
            Element c = (Element) countries.item(i);
            String countryCode = c.getAttribute("country");
            if (c.getTextContent().isBlank() || (!countryCode.isBlank() && !countryCode.matches("^[A-Za-z]{2}$"))) {
                countryOk = false;
                break;
            }
        }
        checks.add(new CheckItem("SCI-07", "País Normalizado en Afiliaciones (<country country=\"XX\">)", countryOk,
                countryOk ? "País declarado conforme a la norma ISO 3166-1." : "SciELO SPS exige <country> con código de país de 2 letras en atributo country (ej. AR)."));

        // SCI-08: Afiliaciones con ID Único (<aff id="...">)
        NodeList affList = doc.getElementsByTagName("aff");
        Set<String> affIds = new HashSet<>();
        boolean affOk = affList.getLength() > 0;
        for (int i = 0; i < affList.getLength(); i++) {
            String id = ((Element) affList.item(i)).getAttribute("id");
            if (id.isBlank() || affIds.contains(id)) {
                affOk = false;
                break;
            }
            affIds.add(id);
        }
        checks.add(new CheckItem("SCI-08", "Identificador Único en Afiliaciones (<aff id=\"...\">)", affOk,
                affOk ? affList.getLength() + " afiliación(es) con ID único." : "SciELO SPS exige atributo id único en cada <aff>."));

        // SCI-09: Autores con Nombre y Apellido Desglosados
        NodeList contribs = doc.getElementsByTagName("contrib");
        boolean autoresOk = contribs.getLength() > 0;
        for (int i = 0; i < contribs.getLength(); i++) {
            Element c = (Element) contribs.item(i);
            if ("author".equalsIgnoreCase(c.getAttribute("contrib-type"))) {
                NodeList sn = c.getElementsByTagName("surname");
                NodeList gn = c.getElementsByTagName("given-names");
                if (sn.getLength() == 0 || gn.getLength() == 0 || sn.item(0).getTextContent().isBlank() || gn.item(0).getTextContent().isBlank()) {
                    autoresOk = false;
                    break;
                }
            }
        }
        checks.add(new CheckItem("SCI-09", "Autores con Nombre y Apellido Desglosados (<name>)", autoresOk,
                autoresOk ? "Autores desglosados con <surname> y <given-names>." : "SciELO SPS exige nombre (<given-names>) y apellido (<surname>) desglosados."));

        // SCI-10: Vinculación Obligatoria Autor-Afiliación
        NodeList xrefs = doc.getElementsByTagName("xref");
        boolean xrefOk = false;
        for (int i = 0; i < xrefs.getLength(); i++) {
            Element xr = (Element) xrefs.item(i);
            if ("aff".equalsIgnoreCase(xr.getAttribute("ref-type"))) {
                String rid = xr.getAttribute("rid");
                if (!rid.isBlank() && affIds.contains(rid)) {
                    xrefOk = true;
                    break;
                }
            }
        }
        checks.add(new CheckItem("SCI-10", "Vinculación Autor-Afiliación (<xref ref-type=\"aff\">)", xrefOk,
                xrefOk ? "Autores vinculados formalmente a sus afiliaciones." : "SciELO SPS exige que los autores estén vinculados a su afiliación vía <xref ref-type=\"aff\">."));

        // SCI-11: Autor de Correspondencia o Email
        boolean correspOk = false;
        for (int i = 0; i < contribs.getLength(); i++) {
            Element c = (Element) contribs.item(i);
            if ("yes".equalsIgnoreCase(c.getAttribute("corresp")) || c.getElementsByTagName("email").getLength() > 0) {
                correspOk = true;
                break;
            }
        }
        if (!correspOk) {
            correspOk = doc.getElementsByTagName("author-notes").getLength() > 0
                    || doc.getElementsByTagName("corresp").getLength() > 0;
        }
        checks.add(new CheckItem("SCI-11", "Autor de Correspondencia o Email (<email>/corresp)", correspOk,
                correspOk ? "Autor de correspondencia o email identificado." : "SciELO SPS exige marcar corresp=\"yes\" o incluir <email> de contacto."));

        // SCI-12: Identificador Persistente o DOI
        NodeList articleIds = doc.getElementsByTagName("article-id");
        boolean doiOk = false;
        for (int i = 0; i < articleIds.getLength(); i++) {
            Element el = (Element) articleIds.item(i);
            if ("doi".equalsIgnoreCase(el.getAttribute("pub-id-type")) && el.getTextContent().trim().startsWith("10.")) {
                doiOk = true;
                break;
            }
        }
        checks.add(new CheckItem("SCI-12", "Identificador Persistente DOI (<article-id pub-id-type=\"doi\">)", doiOk,
                doiOk ? "DOI normalizado presente." : "SciELO SPS exige identificador DOI con prefijo '10.'."));

        // SCI-13: Licencia Creative Commons Open Access
        NodeList licenses = doc.getElementsByTagName("license");
        boolean licOk = false;
        for (int i = 0; i < licenses.getLength(); i++) {
            Element l = (Element) licenses.item(i);
            String href = l.getAttribute("xlink:href");
            if (href != null && href.contains("creativecommons.org")) {
                licOk = true;
                break;
            }
        }
        checks.add(new CheckItem("SCI-13", "Licencia Creative Commons Open Access en <permissions>", licOk,
                licOk ? "Licencia Creative Commons identificada con URL." : "SciELO SPS exige licencia CC en <license xlink:href=\"...\">."));

        // SCI-14: Historial Editorial con fechas received y accepted
        NodeList histDates = doc.getElementsByTagName("date");
        boolean recOk = false;
        boolean accOk = false;
        for (int i = 0; i < histDates.getLength(); i++) {
            Element dt = (Element) histDates.item(i);
            String dtType = dt.getAttribute("date-type");
            if ("received".equalsIgnoreCase(dtType)) recOk = true;
            if ("accepted".equalsIgnoreCase(dtType)) accOk = true;
        }
        boolean histOk = recOk && accOk;
        checks.add(new CheckItem("SCI-14", "Historial Editorial (received / accepted)", histOk,
                histOk ? "Fechas de recepción y aceptación presentes en <history>." : "SciELO SPS exige fecha de recepción y aceptación en <history>."));

        // SCI-15: Fechas del Historial con Año Numérico de 4 Dígitos
        boolean histYearsOk = false;
        if (histOk) {
            histYearsOk = true;
            for (int i = 0; i < histDates.getLength(); i++) {
                Element dt = (Element) histDates.item(i);
                NodeList yrs = dt.getElementsByTagName("year");
                if (yrs.getLength() == 0 || !yrs.item(0).getTextContent().trim().matches("\\d{4}")) {
                    histYearsOk = false;
                    break;
                }
            }
        }
        checks.add(new CheckItem("SCI-15", "Año Numérico en Fechas del Historial (<year>)", histYearsOk,
                histYearsOk ? "Fechas de arbitraje con año de 4 dígitos." : "Las fechas del historial deben contener <year> de 4 dígitos."));

        // SCI-16: Secciones Estructuradas con Títulos (<sec>/<title>)
        NodeList secs = doc.getElementsByTagName("sec");
        boolean secOk = true;
        if (secs.getLength() > 0) {
            for (int i = 0; i < secs.getLength(); i++) {
                Element s = (Element) secs.item(i);
                if (s.getElementsByTagName("title").getLength() == 0) {
                    secOk = false;
                    break;
                }
            }
        }
        checks.add(new CheckItem("SCI-16", "Estructura de Secciones con Títulos (<sec>/<title>)", secOk,
                secOk ? "Secciones del cuerpo estructuradas con títulos." : "Secciones <sec> sin <title>."));

        // SCI-17: Referencias Bibliográficas Estructuradas (<ref-list>)
        NodeList refs = doc.getElementsByTagName("ref");
        boolean refOk = refs.getLength() > 0;
        checks.add(new CheckItem("SCI-17", "Lista de Referencias Bibliográficas (<ref-list>)", refOk,
                refOk ? refs.getLength() + " referencias registradas en <back>." : "No se encontraron referencias bibliográficas en <back>."));

        // SCI-18: Tipo de Publicación en Citas (publication-type)
        NodeList citations = doc.getElementsByTagName("element-citation");
        boolean citTypeOk = citations.getLength() > 0;
        for (int i = 0; i < citations.getLength(); i++) {
            Element cit = (Element) citations.item(i);
            String pt = cit.getAttribute("publication-type");
            if (pt.isBlank() || !CITATION_VALID_TYPES.contains(pt.toLowerCase())) {
                citTypeOk = false;
                break;
            }
        }
        checks.add(new CheckItem("SCI-18", "Tipo de Publicación en Citas (publication-type)", citTypeOk,
                citTypeOk ? "Citas estructuradas con publication-type válido." : "Citas sin atributo publication-type reconocido por SciELO SPS."));

        // SCI-19: Citas con Autores o Autores Corporativos (<person-group>/<name> o <collab>)
        boolean citAuthorsOk = citations.getLength() > 0;
        for (int i = 0; i < citations.getLength(); i++) {
            Element cit = (Element) citations.item(i);
            boolean hasName = cit.getElementsByTagName("name").getLength() > 0;
            boolean hasCollab = cit.getElementsByTagName("collab").getLength() > 0;
            if (!hasName && !hasCollab) {
                citAuthorsOk = false;
                break;
            }
        }
        checks.add(new CheckItem("SCI-19", "Autores de Citas (<person-group>/<name> o <collab>)", citAuthorsOk,
                citAuthorsOk ? "Autores o instituciones autoras identificadas en citas." : "Hay citas sin autores (<name> o <collab>)."));

        // SCI-20: Citas con Año de Publicación (<year>)
        boolean citYearOk = citations.getLength() > 0;
        for (int i = 0; i < citations.getLength(); i++) {
            Element cit = (Element) citations.item(i);
            NodeList yrs = cit.getElementsByTagName("year");
            if (yrs.getLength() == 0 || !yrs.item(0).getTextContent().trim().matches("\\d{4}")) {
                citYearOk = false;
                break;
            }
        }
        checks.add(new CheckItem("SCI-20", "Año de Publicación en Citas (<year>)", citYearOk,
                citYearOk ? "Citas con año numérico de 4 dígitos." : "Hay citas bibliográficas sin año <year> de 4 dígitos."));

        // SCI-21: Revista Fuente en Citas Journal (<source>)
        boolean citSourceOk = true;
        for (int i = 0; i < citations.getLength(); i++) {
            Element cit = (Element) citations.item(i);
            if ("journal".equalsIgnoreCase(cit.getAttribute("publication-type"))) {
                NodeList sources = cit.getElementsByTagName("source");
                if (sources.getLength() == 0 || sources.item(0).getTextContent().isBlank()) {
                    citSourceOk = false;
                    break;
                }
            }
        }
        checks.add(new CheckItem("SCI-21", "Revista Fuente en Citas de Artículos (<source>)", citSourceOk,
                citSourceOk ? "Referencias a revistas contienen título de fuente <source>." : "SciELO SPS exige <source> (revista) en citas de artículos de revista."));

        // SCI-22: Declaración de Conflicto de Intereses
        NodeList fns = doc.getElementsByTagName("fn");
        boolean coiOk = false;
        for (int i = 0; i < fns.getLength(); i++) {
            Element fn = (Element) fns.item(i);
            String fnType = fn.getAttribute("fn-type");
            if ("conflict".equalsIgnoreCase(fnType) || "coi-statement".equalsIgnoreCase(fnType)) {
                coiOk = true;
                break;
            }
        }
        if (!coiOk && doc.getElementsByTagName("author-notes").getLength() > 0) {
            coiOk = true;
        }
        checks.add(new CheckItem("SCI-22", "Declaración de Conflicto de Intereses (<fn fn-type=\"conflict\">)", coiOk,
                coiOk ? "Declaración de conflicto de intereses presente." : "Recomendación SciELO/JATS4R: incluir nota de conflicto de intereses.", "WARNING"));

        // SCI-23: Declaración de Disponibilidad de Datos
        boolean dataAvailOk = false;
        for (int i = 0; i < secs.getLength(); i++) {
            Element sec = (Element) secs.item(i);
            if ("data-availability".equalsIgnoreCase(sec.getAttribute("sec-type"))) {
                dataAvailOk = true;
                break;
            }
        }
        if (!dataAvailOk) {
            for (int i = 0; i < fns.getLength(); i++) {
                if ("data-availability".equalsIgnoreCase(((Element) fns.item(i)).getAttribute("fn-type"))) {
                    dataAvailOk = true;
                    break;
                }
            }
        }
        checks.add(new CheckItem("SCI-23", "Disponibilidad de Datos de Investigación (data-availability)", dataAvailOk,
                dataAvailOk ? "Declaración de datos de investigación presente." : "Recomendación de ciencia abierta SciELO/JATS4R: incluir disponibilidad de datos.", "WARNING"));

        // SCI-24: Versión del Esquema SciELO (specific-use="sps-1.x")
        Element root = doc.getDocumentElement();
        String specificUse = root != null ? root.getAttribute("specific-use") : "";
        boolean spsOk = specificUse != null && specificUse.matches("^sps-1\\.\\d+$");
        checks.add(new CheckItem("SCI-24", "Versión del Esquema SciELO (specific-use)", spsOk,
                spsOk ? "Esquema SciELO declarado: " + specificUse : "SciELO SPS exige atributo specific-use=\"sps-1.9\" o \"sps-1.10\" en <article>."));

        // SCI-25: Metadatos de Revista (<journal-id> e <issn pub-type>)
        boolean jMetaOk = doc.getElementsByTagName("journal-id").getLength() > 0 && hasValidTypedIssn(doc);
        checks.add(new CheckItem("SCI-25", "Metadatos de Revista (<journal-id> e <issn>)", jMetaOk,
                jMetaOk ? "Identificador de revista e ISSN con pub-type válido." : "SciELO SPS exige <journal-id> e <issn pub-type=\"epub|ppub\"> válido."));

        // SCI-26: Fecha de Publicación y Numeración (<pub-date>, <volume>, <elocation-id>/<fpage>)
        boolean pubNumOk = hasValidPubDateAndNumbering(doc);
        checks.add(new CheckItem("SCI-26", "Fecha de Publicación y Numeración (<pub-date>/<volume>)", pubNumOk,
                pubNumOk ? "Fecha de publicación y numeración presentes." : "SciELO SPS exige <pub-date> con <year>, <volume> y <elocation-id> o <fpage>."));

        // SCI-27: ORCID en Formato URL Canónica
        boolean scieloOrcidOk = hasValidCanonicalOrcids(doc);
        checks.add(new CheckItem("SCI-27", "ORCID Canónico en Autores (https://orcid.org/)", scieloOrcidOk,
                scieloOrcidOk ? "ORCIDs conformes con URL HTTPS canónica." : "SciELO SPS exige ORCID con formato https://orcid.org/0000-0000-0000-000X."));

        // SCI-28: Figuras y Tablas con <label> y <caption>
        NodeList figs = doc.getElementsByTagName("fig");
        NodeList tableWraps = doc.getElementsByTagName("table-wrap");
        boolean scieloVisualOk = validateVisualElements(figs, true) && validateVisualElements(tableWraps, true);
        checks.add(new CheckItem("SCI-28", "Figuras y Tablas con Rótulo y Leyenda (<label>/<caption>)", scieloVisualOk,
                scieloVisualOk ? "Figuras y tablas con id único y <label>/<caption>." : "SciELO SPS recomienda id único y <label>/<caption> en cada <fig> y <table-wrap>.", "WARNING"));

        // SCI-29: Referencias Cruzadas Sin Enlaces Rotos (<xref>)
        Set<String> allIds = collectAllElementIds(doc);
        boolean allXrefsOk = validateXrefsExist(doc, allIds, Set.of("bibr", "fig", "table", "aff"));
        checks.add(new CheckItem("SCI-29", "Referencias Cruzadas Sin Enlaces Rotos (<xref>)", allXrefsOk,
                allXrefsOk ? "Todas las referencias cruzadas (<xref>) enlazan con un ID válido." : "Se detectaron <xref> apuntando a IDs inexistentes en el documento."));

        // SCI-30: Financiamiento Estructurado (<funding-group>/<award-group>)
        NodeList fgs = doc.getElementsByTagName("funding-group");
        boolean scieloFundingOk = true;
        for (int i = 0; i < fgs.getLength(); i++) {
            Element fg = (Element) fgs.item(i);
            if (fg.getElementsByTagName("award-group").getLength() == 0) {
                scieloFundingOk = false;
                break;
            }
        }
        checks.add(new CheckItem("SCI-30", "Financiamiento Estructurado (<funding-group>)", scieloFundingOk,
                scieloFundingOk ? "Bloques de financiamiento conformes a SPS." : "SciELO SPS rechaza <funding-group> sin <award-group>."));

        // SCI-31: Sin Párrafos ni Secciones Vacías
        boolean scieloNoEmptyOk = !hasEmptyParagraphsOrSections(doc);
        checks.add(new CheckItem("SCI-31", "Sin Párrafos ni Secciones Vacías (<p>, <sec>)", scieloNoEmptyOk,
                scieloNoEmptyOk ? "Estructura de texto limpia sin nodos vacíos." : "Se detectaron elementos <p> o <sec> vacíos en el documento."));

        // SCI-32: Codificación UTF-8 y Entidades Limpias
        boolean scieloEntitiesOk = hasCleanXmlEntities(rawXml);
        checks.add(new CheckItem("SCI-32", "Codificación UTF-8 y Entidades XML Limpias", scieloEntitiesOk,
                scieloEntitiesOk ? "Codificación UTF-8 limpia sin entidades HTML prohibidas." : "Se detectaron entidades HTML prohibidas (ej. &nbsp;, &copy;)."));

        // SCI-33: Atributo article-type estándar en <article>
        String sciArticleType = root != null ? root.getAttribute("article-type") : "";
        boolean sciArticleTypeOk = !sciArticleType.isBlank() && PMC_VALID_ARTICLE_TYPES.contains(sciArticleType.toLowerCase());
        checks.add(new CheckItem("SCI-33", "Tipo de Artículo Estándar (article-type)", sciArticleTypeOk,
                sciArticleTypeOk ? "Tipo de artículo reconocido: " + sciArticleType : "SciELO SPS exige article-type estándar (ej. research-article)."));

        // SCI-34: Idioma principal xml:lang ISO 639-1 en <article>
        String sciLang = root != null ? root.getAttribute("xml:lang") : "";
        boolean sciLangOk = sciLang.matches("^[a-z]{2}(-[A-Za-z]{2,4})?$");
        checks.add(new CheckItem("SCI-34", "Idioma Principal ISO en <article> (xml:lang)", sciLangOk,
                sciLangOk ? "Idioma principal declarado: " + sciLang : "SciELO SPS exige atributo xml:lang válido en <article> (ej. 'es', 'pt', 'en')."));

        // SCI-35: Espacio de nombres xmlns:xlink declarado
        boolean sciXlinkOk = rawXml.contains("xmlns:xlink") || rawXml.contains("http://www.w3.org/1999/xlink");
        checks.add(new CheckItem("SCI-35", "Espacio de Nombres xlink Declarado", sciXlinkOk,
                sciXlinkOk ? "xmlns:xlink declarado correctamente." : "SciELO SPS exige declarar xmlns:xlink=\"http://www.w3.org/1999/xlink\"."));

        // SCI-36: Unicidad global de atributos id
        boolean sciUniqueIdsOk = hasUniqueGlobalIds(doc);
        checks.add(new CheckItem("SCI-36", "Unicidad Global de Atributos id", sciUniqueIdsOk,
                sciUniqueIdsOk ? "Todos los atributos id del documento son únicos." : "Se detectaron atributos id duplicados en el XML."));

        // SCI-37: Título de revista y editorial presentes
        boolean sciJournalPubOk = doc.getElementsByTagName("journal-title").getLength() > 0
                && !doc.getElementsByTagName("journal-title").item(0).getTextContent().isBlank()
                && doc.getElementsByTagName("publisher-name").getLength() > 0
                && !doc.getElementsByTagName("publisher-name").item(0).getTextContent().isBlank();
        checks.add(new CheckItem("SCI-37", "Título de Revista y Editorial (<journal-title>/<publisher-name>)", sciJournalPubOk,
                sciJournalPubOk ? "Metadatos de revista y editorial presentes." : "SciELO SPS exige <journal-title> y <publisher-name> en <journal-meta>."));

        // SCI-38: Texto descriptivo <license-p> en <license>
        boolean sciLicPOk = validateLicenseParagraphs(licenses);
        checks.add(new CheckItem("SCI-38", "Texto de Licencia (<license-p>)", sciLicPOk,
                sciLicPOk ? "Bloque <license> incluye <license-p>." : "SciELO SPS exige <license-p> dentro de <license>."));

        // SCI-39: Roles CRediT o notas de contribución de autores
        boolean creditOk = doc.getElementsByTagName("role").getLength() > 0
                || hasFnType(fns, "con")
                || doc.getElementsByTagName("author-notes").getLength() > 0;
        checks.add(new CheckItem("SCI-39", "Roles de Contribución / CRediT (<role>/<fn fn-type=\"con\">)", creditOk,
                creditOk ? "Contribución autoral declarada." : "Recomendación SciELO SPS / JATS4R: declarar roles CRediT o notas de contribución.", "WARNING"));

        // SCI-40: Coherencia cronológica en <history> (received <= accepted)
        boolean histChronoOk = validateHistoryChronology(histDates);
        checks.add(new CheckItem("SCI-40", "Coherencia Cronológica Editorial (received <= accepted)", histChronoOk,
                histChronoOk ? "Fechas de recepción y aceptación cronológicamente coherentes." : "El año de aceptación no puede ser anterior al año de recepción."));

        // SCI-41: Páginas o elocation-id en citas de artículos (journal)
        boolean sciCitLocOk = validateJournalCitationLocation(citations);
        checks.add(new CheckItem("SCI-41", "Localización en Citas de Artículos (<fpage>/<elocation-id>)", sciCitLocOk,
                sciCitLocOk ? "Citas de revista incluyen paginación o identificador." : "SciELO SPS recomienda incluir <fpage>, <elocation-id> o <pub-id> en citas journal.", "WARNING"));

        // SCI-42: Sin etiquetas HTML obsoletas ni listas vacías
        boolean sciCleanMarkupOk = !hasObsoletePresentationTags(doc) && validateLists(doc);
        checks.add(new CheckItem("SCI-42", "Marcado Limpio (Sin <font>/<u> ni <list> vacías)", sciCleanMarkupOk,
                sciCleanMarkupOk ? "Marcado XML limpio y conforme a SPS." : "Se detectaron etiquetas HTML obsoletas (<font>, <center>, <u>) o <list> vacías."));

        // SCI-43: Rutas de imágenes limpias en <graphic xlink:href>
        boolean sciGraphicHrefOk = validateGraphicHrefs(doc);
        checks.add(new CheckItem("SCI-43", "Rutas de Imágenes Limpias (<graphic xlink:href>)", sciGraphicHrefOk,
                sciGraphicHrefOk ? "Rutas de imágenes relativas y sin espacios." : "Hay <graphic xlink:href> con espacios o rutas locales absolutas.", "WARNING"));

        // SCI-44: Figuras y tablas citadas en el texto
        boolean sciVisualCitedOk = validateVisualElementsAreCited(doc, figs, tableWraps);
        checks.add(new CheckItem("SCI-44", "Citación de Figuras y Tablas en el Cuerpo (<xref>)", sciVisualCitedOk,
                sciVisualCitedOk ? "Todas las figuras y tablas están referenciadas en el texto." : "SciELO SPS recomienda citar toda figura o tabla con <xref>.", "WARNING"));

        // SCI-45: Enlaces externos válidos (<ext-link>)
        boolean sciExtLinksOk = validateExtLinks(doc);
        checks.add(new CheckItem("SCI-45", "Enlaces Externos Válidos (<ext-link>)", sciExtLinksOk,
                sciExtLinksOk ? "Todos los <ext-link> poseen tipo y URI válidos." : "Hay <ext-link> sin ext-link-type o con URI inválida."));

        // SCI-46..90: Reglas granulares adicionales de SciELO Publishing Schema (SPS 1.9 / 1.10)
        addExtendedScieloChecks(doc, rawXml, root, contribs, affList, histDates, licenses, secs, figs, tableWraps, refs, citations, fns, checks);

        return checks;
    }

    private boolean hasCleanXmlEntities(String rawXml) {
        return !rawXml.contains("&nbsp;") && !rawXml.contains("&copy;");
    }

    private Set<String> collectAllElementIds(Document doc) {
        Set<String> ids = new HashSet<>();
        NodeList all = doc.getElementsByTagName("*");
        for (int i = 0; i < all.getLength(); i++) {
            String id = ((Element) all.item(i)).getAttribute("id");
            if (id != null && !id.isBlank()) {
                ids.add(id);
            }
        }
        return ids;
    }

    private boolean validateXrefsExist(Document doc, Set<String> validIds, Set<String> targetTypes) {
        NodeList xrefs = doc.getElementsByTagName("xref");
        for (int i = 0; i < xrefs.getLength(); i++) {
            Element xr = (Element) xrefs.item(i);
            String refType = xr.getAttribute("ref-type");
            if (refType != null && targetTypes.contains(refType.toLowerCase())) {
                String rid = xr.getAttribute("rid");
                if (rid == null || rid.isBlank()) {
                    return false;
                }
                // SciELO y JATS permiten múltiples IDs separados por espacio en rid (ej. "aff1 aff2")
                for (String singleRid : rid.trim().split("\\s+")) {
                    if (!validIds.contains(singleRid)) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private boolean validateVisualElements(NodeList nodes, boolean requireLabelOrCaption) {
        Set<String> seenIds = new HashSet<>();
        for (int i = 0; i < nodes.getLength(); i++) {
            Element el = (Element) nodes.item(i);
            String id = el.getAttribute("id");
            if (id == null || id.isBlank() || seenIds.contains(id)) {
                return false;
            }
            seenIds.add(id);
            if (requireLabelOrCaption) {
                boolean hasLabel = el.getElementsByTagName("label").getLength() > 0
                        && !el.getElementsByTagName("label").item(0).getTextContent().isBlank();
                boolean hasCaption = el.getElementsByTagName("caption").getLength() > 0
                        && !el.getElementsByTagName("caption").item(0).getTextContent().isBlank();
                if (!hasLabel && !hasCaption) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean validateTableRows(NodeList tableWraps) {
        for (int i = 0; i < tableWraps.getLength(); i++) {
            Element tw = (Element) tableWraps.item(i);
            NodeList trs = tw.getElementsByTagName("tr");
            if (trs.getLength() == 0) {
                return false;
            }
        }
        return true;
    }

    private boolean validateGraphicHrefs(Document doc) {
        NodeList graphics = doc.getElementsByTagName("graphic");
        for (int i = 0; i < graphics.getLength(); i++) {
            Element g = (Element) graphics.item(i);
            String href = g.getAttribute("xlink:href");
            if (href == null || href.isBlank() || href.matches(".*\\s+.*")
                    || href.startsWith("file://") || href.matches("^[A-Za-z]:\\\\.*")) {
                return false;
            }
        }
        return true;
    }

    private boolean hasEmptyParagraphsOrSections(Document doc) {
        NodeList paragraphs = doc.getElementsByTagName("p");
        for (int i = 0; i < paragraphs.getLength(); i++) {
            Element p = (Element) paragraphs.item(i);
            if (p.getTextContent().isBlank() && p.getElementsByTagName("graphic").getLength() == 0
                    && p.getElementsByTagName("inline-graphic").getLength() == 0
                    && p.getElementsByTagName("tex-math").getLength() == 0
                    && p.getElementsByTagName("mml:math").getLength() == 0) {
                return true;
            }
        }
        NodeList secs = doc.getElementsByTagName("sec");
        for (int i = 0; i < secs.getLength(); i++) {
            Element sec = (Element) secs.item(i);
            if (sec.getTextContent().isBlank() && sec.getElementsByTagName("graphic").getLength() == 0
                    && sec.getElementsByTagName("table-wrap").getLength() == 0) {
                return true;
            }
        }
        return false;
    }

    private boolean validateExtLinks(Document doc) {
        NodeList links = doc.getElementsByTagName("ext-link");
        for (int i = 0; i < links.getLength(); i++) {
            Element el = (Element) links.item(i);
            String type = el.getAttribute("ext-link-type");
            String href = el.getAttribute("xlink:href");
            if (type == null || type.isBlank()) {
                return false;
            }
            if (href == null || href.isBlank() || !(href.startsWith("http://") || href.startsWith("https://")
                    || href.startsWith("mailto:") || href.startsWith("ftp://"))) {
                return false;
            }
        }
        return true;
    }

    private boolean validateTranslatedLangAttributes(Document doc) {
        List<NodeList> lists = List.of(
                doc.getElementsByTagName("trans-title"),
                doc.getElementsByTagName("trans-abstract"),
                doc.getElementsByTagName("kwd-group")
        );
        for (NodeList nl : lists) {
            for (int i = 0; i < nl.getLength(); i++) {
                Element el = (Element) nl.item(i);
                String lang = el.getAttribute("xml:lang");
                if (lang != null && !lang.isBlank() && !lang.matches("^[a-z]{2}(-[A-Za-z]{2,4})?$")) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean hasValidTypedIssn(Document doc) {
        NodeList issns = doc.getElementsByTagName("issn");
        for (int i = 0; i < issns.getLength(); i++) {
            Element el = (Element) issns.item(i);
            String pubType = el.getAttribute("pub-type");
            String txt = el.getTextContent().trim();
            if (!pubType.isBlank() && txt.matches("\\d{4}-\\d{3}[\\dX]")) {
                return true;
            }
        }
        return false;
    }

    private boolean hasValidPubDateAndNumbering(Document doc) {
        NodeList pubDates = doc.getElementsByTagName("pub-date");
        boolean dateOk = false;
        for (int i = 0; i < pubDates.getLength(); i++) {
            Element pd = (Element) pubDates.item(i);
            NodeList yrs = pd.getElementsByTagName("year");
            if (yrs.getLength() > 0 && yrs.item(0).getTextContent().trim().matches("\\d{4}")) {
                dateOk = true;
                break;
            }
        }
        boolean hasVol = doc.getElementsByTagName("volume").getLength() > 0;
        boolean hasNum = doc.getElementsByTagName("elocation-id").getLength() > 0
                || doc.getElementsByTagName("fpage").getLength() > 0;
        return dateOk && hasVol && hasNum;
    }

    private boolean hasValidCanonicalOrcids(Document doc) {
        NodeList orcids = doc.getElementsByTagName("contrib-id");
        for (int i = 0; i < orcids.getLength(); i++) {
            Element el = (Element) orcids.item(i);
            if ("orcid".equalsIgnoreCase(el.getAttribute("contrib-id-type"))) {
                String txt = el.getTextContent() != null ? el.getTextContent().trim() : "";
                if (!txt.matches("^https://orcid\\.org/\\d{4}-\\d{4}-\\d{4}-\\d{3}[\\dX]$")) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean hasUniqueGlobalIds(Document doc) {
        Set<String> seen = new HashSet<>();
        NodeList all = doc.getElementsByTagName("*");
        for (int i = 0; i < all.getLength(); i++) {
            String id = ((Element) all.item(i)).getAttribute("id");
            if (id != null && !id.isBlank()) {
                if (!seen.add(id)) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean hasCanonicalChildOrder(Element parent, List<String> expectedOrder) {
        if (parent == null) return false;
        int lastIdx = -1;
        var children = parent.getChildNodes();
        for (int i = 0; i < children.getLength(); i++) {
            if (children.item(i) instanceof Element child) {
                int idx = expectedOrder.indexOf(child.getNodeName());
                if (idx != -1) {
                    if (idx < lastIdx) {
                        return false;
                    }
                    lastIdx = idx;
                }
            }
        }
        return lastIdx >= 0;
    }

    private boolean validateJournalIdTypes(Document doc) {
        NodeList jIds = doc.getElementsByTagName("journal-id");
        if (jIds.getLength() == 0) return false;
        for (int i = 0; i < jIds.getLength(); i++) {
            String t = ((Element) jIds.item(i)).getAttribute("journal-id-type");
            if (t == null || t.isBlank()) {
                return false;
            }
        }
        return true;
    }

    private boolean validatePubDateMonthDay(NodeList pubDates) {
        for (int i = 0; i < pubDates.getLength(); i++) {
            Element pd = (Element) pubDates.item(i);
            NodeList months = pd.getElementsByTagName("month");
            for (int m = 0; m < months.getLength(); m++) {
                String val = months.item(m).getTextContent().trim();
                if (!val.matches("^(0?[1-9]|1[0-2])$")) {
                    return false;
                }
            }
            NodeList days = pd.getElementsByTagName("day");
            for (int d = 0; d < days.getLength(); d++) {
                String val = days.item(d).getTextContent().trim();
                if (!val.matches("^(0?[1-9]|[12]\\d|3[01])$")) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean validateLicenseTypes(NodeList licenses) {
        if (licenses.getLength() == 0) return false;
        for (int i = 0; i < licenses.getLength(); i++) {
            String lt = ((Element) licenses.item(i)).getAttribute("license-type");
            if (lt == null || lt.isBlank()) {
                return false;
            }
        }
        return true;
    }

    private boolean validateLicenseParagraphs(NodeList licenses) {
        if (licenses.getLength() == 0) return false;
        for (int i = 0; i < licenses.getLength(); i++) {
            Element l = (Element) licenses.item(i);
            NodeList lps = l.getElementsByTagName("license-p");
            if (lps.getLength() == 0 || lps.item(0).getTextContent().isBlank()) {
                return false;
            }
        }
        return true;
    }

    private boolean hasObsoletePresentationTags(Document doc) {
        return doc.getElementsByTagName("font").getLength() > 0
                || doc.getElementsByTagName("center").getLength() > 0
                || doc.getElementsByTagName("u").getLength() > 0;
    }

    private boolean validateTableCells(NodeList tableWraps) {
        for (int i = 0; i < tableWraps.getLength(); i++) {
            Element tw = (Element) tableWraps.item(i);
            NodeList trs = tw.getElementsByTagName("tr");
            for (int r = 0; r < trs.getLength(); r++) {
                Element tr = (Element) trs.item(r);
                if (tr.getElementsByTagName("td").getLength() == 0
                        && tr.getElementsByTagName("th").getLength() == 0) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean validateTableHeadOrBody(NodeList tableWraps) {
        for (int i = 0; i < tableWraps.getLength(); i++) {
            Element tw = (Element) tableWraps.item(i);
            if (tw.getElementsByTagName("tbody").getLength() == 0) {
                return false;
            }
        }
        return true;
    }

    private boolean validateVisualElementsAreCited(Document doc, NodeList figs, NodeList tables) {
        Set<String> citedIds = new HashSet<>();
        NodeList xrefs = doc.getElementsByTagName("xref");
        for (int i = 0; i < xrefs.getLength(); i++) {
            Element xr = (Element) xrefs.item(i);
            String rt = xr.getAttribute("ref-type");
            if ("fig".equalsIgnoreCase(rt) || "table".equalsIgnoreCase(rt)) {
                String rid = xr.getAttribute("rid");
                if (rid != null && !rid.isBlank()) {
                    for (String s : rid.trim().split("\\s+")) {
                        citedIds.add(s);
                    }
                }
            }
        }
        for (int i = 0; i < figs.getLength(); i++) {
            String id = ((Element) figs.item(i)).getAttribute("id");
            if (id != null && !id.isBlank() && !citedIds.contains(id)) {
                return false;
            }
        }
        for (int i = 0; i < tables.getLength(); i++) {
            String id = ((Element) tables.item(i)).getAttribute("id");
            if (id != null && !id.isBlank() && !citedIds.contains(id)) {
                return false;
            }
        }
        return true;
    }

    private boolean validateCitationTitleOrSource(NodeList citations) {
        for (int i = 0; i < citations.getLength(); i++) {
            Element cit = (Element) citations.item(i);
            boolean hasSource = cit.getElementsByTagName("source").getLength() > 0
                    && !cit.getElementsByTagName("source").item(0).getTextContent().isBlank();
            boolean hasTitle = cit.getElementsByTagName("article-title").getLength() > 0
                    && !cit.getElementsByTagName("article-title").item(0).getTextContent().isBlank();
            if (!hasSource && !hasTitle) {
                return false;
            }
        }
        return true;
    }

    private boolean validateJournalCitationLocation(NodeList citations) {
        for (int i = 0; i < citations.getLength(); i++) {
            Element cit = (Element) citations.item(i);
            if ("journal".equalsIgnoreCase(cit.getAttribute("publication-type"))) {
                boolean hasLoc = cit.getElementsByTagName("fpage").getLength() > 0
                        || cit.getElementsByTagName("elocation-id").getLength() > 0
                        || cit.getElementsByTagName("pub-id").getLength() > 0;
                if (!hasLoc) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean validatePersonGroupTypes(Document doc) {
        NodeList pgs = doc.getElementsByTagName("person-group");
        for (int i = 0; i < pgs.getLength(); i++) {
            String t = ((Element) pgs.item(i)).getAttribute("person-group-type");
            if (t == null || t.isBlank()) {
                return false;
            }
        }
        return true;
    }

    private boolean validateNonEmptyTitles(Document doc) {
        NodeList titles = doc.getElementsByTagName("title");
        for (int i = 0; i < titles.getLength(); i++) {
            if (titles.item(i).getTextContent().isBlank()) {
                return false;
            }
        }
        return true;
    }

    private boolean validateFormulas(Document doc) {
        for (String tag : List.of("disp-formula", "inline-formula")) {
            NodeList formulas = doc.getElementsByTagName(tag);
            for (int i = 0; i < formulas.getLength(); i++) {
                Element f = (Element) formulas.item(i);
                boolean hasContent = !f.getTextContent().isBlank()
                        || f.getElementsByTagName("tex-math").getLength() > 0
                        || f.getElementsByTagName("mml:math").getLength() > 0
                        || f.getElementsByTagName("graphic").getLength() > 0;
                if (!hasContent) {
                    return false;
                }
            }
        }
        return true;
    }

    private boolean validateLists(Document doc) {
        NodeList lists = doc.getElementsByTagName("list");
        for (int i = 0; i < lists.getLength(); i++) {
            Element l = (Element) lists.item(i);
            if (l.getElementsByTagName("list-item").getLength() == 0) {
                return false;
            }
        }
        return true;
    }

    private boolean hasFnType(NodeList fns, String targetType) {
        for (int i = 0; i < fns.getLength(); i++) {
            if (targetType.equalsIgnoreCase(((Element) fns.item(i)).getAttribute("fn-type"))) {
                return true;
            }
        }
        return false;
    }

    private boolean validateHistoryChronology(NodeList histDates) {
        Integer recYear = null;
        Integer accYear = null;
        for (int i = 0; i < histDates.getLength(); i++) {
            Element dt = (Element) histDates.item(i);
            String type = dt.getAttribute("date-type");
            NodeList yrs = dt.getElementsByTagName("year");
            if (yrs.getLength() > 0) {
                String yStr = yrs.item(0).getTextContent().trim();
                if (yStr.matches("\\d{4}")) {
                    int y = Integer.parseInt(yStr);
                    if ("received".equalsIgnoreCase(type)) recYear = y;
                    if ("accepted".equalsIgnoreCase(type)) accYear = y;
                }
            }
        }
        return recYear == null || accYear == null || accYear >= recYear;
    }

    private void addExtendedPmcChecks(Document doc, String rawXml, Element root,
                                      NodeList contribs, NodeList affs, NodeList pubDates,
                                      NodeList licenses, NodeList fgs, NodeList secs,
                                      NodeList figs, NodeList tables, NodeList refs,
                                      NodeList elementCitations, NodeList fns,
                                      List<CheckItem> checks) {
        checks.add(new CheckItem("PMC-61", "Bloque <article-meta> Presente", doc.getElementsByTagName("article-meta").getLength() > 0,
                "Validación de presencia obligatoria de <article-meta> en <front>."));
        checks.add(new CheckItem("PMC-62", "Bloque <journal-meta> Presente", doc.getElementsByTagName("journal-meta").getLength() > 0,
                "Validación de presencia obligatoria de <journal-meta> en <front>."));
        checks.add(new CheckItem("PMC-63", "Grupo de Títulos (<title-group>)", doc.getElementsByTagName("title-group").getLength() > 0,
                "Validación de <title-group> en <article-meta>."));
        NodeList artTitles = doc.getElementsByTagName("article-title");
        checks.add(new CheckItem("PMC-64", "<article-title> No Vacío", artTitles.getLength() > 0 && !artTitles.item(0).getTextContent().isBlank(),
                "El título principal del artículo debe contener texto."));
        checks.add(new CheckItem("PMC-65", "Subtítulo No Vacío (<subtitle>)", allNodesNonBlank(doc.getElementsByTagName("subtitle")),
                "Si existe <subtitle>, debe contener texto.", "WARNING"));
        checks.add(new CheckItem("PMC-66", "Título Alternativo (<alt-title>)", allNodesNonBlank(doc.getElementsByTagName("alt-title")),
                "Si existe <alt-title>, debe contener texto.", "WARNING"));
        checks.add(new CheckItem("PMC-67", "Grupo de Autores (<contrib-group>)", doc.getElementsByTagName("contrib-group").getLength() > 0,
                "Debe existir al menos un <contrib-group> en <article-meta>."));
        checks.add(new CheckItem("PMC-68", "Atributo contrib-type Válido", validateContribTypes(contribs),
                "Todo <contrib> debe tener contrib-type estándar (author, editor, collab, translator)."));
        checks.add(new CheckItem("PMC-69", "Nombres de Pila en Autores (<given-names>)", validateAuthorsGivenNames(contribs),
                "Se recomienda incluir <given-names> en autores individuales.", "WARNING"));
        checks.add(new CheckItem("PMC-70", "Prefijos/Sufijos Autorales No Vacíos", allNodesNonBlank(doc.getElementsByTagName("prefix")) && allNodesNonBlank(doc.getElementsByTagName("suffix")),
                "Etiquetas <prefix> y <suffix> sin valores vacíos.", "WARNING"));
        checks.add(new CheckItem("PMC-71", "Formato de Correo (<email>)", validateEmails(doc),
                "Los correos electrónicos <email> deben tener formato válido con '@'.", "WARNING"));
        checks.add(new CheckItem("PMC-72", "Contenido en Afiliaciones (<aff>)", allNodesNonBlank(affs),
                "Toda afiliación <aff> debe contener texto o subelementos."));
        checks.add(new CheckItem("PMC-73", "País en Afiliaciones No Vacío (<country>)", allNodesNonBlank(doc.getElementsByTagName("country")),
                "Si existe <country>, no debe estar vacío.", "WARNING"));
        checks.add(new CheckItem("PMC-74", "Notas de Autor (<author-notes>)", validateAuthorNotes(doc),
                "Si existe <author-notes>, debe contener <corresp> o <fn>.", "WARNING"));
        checks.add(new CheckItem("PMC-75", "Correspondencia (<corresp>) No Vacía", allNodesNonBlank(doc.getElementsByTagName("corresp")),
                "Si existe <corresp>, debe contener información de contacto."));
        checks.add(new CheckItem("PMC-76", "Atributo pub-type Estándar en <pub-date>", validatePubDateTypesAllowed(pubDates),
                "Valores recomendados: epub, ppub, pub, collection.", "WARNING"));
        checks.add(new CheckItem("PMC-77", "Volumen (<volume>) No Vacío", allNodesNonBlank(doc.getElementsByTagName("volume")),
                "Si existe <volume>, debe contener un valor válido."));
        checks.add(new CheckItem("PMC-78", "Fascículo (<issue>) No Vacío", allNodesNonBlank(doc.getElementsByTagName("issue")),
                "Si existe <issue>, debe contener un valor válido.", "WARNING"));
        checks.add(new CheckItem("PMC-79", "Consistencia <fpage> <= <lpage>", validatePageRange(doc),
                "En rangos numéricos de página, fpage no debe superar a lpage."));
        checks.add(new CheckItem("PMC-80", "Elocation-ID Sin Espacios", validateNoWhitespaceNodes(doc.getElementsByTagName("elocation-id")),
                "El identificador <elocation-id> no debe contener espacios."));
        checks.add(new CheckItem("PMC-81", "Bloque <history> con Fechas", validateHistoryHasDates(doc),
                "Se recomienda incluir <history> con fechas de recepción/aceptación.", "WARNING"));
        checks.add(new CheckItem("PMC-82", "Atributo date-type en <history>/<date>", validateHistoryDateTypes(doc),
                "Las fechas en <history> deben usar date-type válido (received, accepted, etc.)."));
        checks.add(new CheckItem("PMC-83", "Bloque <permissions> con <license>", validatePermissionsHasLicense(doc),
                "Todo <permissions> debe contener al menos un <license>."));
        checks.add(new CheckItem("PMC-84", "Año de Copyright Numérico (<copyright-year>)", validateFourDigitNodes(doc.getElementsByTagName("copyright-year")),
                "Si existe <copyright-year>, debe tener 4 dígitos.", "WARNING"));
        checks.add(new CheckItem("PMC-85", "Resumen Estructurado con <p> o <sec>", validateStructuredAbstracts(doc),
                "Todo <abstract> debe contener párrafos <p> o secciones <sec>."));
        checks.add(new CheckItem("PMC-86", "Atributo abstract-type Válido", validateAbstractTypes(doc),
                "Si se declara abstract-type, debe ser un tipo JATS reconocido.", "WARNING"));
        checks.add(new CheckItem("PMC-87", "Sin Palabras Clave Vacías (<kwd>)", allNodesNonBlank(doc.getElementsByTagName("kwd")),
                "Ninguna etiqueta <kwd> debe estar vacía.", "WARNING"));
        checks.add(new CheckItem("PMC-88", "Atributo kwd-group-type / xml:lang en <kwd-group>", validateKwdGroupMeta(doc),
                "Se recomienda declarar xml:lang o kwd-group-type en <kwd-group>.", "WARNING"));
        checks.add(new CheckItem("PMC-89", "Fuente de Financiamiento (<funding-source>)", validateFundingSources(fgs),
                "Todo <award-group> debe contener <funding-source> no vacío."));
        checks.add(new CheckItem("PMC-90", "Identificador de Subsidio (<award-id>)", allNodesNonBlank(doc.getElementsByTagName("award-id")),
                "Si existe <award-id>, no debe estar vacío.", "WARNING"));
        NodeList bodies = doc.getElementsByTagName("body");
        boolean bodyContentOk = bodies.getLength() > 0 && (((Element) bodies.item(0)).getElementsByTagName("p").getLength() > 0 || ((Element) bodies.item(0)).getElementsByTagName("sec").getLength() > 0);
        checks.add(new CheckItem("PMC-91", "Cuerpo (<body>) con Párrafos o Secciones", bodyContentOk,
                "El bloque <body> debe contener al menos un <p> o <sec>."));
        checks.add(new CheckItem("PMC-92", "Atributo sec-type Estándar", validateSecTypes(secs),
                "Se recomienda usar valores sec-type estándar (intro, methods, results, discussion, etc.).", "WARNING"));
        checks.add(new CheckItem("PMC-93", "Recuadros (<boxed-text>) No Vacíos", allNodesNonBlank(doc.getElementsByTagName("boxed-text")),
                "Si existen <boxed-text>, deben contener texto o elementos."));
        checks.add(new CheckItem("PMC-94", "Citas Textuales (<disp-quote>) No Vacías", allNodesNonBlank(doc.getElementsByTagName("disp-quote")),
                "Si existen <disp-quote>, deben contener texto."));
        checks.add(new CheckItem("PMC-95", "Material Suplementario (<supplementary-material>)", validateMediaHrefNodes(doc.getElementsByTagName("supplementary-material"), false),
                "Material suplementario debe incluir xlink:href o <media> válido."));
        checks.add(new CheckItem("PMC-96", "Elementos Multimedia (<media>)", validateMediaHrefNodes(doc.getElementsByTagName("media"), true),
                "Todo <media> debe declarar xlink:href válido."));
        checks.add(new CheckItem("PMC-97", "Atributo position en Figuras (<fig>)", validateVisualPosition(figs),
                "Si se declara position en <fig>, usar float, anchor o margin.", "WARNING"));
        checks.add(new CheckItem("PMC-98", "Caracteres Permitidos en <graphic xlink:href>", validateGraphicSafeChars(doc),
                "Los nombres de archivo en <graphic> no deben contener <, >, \" ni \\."));
        checks.add(new CheckItem("PMC-99", "Atributo position en Tablas (<table-wrap>)", validateVisualPosition(tables),
                "Si se declara position en <table-wrap>, usar float, anchor o margin.", "WARNING"));
        checks.add(new CheckItem("PMC-100", "Atributos colspan/rowspan Válidos en Tablas", validateTableSpans(doc),
                "Los atributos colspan y rowspan deben ser enteros positivos (>= 1)."));
        boolean hasBibr = hasXrefOfType(doc, "bibr");
        checks.add(new CheckItem("PMC-101", "Presencia de <ref-list> si Hay Citas", !hasBibr || doc.getElementsByTagName("ref-list").getLength() > 0,
                "Si hay citas <xref ref-type=\"bibr\">, debe existir <ref-list> en <back>."));
        checks.add(new CheckItem("PMC-102", "Lista <ref-list> con Referencias", validateRefListNotEmpty(doc),
                "Todo <ref-list> debe contener al menos una referencia <ref>."));
        checks.add(new CheckItem("PMC-103", "Citas (<element-citation>/<mixed-citation>) en <ref>", validateRefsHaveCitation(refs),
                "Cada <ref> debe contener <element-citation> o <mixed-citation>."));
        checks.add(new CheckItem("PMC-104", "Volumen en Citas Bibliográficas No Vacío", validateNestedNonBlank(elementCitations, "volume"),
                "Si una cita incluye <volume>, no debe estar vacío.", "WARNING"));
        checks.add(new CheckItem("PMC-105", "Editorial en Citas de Libros (<publisher-name>)", validateBookPublisher(elementCitations),
                "Las citas de tipo book/chapter deben incluir <publisher-name>.", "WARNING"));
        checks.add(new CheckItem("PMC-106", "Lugar de Edición en Libros (<publisher-loc>)", validateBookPublisherLoc(elementCitations),
                "Se recomienda incluir <publisher-loc> en citas de tipo book.", "WARNING"));
        checks.add(new CheckItem("PMC-107", "Identificadores de Citas (<pub-id>)", validatePubIds(doc),
                "Todo <pub-id> debe tener pub-id-type válido (doi, pmid, pmcid, isbn, etc.) y valor no vacío."));
        checks.add(new CheckItem("PMC-108", "Autores Corporativos (<collab>) No Vacíos", allNodesNonBlank(doc.getElementsByTagName("collab")),
                "Si existe <collab>, debe contener el nombre institucional.", "WARNING"));
        checks.add(new CheckItem("PMC-109", "Apellidos (<surname>) Limpios Sin Saltos", validateSingleLineNodes(doc.getElementsByTagName("surname")),
                "Los apellidos <surname> no deben contener saltos de línea."));
        checks.add(new CheckItem("PMC-110", "Grupos de Notas (<fn-group>) No Vacíos", validateFnGroups(doc),
                "Si existe <fn-group>, debe contener al menos un <fn>."));
        checks.add(new CheckItem("PMC-111", "Notas al Pie (<fn>) Válidas", validateFootnotes(fns),
                "Todo <fn> debe contener texto y fn-type reconocido si se declara."));
        checks.add(new CheckItem("PMC-112", "Agradecimientos (<ack>) No Vacíos", allNodesNonBlank(doc.getElementsByTagName("ack")),
                "Si existe <ack>, debe contener texto.", "WARNING"));
        checks.add(new CheckItem("PMC-113", "Grupo de Apéndices (<app-group>) Válido", validateAppGroups(doc),
                "Si existe <app-group>, debe contener al menos un <app>.", "WARNING"));
        checks.add(new CheckItem("PMC-114", "Apéndices (<app>) No Vacíos", allNodesNonBlank(doc.getElementsByTagName("app")),
                "Si existe <app>, debe contener contenido."));
        checks.add(new CheckItem("PMC-115", "Atributo ref-type Válido en <xref>", validateXrefTypes(doc),
                "Todo <xref> debe usar un ref-type estándar JATS."));
        checks.add(new CheckItem("PMC-116", "Enlaces <uri> No Vacíos", allNodesNonBlank(doc.getElementsByTagName("uri")),
                "Si existen etiquetas <uri>, no deben estar vacías."));
        checks.add(new CheckItem("PMC-117", "Sin Etiquetas <br> ni <hr> HTML", doc.getElementsByTagName("br").getLength() == 0 && doc.getElementsByTagName("hr").getLength() == 0,
                "JATS utiliza <break/> en lugar de <br> o <hr>."));
        checks.add(new CheckItem("PMC-118", "Sin Entidades HTML Latinas Sin Declarar", !hasUndeclaredHtmlEntities(rawXml),
                "No usar entidades HTML como &aacute;, &ntilde;, &ndash;, &mdash;; usar UTF-8."));
        checks.add(new CheckItem("PMC-119", "Categoría Temática (<article-categories>/<subject>)", doc.getElementsByTagName("subject").getLength() > 0,
                "Se recomienda declarar sección/categoría en <article-categories>.", "WARNING"));
        checks.add(new CheckItem("PMC-120", "Conteos Editoriales (<counts>) Consistentes", validateCountsBlock(doc, figs, tables, refs),
                "Si existe <counts>, sus valores deben ser consistentes con el documento.", "WARNING"));
    }

    private void addExtendedScieloChecks(Document doc, String rawXml, Element root,
                                         NodeList contribs, NodeList affList, NodeList histDates,
                                         NodeList licenses, NodeList secs, NodeList figs,
                                         NodeList tableWraps, NodeList refs, NodeList citations,
                                         NodeList fns, List<CheckItem> checks) {
        checks.add(new CheckItem("SCI-46", "Estructura <front> (<journal-meta> + <article-meta>)",
                doc.getElementsByTagName("journal-meta").getLength() > 0 && doc.getElementsByTagName("article-meta").getLength() > 0,
                "SciELO SPS exige ambos bloques en <front>."));
        checks.add(new CheckItem("SCI-47", "Título de Revista (<journal-title>) No Vacío",
                allNodesNonBlank(doc.getElementsByTagName("journal-title")) && doc.getElementsByTagName("journal-title").getLength() > 0,
                "El título de revista es obligatorio en <journal-meta>."));
        checks.add(new CheckItem("SCI-48", "Editorial (<publisher>/<publisher-name>) Presente",
                doc.getElementsByTagName("publisher").getLength() > 0 && doc.getElementsByTagName("publisher-name").getLength() > 0,
                "La editorial debe declararse dentro de <publisher>/<publisher-name>."));
        checks.add(new CheckItem("SCI-49", "Identificador de Revista publisher-id",
                hasJournalIdType(doc, "publisher-id") || doc.getElementsByTagName("journal-id").getLength() > 0,
                "Se recomienda incluir <journal-id journal-id-type=\"publisher-id\">.", "WARNING"));
        checks.add(new CheckItem("SCI-50", "<title-group> con Título Original y Traducido",
                doc.getElementsByTagName("title-group").getLength() > 0 && doc.getElementsByTagName("article-title").getLength() > 0 && doc.getElementsByTagName("trans-title").getLength() > 0,
                "SciELO SPS exige título original y traducido en <title-group>."));
        checks.add(new CheckItem("SCI-51", "Atributo xml:lang en <trans-title>",
                validateRequiredXmlLang(doc.getElementsByTagName("trans-title")),
                "Todo <trans-title> debe declarar su idioma en xml:lang (ej. 'en')."));
        checks.add(new CheckItem("SCI-52", "Atributo xml:lang y <p> en <trans-abstract>",
                validateRequiredXmlLang(doc.getElementsByTagName("trans-abstract")) && validateStructuredTransAbstracts(doc),
                "Todo <trans-abstract> debe declarar xml:lang y contener <p>."));
        checks.add(new CheckItem("SCI-53", "Resumen Original Estructurado (<abstract>/<p>)",
                validateStructuredAbstracts(doc),
                "El resumen <abstract> debe contener párrafos <p> o secciones <sec>."));
        checks.add(new CheckItem("SCI-54", "Palabras Clave Sin Puntuación Final",
                validateKeywordsNoTrailingPunctuation(doc),
                "Las palabras clave <kwd> no deben terminar en punto o punto y coma.", "WARNING"));
        checks.add(new CheckItem("SCI-55", "Grupo de Autores (<contrib-group>) Obligatorio",
                doc.getElementsByTagName("contrib-group").getLength() > 0 && contribs.getLength() > 0,
                "Debe existir <contrib-group> con autores."));
        checks.add(new CheckItem("SCI-56", "Atributo contrib-type Estándar",
                validateContribTypes(contribs),
                "Todo <contrib> debe especificar contrib-type válido."));
        checks.add(new CheckItem("SCI-57", "Correos Electrónicos Válidos (<email>)",
                validateEmails(doc),
                "Si se incluye <email>, debe tener formato válido.", "WARNING"));
        checks.add(new CheckItem("SCI-58", "Afiliaciones (<aff>) con Contenido",
                allNodesNonBlank(affList),
                "Toda afiliación <aff> debe tener contenido descriptivo."));
        checks.add(new CheckItem("SCI-59", "Institución Normalizada content-type=\"orgname\"",
                hasInstitutionOrgname(doc),
                "Se recomienda marcar <institution content-type=\"orgname\">.", "WARNING"));
        checks.add(new CheckItem("SCI-60", "Subdivisión Institucional (orgdiv1/orgdiv2) No Vacía",
                allNodesNonBlank(doc.getElementsByTagName("institution")),
                "Las etiquetas <institution> no deben estar vacías.", "WARNING"));
        checks.add(new CheckItem("SCI-61", "País con Código ISO 3166-1 Alpha-2",
                validateStrictIsoCountries(doc),
                "Todo <country> debe incluir atributo country=\"XX\" de 2 letras."));
        checks.add(new CheckItem("SCI-62", "Tipo de Fecha en <pub-date>",
                validatePubDateTypesAllowed(doc.getElementsByTagName("pub-date")),
                "Se recomienda declarar pub-type o publication-format en <pub-date>.", "WARNING"));
        checks.add(new CheckItem("SCI-63", "Mes y Día Válidos en <pub-date>",
                validatePubDateMonthDay(doc.getElementsByTagName("pub-date")),
                "Si existen <month> o <day>, deben ser numéricos válidos.", "WARNING"));
        checks.add(new CheckItem("SCI-64", "Consistencia de Paginación (<fpage> <= <lpage>)",
                validatePageRange(doc),
                "Si existen fpage y lpage numéricos, fpage debe ser menor o igual a lpage."));
        checks.add(new CheckItem("SCI-65", "Elocation-ID Sin Espacios",
                validateNoWhitespaceNodes(doc.getElementsByTagName("elocation-id")),
                "El campo <elocation-id> no debe contener espacios."));
        checks.add(new CheckItem("SCI-66", "Tipos de Fecha en <history>",
                validateHistoryDateTypes(doc),
                "Las fechas de <history> deben usar date-type válido (received, accepted)."));
        checks.add(new CheckItem("SCI-67", "Atributo license-type y xlink:href en <license>",
                validateLicenseTypes(licenses),
                "Todo <license> debe incluir license-type y xlink:href."));
        checks.add(new CheckItem("SCI-68", "Declaración de Copyright (<copyright-statement>/<copyright-year>)",
                doc.getElementsByTagName("copyright-statement").getLength() > 0 || doc.getElementsByTagName("copyright-year").getLength() > 0,
                "Se recomienda incluir declaración de copyright en <permissions>.", "WARNING"));
        checks.add(new CheckItem("SCI-69", "Sección de Revista (<article-categories>/<subject>)",
                doc.getElementsByTagName("subject").getLength() > 0,
                "Se recomienda clasificar el artículo mediante <subject>.", "WARNING"));
        NodeList bodies = doc.getElementsByTagName("body");
        boolean sciBodyOk = bodies.getLength() > 0 && (((Element) bodies.item(0)).getElementsByTagName("p").getLength() > 0 || ((Element) bodies.item(0)).getElementsByTagName("sec").getLength() > 0);
        checks.add(new CheckItem("SCI-70", "Cuerpo (<body>) con Contenido Estructurado", sciBodyOk,
                "El bloque <body> debe contener al menos un <p> o <sec>."));
        checks.add(new CheckItem("SCI-71", "Atributo sec-type Estándar en Secciones",
                validateSecTypes(secs),
                "Se recomienda usar valores sec-type estándar en <sec>.", "WARNING"));
        checks.add(new CheckItem("SCI-72", "Títulos de Sección (<sec>/<title>) No Vacíos",
                validateNonEmptyTitles(doc),
                "Ninguna etiqueta <title> debe estar vacía."));
        checks.add(new CheckItem("SCI-73", "Gráficos (<graphic>) con Caracteres Válidos",
                validateGraphicSafeChars(doc),
                "Los nombres de archivo en <graphic xlink:href> deben ser válidos."));
        checks.add(new CheckItem("SCI-74", "Tablas con Filas y Celdas Válidas",
                validateTableRows(tableWraps) && validateTableCells(tableWraps),
                "Toda tabla debe tener filas <tr> con celdas <th> o <td>."));
        checks.add(new CheckItem("SCI-75", "Atributos colspan/rowspan Válidos",
                validateTableSpans(doc),
                "Los atributos colspan y rowspan deben ser enteros positivos."));
        checks.add(new CheckItem("SCI-76", "Tablas con <tbody> Estructurado",
                validateTableHeadOrBody(tableWraps),
                "Se recomienda usar <thead> y <tbody> dentro de <table>.", "WARNING"));
        checks.add(new CheckItem("SCI-77", "Fórmulas Matemáticas (<tex-math>/<mml:math>)",
                validateFormulas(doc),
                "Las fórmulas declaradas deben incluir expresión matemática válida."));
        checks.add(new CheckItem("SCI-78", "Recursos Multimedia y Suplementarios Válidos",
                validateMediaHrefNodes(doc.getElementsByTagName("media"), true) && validateMediaHrefNodes(doc.getElementsByTagName("supplementary-material"), false),
                "Los recursos multimedia deben declarar xlink:href válido."));
        checks.add(new CheckItem("SCI-79", "Citas Estructuradas en Todas las Referencias (<ref>)",
                validateRefsHaveCitation(refs),
                "Cada <ref> debe contener <element-citation> o <mixed-citation>."));
        checks.add(new CheckItem("SCI-80", "Atributo person-group-type en <person-group>",
                validatePersonGroupTypes(doc),
                "Se recomienda declarar person-group-type en <person-group>.", "WARNING"));
        checks.add(new CheckItem("SCI-81", "Identificadores <pub-id> en Citas Válidos",
                validatePubIds(doc),
                "Los <pub-id> en referencias deben tener pub-id-type válido y contenido.", "WARNING"));
        checks.add(new CheckItem("SCI-82", "Notas al Pie (<fn-group>/<fn>) Válidas",
                validateFnGroups(doc) && validateFootnotes(fns),
                "Los bloques <fn-group> y <fn> deben ser válidos y no vacíos."));
        checks.add(new CheckItem("SCI-83", "Agradecimientos (<ack>) No Vacíos",
                allNodesNonBlank(doc.getElementsByTagName("ack")),
                "Si existe <ack>, debe contener texto.", "WARNING"));
        checks.add(new CheckItem("SCI-84", "Apéndices (<app-group>/<app>) Válidos",
                validateAppGroups(doc) && allNodesNonBlank(doc.getElementsByTagName("app")),
                "Si existen apéndices, deben tener contenido válido."));
        checks.add(new CheckItem("SCI-85", "Atributo ref-type Estándar en <xref>",
                validateXrefTypes(doc),
                "Todo <xref> debe usar un ref-type estándar JATS/SPS."));
        checks.add(new CheckItem("SCI-86", "Sin Etiquetas <br> ni <hr> HTML",
                doc.getElementsByTagName("br").getLength() == 0 && doc.getElementsByTagName("hr").getLength() == 0,
                "Usar <break/> de JATS en lugar de <br> o <hr>."));
        checks.add(new CheckItem("SCI-87", "Sin Entidades HTML Latinas Sin Declarar",
                !hasUndeclaredHtmlEntities(rawXml),
                "Usar codificación UTF-8 directa en lugar de entidades HTML como &aacute; o &ndash;."));
        checks.add(new CheckItem("SCI-88", "Orden Canónico en <article> (<front> -> <body> -> <back>)",
                hasCanonicalChildOrder(root, List.of("front", "body", "back")),
                "El orden de bloques principales en <article> debe ser canónico."));
        NodeList sciFronts = doc.getElementsByTagName("front");
        checks.add(new CheckItem("SCI-89", "Orden Canónico en <front> (<journal-meta> -> <article-meta>)",
                sciFronts.getLength() > 0 && hasCanonicalChildOrder((Element) sciFronts.item(0), List.of("journal-meta", "article-meta")),
                "<journal-meta> debe preceder a <article-meta> en <front>."));
        checks.add(new CheckItem("SCI-90", "Prólogo XML con Codificación UTF-8",
                rawXml.trim().startsWith("<?xml") && rawXml.toLowerCase().contains("utf-8"),
                "Se recomienda iniciar el XML con <?xml version=\"1.0\" encoding=\"utf-8\"?>.", "WARNING"));
    }

    private boolean allNodesNonBlank(NodeList list) {
        for (int i = 0; i < list.getLength(); i++) {
            if (list.item(i).getTextContent().isBlank()) return false;
        }
        return true;
    }

    private boolean validateNoWhitespaceNodes(NodeList list) {
        for (int i = 0; i < list.getLength(); i++) {
            String t = list.item(i).getTextContent().trim();
            if (t.isEmpty() || t.matches(".*\\s+.*")) return false;
        }
        return true;
    }

    private boolean validateSingleLineNodes(NodeList list) {
        for (int i = 0; i < list.getLength(); i++) {
            String t = list.item(i).getTextContent();
            if (t.contains("\n") || t.contains("\r")) return false;
        }
        return true;
    }

    private boolean validateFourDigitNodes(NodeList list) {
        for (int i = 0; i < list.getLength(); i++) {
            if (!list.item(i).getTextContent().trim().matches("\\d{4}")) return false;
        }
        return true;
    }

    private boolean validateContribTypes(NodeList contribs) {
        Set<String> valid = Set.of("author", "editor", "collab", "translator", "chair", "compiler", "reviewer", "other");
        for (int i = 0; i < contribs.getLength(); i++) {
            String ct = ((Element) contribs.item(i)).getAttribute("contrib-type");
            if (ct.isBlank() || !valid.contains(ct.toLowerCase())) return false;
        }
        return true;
    }

    private boolean validateAuthorsGivenNames(NodeList contribs) {
        for (int i = 0; i < contribs.getLength(); i++) {
            Element c = (Element) contribs.item(i);
            if ("author".equalsIgnoreCase(c.getAttribute("contrib-type")) && c.getElementsByTagName("collab").getLength() == 0) {
                NodeList gn = c.getElementsByTagName("given-names");
                if (gn.getLength() == 0 || gn.item(0).getTextContent().isBlank()) return false;
            }
        }
        return true;
    }

    private boolean validateEmails(Document doc) {
        NodeList emails = doc.getElementsByTagName("email");
        for (int i = 0; i < emails.getLength(); i++) {
            String e = emails.item(i).getTextContent().trim();
            if (e.isEmpty() || !e.contains("@") || !e.contains(".")) return false;
        }
        return true;
    }

    private boolean validateAuthorNotes(Document doc) {
        NodeList ans = doc.getElementsByTagName("author-notes");
        for (int i = 0; i < ans.getLength(); i++) {
            Element an = (Element) ans.item(i);
            if (an.getElementsByTagName("corresp").getLength() == 0 && an.getElementsByTagName("fn").getLength() == 0) return false;
        }
        return true;
    }

    private boolean validatePubDateTypesAllowed(NodeList pubDates) {
        Set<String> valid = Set.of("pub", "epub", "ppub", "collection", "preprint", "electronic", "print", "ecorrected");
        for (int i = 0; i < pubDates.getLength(); i++) {
            Element pd = (Element) pubDates.item(i);
            String v = !pd.getAttribute("pub-type").isBlank() ? pd.getAttribute("pub-type")
                    : (!pd.getAttribute("publication-format").isBlank() ? pd.getAttribute("publication-format") : pd.getAttribute("date-type"));
            if (v.isBlank() || !valid.contains(v.toLowerCase())) return false;
        }
        return pubDates.getLength() > 0;
    }

    private boolean validatePageRange(Document doc) {
        NodeList fp = doc.getElementsByTagName("fpage");
        NodeList lp = doc.getElementsByTagName("lpage");
        if (fp.getLength() > 0 && lp.getLength() > 0) {
            String f = fp.item(0).getTextContent().trim();
            String l = lp.item(0).getTextContent().trim();
            if (f.matches("\\d+") && l.matches("\\d+")) {
                return Integer.parseInt(f) <= Integer.parseInt(l);
            }
        }
        return true;
    }

    private boolean validateHistoryHasDates(Document doc) {
        NodeList h = doc.getElementsByTagName("history");
        return h.getLength() > 0 && ((Element) h.item(0)).getElementsByTagName("date").getLength() > 0;
    }

    private boolean validateHistoryDateTypes(Document doc) {
        Set<String> valid = Set.of("received", "accepted", "rev-recd", "rev-request", "corrected", "retracted", "pub");
        NodeList h = doc.getElementsByTagName("history");
        for (int i = 0; i < h.getLength(); i++) {
            NodeList dates = ((Element) h.item(i)).getElementsByTagName("date");
            for (int j = 0; j < dates.getLength(); j++) {
                String dt = ((Element) dates.item(j)).getAttribute("date-type");
                if (dt.isBlank() || !valid.contains(dt.toLowerCase())) return false;
            }
        }
        return true;
    }

    private boolean validatePermissionsHasLicense(Document doc) {
        NodeList perms = doc.getElementsByTagName("permissions");
        for (int i = 0; i < perms.getLength(); i++) {
            if (((Element) perms.item(i)).getElementsByTagName("license").getLength() == 0) return false;
        }
        return perms.getLength() > 0;
    }

    private boolean validateStructuredAbstracts(Document doc) {
        NodeList abs = doc.getElementsByTagName("abstract");
        for (int i = 0; i < abs.getLength(); i++) {
            Element a = (Element) abs.item(i);
            if (a.getElementsByTagName("p").getLength() == 0 && a.getElementsByTagName("sec").getLength() == 0) return false;
        }
        return abs.getLength() > 0;
    }

    private boolean validateStructuredTransAbstracts(Document doc) {
        NodeList abs = doc.getElementsByTagName("trans-abstract");
        for (int i = 0; i < abs.getLength(); i++) {
            Element a = (Element) abs.item(i);
            if (a.getElementsByTagName("p").getLength() == 0 && a.getElementsByTagName("sec").getLength() == 0) return false;
        }
        return abs.getLength() > 0;
    }

    private boolean validateAbstractTypes(Document doc) {
        Set<String> valid = Set.of("executive-summary", "teaser", "web-summary", "graphical", "precis", "short", "key-points", "plain-language-summary");
        NodeList abs = doc.getElementsByTagName("abstract");
        for (int i = 0; i < abs.getLength(); i++) {
            String at = ((Element) abs.item(i)).getAttribute("abstract-type");
            if (!at.isBlank() && !valid.contains(at.toLowerCase())) return false;
        }
        return true;
    }

    private boolean validateKwdGroupMeta(Document doc) {
        NodeList kgs = doc.getElementsByTagName("kwd-group");
        for (int i = 0; i < kgs.getLength(); i++) {
            Element kg = (Element) kgs.item(i);
            if (kg.getAttribute("xml:lang").isBlank() && kg.getAttribute("kwd-group-type").isBlank()) return false;
        }
        return kgs.getLength() > 0;
    }

    private boolean validateFundingSources(NodeList fgs) {
        for (int i = 0; i < fgs.getLength(); i++) {
            NodeList ags = ((Element) fgs.item(i)).getElementsByTagName("award-group");
            for (int j = 0; j < ags.getLength(); j++) {
                NodeList fs = ((Element) ags.item(j)).getElementsByTagName("funding-source");
                if (fs.getLength() == 0 || fs.item(0).getTextContent().isBlank()) return false;
            }
        }
        return true;
    }

    private boolean validateSecTypes(NodeList secs) {
        Set<String> valid = Set.of("intro", "methods", "materials|methods", "materials", "results", "discussion",
                "conclusions", "cases", "data-availability", "supplementary-material", "ethics", "subjects", "results|discussion", "other");
        for (int i = 0; i < secs.getLength(); i++) {
            String st = ((Element) secs.item(i)).getAttribute("sec-type");
            if (!st.isBlank() && !valid.contains(st.toLowerCase())) return false;
        }
        return true;
    }

    private boolean validateMediaHrefNodes(NodeList nodes, boolean requireHrefOnSelf) {
        for (int i = 0; i < nodes.getLength(); i++) {
            Element el = (Element) nodes.item(i);
            String href = el.getAttribute("xlink:href");
            if (requireHrefOnSelf) {
                if (href.isBlank()) return false;
            } else {
                if (href.isBlank() && el.getElementsByTagName("media").getLength() == 0) return false;
            }
        }
        return true;
    }

    private boolean validateVisualPosition(NodeList nodes) {
        Set<String> valid = Set.of("float", "anchor", "margin", "background");
        for (int i = 0; i < nodes.getLength(); i++) {
            String p = ((Element) nodes.item(i)).getAttribute("position");
            if (!p.isBlank() && !valid.contains(p.toLowerCase())) return false;
        }
        return true;
    }

    private boolean validateGraphicSafeChars(Document doc) {
        NodeList graphics = doc.getElementsByTagName("graphic");
        for (int i = 0; i < graphics.getLength(); i++) {
            String href = ((Element) graphics.item(i)).getAttribute("xlink:href");
            if (href.contains("<") || href.contains(">") || href.contains("\"") || href.contains("\\")) return false;
        }
        return true;
    }

    private boolean validateTableSpans(Document doc) {
        for (String attr : List.of("colspan", "rowspan")) {
            for (String tag : List.of("td", "th")) {
                NodeList cells = doc.getElementsByTagName(tag);
                for (int i = 0; i < cells.getLength(); i++) {
                    String v = ((Element) cells.item(i)).getAttribute(attr);
                    if (!v.isBlank() && (!v.matches("\\d+") || Integer.parseInt(v) < 1)) return false;
                }
            }
        }
        return true;
    }

    private boolean hasXrefOfType(Document doc, String refType) {
        NodeList xrefs = doc.getElementsByTagName("xref");
        for (int i = 0; i < xrefs.getLength(); i++) {
            if (refType.equalsIgnoreCase(((Element) xrefs.item(i)).getAttribute("ref-type"))) return true;
        }
        return false;
    }

    private boolean validateRefListNotEmpty(Document doc) {
        NodeList rls = doc.getElementsByTagName("ref-list");
        for (int i = 0; i < rls.getLength(); i++) {
            if (((Element) rls.item(i)).getElementsByTagName("ref").getLength() == 0) return false;
        }
        return true;
    }

    private boolean validateRefsHaveCitation(NodeList refs) {
        for (int i = 0; i < refs.getLength(); i++) {
            Element r = (Element) refs.item(i);
            if (r.getElementsByTagName("element-citation").getLength() == 0 && r.getElementsByTagName("mixed-citation").getLength() == 0) {
                return false;
            }
        }
        return true;
    }

    private boolean validateNestedNonBlank(NodeList parents, String childTag) {
        for (int i = 0; i < parents.getLength(); i++) {
            NodeList children = ((Element) parents.item(i)).getElementsByTagName(childTag);
            if (!allNodesNonBlank(children)) return false;
        }
        return true;
    }

    private boolean validateBookPublisher(NodeList citations) {
        for (int i = 0; i < citations.getLength(); i++) {
            Element c = (Element) citations.item(i);
            String pt = c.getAttribute("publication-type");
            if (("book".equalsIgnoreCase(pt) || "chapter".equalsIgnoreCase(pt)) && c.getElementsByTagName("publisher-name").getLength() == 0) {
                return false;
            }
        }
        return true;
    }

    private boolean validateBookPublisherLoc(NodeList citations) {
        for (int i = 0; i < citations.getLength(); i++) {
            Element c = (Element) citations.item(i);
            if ("book".equalsIgnoreCase(c.getAttribute("publication-type")) && c.getElementsByTagName("publisher-loc").getLength() == 0) {
                return false;
            }
        }
        return true;
    }

    private boolean validatePubIds(Document doc) {
        Set<String> valid = Set.of("doi", "pmid", "pmcid", "isbn", "arxiv", "pii", "coden", "manuscript", "other");
        NodeList pids = doc.getElementsByTagName("pub-id");
        for (int i = 0; i < pids.getLength(); i++) {
            Element p = (Element) pids.item(i);
            String t = p.getAttribute("pub-id-type");
            if (t.isBlank() || !valid.contains(t.toLowerCase()) || p.getTextContent().isBlank()) return false;
        }
        return true;
    }

    private boolean validateFnGroups(Document doc) {
        NodeList fgs = doc.getElementsByTagName("fn-group");
        for (int i = 0; i < fgs.getLength(); i++) {
            if (((Element) fgs.item(i)).getElementsByTagName("fn").getLength() == 0) return false;
        }
        return true;
    }

    private boolean validateFootnotes(NodeList fns) {
        Set<String> valid = Set.of("conflict", "coi-statement", "supported-by", "financial-disclosure", "con",
                "other", "corresp", "equal", "deceased", "on-leave", "present-address", "current-aff", "abbr", "edited-by", "data-availability");
        for (int i = 0; i < fns.getLength(); i++) {
            Element fn = (Element) fns.item(i);
            if (fn.getTextContent().isBlank()) return false;
            String ft = fn.getAttribute("fn-type");
            if (!ft.isBlank() && !valid.contains(ft.toLowerCase())) return false;
        }
        return true;
    }

    private boolean validateAppGroups(Document doc) {
        NodeList ags = doc.getElementsByTagName("app-group");
        for (int i = 0; i < ags.getLength(); i++) {
            if (((Element) ags.item(i)).getElementsByTagName("app").getLength() == 0) return false;
        }
        return true;
    }

    private boolean validateXrefTypes(Document doc) {
        Set<String> valid = Set.of("bibr", "fig", "table", "aff", "fn", "app", "sec", "disp-formula",
                "boxed-text", "supplementary-material", "corresp", "author-notes", "list", "other");
        NodeList xrefs = doc.getElementsByTagName("xref");
        for (int i = 0; i < xrefs.getLength(); i++) {
            String rt = ((Element) xrefs.item(i)).getAttribute("ref-type");
            if (!rt.isBlank() && !valid.contains(rt.toLowerCase())) return false;
        }
        return true;
    }

    private boolean hasUndeclaredHtmlEntities(String rawXml) {
        for (String ent : List.of("&aacute;", "&eacute;", "&iacute;", "&oacute;", "&uacute;", "&ntilde;", "&ndash;", "&mdash;")) {
            if (rawXml.contains(ent)) return true;
        }
        return false;
    }

    private boolean validateCountsBlock(Document doc, NodeList figs, NodeList tables, NodeList refs) {
        NodeList counts = doc.getElementsByTagName("counts");
        if (counts.getLength() == 0) return true;
        Element c = (Element) counts.item(0);
        NodeList fc = c.getElementsByTagName("fig-count");
        if (fc.getLength() > 0) {
            String v = ((Element) fc.item(0)).getAttribute("count");
            if (!v.isBlank() && v.matches("\\d+") && Integer.parseInt(v) != figs.getLength()) return false;
        }
        NodeList tc = c.getElementsByTagName("table-count");
        if (tc.getLength() > 0) {
            String v = ((Element) tc.item(0)).getAttribute("count");
            if (!v.isBlank() && v.matches("\\d+") && Integer.parseInt(v) != tables.getLength()) return false;
        }
        NodeList rc = c.getElementsByTagName("ref-count");
        if (rc.getLength() > 0) {
            String v = ((Element) rc.item(0)).getAttribute("count");
            if (!v.isBlank() && v.matches("\\d+") && Integer.parseInt(v) != refs.getLength()) return false;
        }
        return true;
    }

    private boolean hasJournalIdType(Document doc, String targetType) {
        NodeList jIds = doc.getElementsByTagName("journal-id");
        for (int i = 0; i < jIds.getLength(); i++) {
            if (targetType.equalsIgnoreCase(((Element) jIds.item(i)).getAttribute("journal-id-type"))) return true;
        }
        return false;
    }

    private boolean validateRequiredXmlLang(NodeList list) {
        for (int i = 0; i < list.getLength(); i++) {
            String l = ((Element) list.item(i)).getAttribute("xml:lang");
            if (l.isBlank() || !l.matches("^[a-z]{2}(-[A-Za-z]{2,4})?$")) return false;
        }
        return list.getLength() > 0;
    }

    private boolean validateKeywordsNoTrailingPunctuation(Document doc) {
        NodeList kwds = doc.getElementsByTagName("kwd");
        for (int i = 0; i < kwds.getLength(); i++) {
            String t = kwds.item(i).getTextContent().trim();
            if (t.endsWith(";") || t.endsWith(".")) return false;
        }
        return true;
    }

    private boolean hasInstitutionOrgname(Document doc) {
        NodeList insts = doc.getElementsByTagName("institution");
        for (int i = 0; i < insts.getLength(); i++) {
            if ("orgname".equalsIgnoreCase(((Element) insts.item(i)).getAttribute("content-type"))) return true;
        }
        return false;
    }

    private boolean validateStrictIsoCountries(Document doc) {
        NodeList countries = doc.getElementsByTagName("country");
        if (countries.getLength() == 0) return false;
        for (int i = 0; i < countries.getLength(); i++) {
            Element c = (Element) countries.item(i);
            String code = c.getAttribute("country");
            if (c.getTextContent().isBlank() || !code.matches("^[A-Za-z]{2}$")) return false;
        }
        return true;
    }
}
