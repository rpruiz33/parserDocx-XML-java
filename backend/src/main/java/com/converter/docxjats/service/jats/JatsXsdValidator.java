package com.converter.docxjats.service.jats;

import com.converter.docxjats.security.SecureXmlParserFactory;
import org.w3c.dom.Document;
import org.w3c.dom.ls.LSInput;
import org.w3c.dom.ls.LSResourceResolver;
import org.xml.sax.ErrorHandler;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;
import org.xml.sax.SAXParseException;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamSource;
import javax.xml.validation.Schema;
import javax.xml.validation.SchemaFactory;
import javax.xml.validation.Validator;
import java.io.InputStream;
import java.io.Reader;
import java.io.StringReader;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Validador oficial contra el esquema XSD local de NISO JATS 1.1 Publishing
 * ({@code /schemas/jats-1.1/JATS-journalpublishing1.xsd}).
 *
 * <p>Todas las referencias externas (incluidos módulos MathML 2, XLink y W3C {@code xml.xsd})
 * se resuelven exclusivamente desde recursos locales del classpath para garantizar
 * operación offline y prevención estricta de vulnerabilidades XXE/SSRF.</p>
 */
public final class JatsXsdValidator {

    private static final String SCHEMA_ROOT = "/schemas/jats-1.1/";
    private static final String MAIN_SCHEMA_PATH = SCHEMA_ROOT + "JATS-journalpublishing1.xsd";
    private static final String SYNTHETIC_BASE = "https://local.classpath" + SCHEMA_ROOT;

    private static final Map<String, String> EXTERNAL_URI_MAP = Map.of(
            "http://www.w3.org/2001/xml.xsd", SCHEMA_ROOT + "w3c/2001/xml.xsd",
            "https://www.w3.org/2001/xml.xsd", SCHEMA_ROOT + "w3c/2001/xml.xsd",
            "http://www.w3.org/2009/01/xml.xsd", SCHEMA_ROOT + "w3c/2009/01/xml.xsd",
            "https://www.w3.org/2009/01/xml.xsd", SCHEMA_ROOT + "w3c/2009/01/xml.xsd",
            "http://www.w3.org/XML/1998/namespace", SCHEMA_ROOT + "standard-modules/xml.xsd",
            "http://www.w3.org/1999/xlink", SCHEMA_ROOT + "standard-modules/xlink.xsd"
    );

    private static volatile Schema cachedSchema;

    private JatsXsdValidator() {
    }

    /**
     * Valida un documento XML (como texto) contra el esquema XSD oficial NISO JATS 1.1.
     */
    public static JatsValidator.ValidationResult validate(String xmlContent) {
        if (xmlContent == null || xmlContent.isBlank()) {
            return new JatsValidator.ValidationResult(false, List.of("El contenido XML está vacío."));
        }
        try {
            DocumentBuilder builder = SecureXmlParserFactory.newSecureDocumentBuilder(true);
            Document doc = builder.parse(new InputSource(new StringReader(xmlContent)));
            return validateDocument(doc);
        } catch (Exception e) {
            return new JatsValidator.ValidationResult(false,
                    List.of("Error al parsear XML para validación XSD: " + e.getMessage()));
        }
    }

    /**
     * Valida un {@link Document} DOM ya parseado de forma segura contra el esquema XSD NISO JATS 1.1.
     */
    public static JatsValidator.ValidationResult validateDocument(Document doc) {
        List<String> errors = new ArrayList<>();
        try {
            Schema schema = getOrLoadSchema();
            Validator validator = schema.newValidator();
            validator.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            validator.setProperty(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");

            validator.setErrorHandler(new ErrorHandler() {
                @Override
                public void warning(SAXParseException exception) {
                    // Las advertencias XSD no invalidan el documento
                }

                @Override
                public void error(SAXParseException exception) {
                    errors.add(formatException("Error XSD", exception));
                }

                @Override
                public void fatalError(SAXParseException exception) {
                    errors.add(formatException("Error fatal XSD", exception));
                }
            });

            validator.validate(new DOMSource(doc));
        } catch (Exception e) {
            errors.add("Error en validación XSD JATS 1.1: " + e.getMessage());
        }
        return new JatsValidator.ValidationResult(errors.isEmpty(), errors);
    }

    private static String formatException(String prefix, SAXParseException ex) {
        if (ex.getLineNumber() > 0) {
            return String.format("%s (línea %d, col %d): %s",
                    prefix, ex.getLineNumber(), ex.getColumnNumber(), ex.getMessage());
        }
        return prefix + ": " + ex.getMessage();
    }

    private static Schema getOrLoadSchema() throws SAXException {
        Schema schema = cachedSchema;
        if (schema != null) {
            return schema;
        }
        synchronized (JatsXsdValidator.class) {
            if (cachedSchema != null) {
                return cachedSchema;
            }
            SchemaFactory factory = SchemaFactory.newInstance(XMLConstants.W3C_XML_SCHEMA_NS_URI);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setResourceResolver(new ClasspathXsdResourceResolver());

            InputStream mainStream = JatsXsdValidator.class.getResourceAsStream(MAIN_SCHEMA_PATH);
            if (mainStream == null) {
                throw new IllegalStateException("No se encontró el esquema XSD local en classpath: " + MAIN_SCHEMA_PATH);
            }
            StreamSource source = new StreamSource(mainStream, SYNTHETIC_BASE + "JATS-journalpublishing1.xsd");
            cachedSchema = factory.newSchema(source);
            return cachedSchema;
        }
    }

    /**
     * Resuelve importaciones e inclusiones XSD únicamente desde {@code /schemas/jats-1.1/} en el classpath.
     */
    private static final class ClasspathXsdResourceResolver implements LSResourceResolver {
        @Override
        public LSInput resolveResource(String type, String namespaceURI, String publicId, String systemId, String baseURI) {
            String classpathLocation = resolveClasspathLocation(namespaceURI, systemId, baseURI);
            if (classpathLocation == null) {
                return null;
            }
            InputStream stream = JatsXsdValidator.class.getResourceAsStream(classpathLocation);
            if (stream == null) {
                return null;
            }
            String resolvedSystemId = "https://local.classpath" + classpathLocation;
            return new ClasspathLSInput(publicId, resolvedSystemId, baseURI, stream);
        }

        private String resolveClasspathLocation(String namespaceURI, String systemId, String baseURI) {
            if (systemId != null && EXTERNAL_URI_MAP.containsKey(systemId)) {
                return EXTERNAL_URI_MAP.get(systemId);
            }
            if (systemId == null && namespaceURI != null && EXTERNAL_URI_MAP.containsKey(namespaceURI)) {
                return EXTERNAL_URI_MAP.get(namespaceURI);
            }
            if (systemId == null || systemId.isBlank()) {
                return null;
            }
            // Bloquear cualquier esquema externo arbitrario no mapeado
            if ((systemId.startsWith("http://") || systemId.startsWith("https://"))
                    && !systemId.startsWith("https://local.classpath/")) {
                return null;
            }
            try {
                URI base = (baseURI != null && baseURI.startsWith("https://local.classpath/"))
                        ? URI.create(baseURI)
                        : URI.create(SYNTHETIC_BASE);
                URI resolved = base.resolve(systemId).normalize();
                String path = resolved.getPath();
                if (path != null && path.startsWith(SCHEMA_ROOT)) {
                    return path;
                }
            } catch (Exception ignored) {
                return null;
            }
            return null;
        }
    }

    private static final class ClasspathLSInput implements LSInput {
        private final String publicId;
        private final String systemId;
        private final String baseURI;
        private final InputStream byteStream;

        ClasspathLSInput(String publicId, String systemId, String baseURI, InputStream byteStream) {
            this.publicId = publicId;
            this.systemId = systemId;
            this.baseURI = baseURI;
            this.byteStream = byteStream;
        }

        @Override public Reader getCharacterStream() { return null; }
        @Override public void setCharacterStream(Reader characterStream) {}
        @Override public InputStream getByteStream() { return byteStream; }
        @Override public void setByteStream(InputStream byteStream) {}
        @Override public String getStringData() { return null; }
        @Override public void setStringData(String stringData) {}
        @Override public String getSystemId() { return systemId; }
        @Override public void setSystemId(String systemId) {}
        @Override public String getPublicId() { return publicId; }
        @Override public void setPublicId(String publicId) {}
        @Override public String getBaseURI() { return baseURI; }
        @Override public void setBaseURI(String baseURI) {}
        @Override public String getEncoding() { return "UTF-8"; }
        @Override public void setEncoding(String encoding) {}
        @Override public boolean getCertifiedText() { return false; }
        @Override public void setCertifiedText(boolean certifiedText) {}
    }
}

