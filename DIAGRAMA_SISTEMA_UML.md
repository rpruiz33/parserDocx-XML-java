# Diagrama de Sistema UML — Parser Colectivo (DOCX → XML JATS)

Este documento describe la arquitectura, el modelo de clases y el flujo principal de conversión del sistema **Parser Colectivo**.

---

## 1. Diagrama de Componentes / Arquitectura del Sistema

```mermaid
flowchart TB
    subgraph Client["Frontend - React + Vite (frontend/src)"]
        App["App.jsx"]
        UI_Auth["AuthBar / AuthModal"]
        UI_Upload["UploadSection"]
        UI_Front["FrontEditorSection"]
        UI_Quality["QualityCenter"]
        UI_Viewer["XmlViewerSection"]
        UI_DB["DatabaseRecords"]
        UI_Admin["AdminPanel"]
        App --> UI_Auth
        App --> UI_Upload
        App --> UI_Front
        App --> UI_Quality
        App --> UI_Viewer
        App --> UI_DB
        App --> UI_Admin
    end

    subgraph Backend["Backend - Spring Boot 3.3 / Java 17"]
        subgraph Security["Seguridad y Configuración"]
            Filter["SecurityHardeningFilter (OWASP / Rate Limit)"]
            Guard["EditorAccessGuard"]
            TokenMgr["AuthTokenManager"]
            XmlSec["SecureXmlParserFactory"]
            Cors["CorsConfig"]
        end

        subgraph Controllers["Capa REST (Controllers)"]
            C_Auth["AuthController (/api/auth)"]
            C_Conv["ConvertController (/api/convert)"]
            C_Front["FrontEditController (/api/convert/*)"]
            C_Comp["ComplianceController (/api/compliance)"]
            C_Doc["DocumentoXmlController (/api/documentos)"]
            C_Art["ArticuloController (/api/articulos)"]
            C_Admin["AdminController (/api/admin)"]
            C_Jats["JatsEndpointController (/jats, /service/jats)"]
        end

        subgraph Services["Capa de Servicios"]
            S_Auth["AuthServiceImpl"]
            S_Conv["ConversionServiceImpl"]
            S_Front["FrontEditServiceImpl"]
            S_Comp["ComplianceValidationServiceImpl"]
            S_Doc["DocumentoXmlServiceImpl"]
            S_Art["ArticuloServiceImpl"]
            S_Pat["JatsPatternServiceImpl"]
        end

        subgraph Engine["Motor de Conversión DOCX - JATS"]
            Conv["DocxToJatsConverter"]
            P_Front["DocxFrontParser"]
            P_Body["DocxBodyParser"]
            P_Back["DocxBackParser"]
            B_Front["JatsFrontBuilder"]
            B_Body["JatsBodyBuilder"]
            B_Back["JatsBackBuilder"]
            ImgReg["ImageRegistry"]
            RunR["RunRenderer"]
            FrontEd["JatsFrontEditor"]
            Val["JatsValidator"]
        end

        subgraph Persistence["Repositorios JPA"]
            R_User["UsuarioRepository"]
            R_Art["ArticuloRepository"]
            R_Doc["DocumentoXmlRepository"]
            R_Img["ImagenArticuloRepository"]
        end
    end

    subgraph DB["Base de Datos (DataSourceFallbackConfig)"]
        MySQL[("MySQL (docx_jats_db :3306)")]
        H2[("H2 Embebida en disco (Fallback)")]
    end

    App -->|"HTTP / JSON + Multipart"| Filter
    Filter --> Controllers
    Controllers --> Guard
    Guard --> TokenMgr

    C_Auth --> S_Auth
    C_Conv --> S_Conv
    C_Front --> S_Front
    C_Comp --> S_Comp
    C_Doc --> S_Doc
    C_Art --> S_Art
    C_Jats --> S_Pat

    S_Conv --> Conv
    Conv --> P_Front
    Conv --> P_Body
    Conv --> P_Back
    Conv --> B_Front
    Conv --> B_Body
    Conv --> B_Back
    P_Body --> ImgReg
    P_Body --> RunR
    S_Front --> FrontEd
    S_Comp --> Val
    S_Comp --> XmlSec

    S_Auth --> R_User
    S_Art --> R_Art
    S_Art --> R_Img
    S_Doc --> R_Doc
    C_Admin --> R_User

    Persistence --> MySQL
    Persistence -.->|"Si MySQL no está disponible"| H2
```

---

## 2. Diagrama de Clases UML (Entidades y Motor de Conversión)

```mermaid
classDiagram
    class Usuario {
        +Long id
        +String username
        +String passwordHash
        +String nombreCompleto
        +String email
        +String rol
        +String doi
        +Boolean otraRevista
        +String orcid
        +Boolean activo
        +LocalDateTime fechaCreacion
    }

    class Articulo {
        +Long id
        +String nombreArchivo
        +String codigoArticulo
        +String titulo
        +String tipoContenido
        +Long tamanoBytes
        +String contenidoDocx
        +String contenidoTexto
        +String usuarioSubida
        +LocalDateTime fechaSubida
    }

    class DocumentoXml {
        +Long id
        +String nombreArchivo
        +String codigoArticulo
        +String contenidoXml
        +Boolean esValido
        +String usuarioCreador
        +Long articuloId
        +LocalDateTime fechaCreacion
    }

    class ImagenArticulo {
        +Long id
        +Long articuloId
        +String nombreArchivo
        +String mimeType
        +Long tamanoBytes
        +String contenidoBase64
        +LocalDateTime fechaCreacion
    }

    Usuario "1" --> "0..*" Articulo : sube
    Usuario "1" --> "0..*" DocumentoXml : crea
    Articulo "1" --> "0..*" DocumentoXml : origina
    Articulo "1" --> "0..*" ImagenArticulo : contiene

    class IDocxService {
        <<interface>>
        +validateDocx(filename, isEmpty)
        +preview(inputStream, filename) ConversionPreviewDto
        +convertFull(inputStream, filename) ConversionResult
        +convertToXmlBytes(inputStream, filename) byte[]
    }

    class IPackageExportService {
        <<interface>>
        +convertToZipPackage(inputStream, filename) byte[]
        +createZipPackage(result) byte[]
    }

    class IJatsDocumentConverter {
        <<interface>>
        +convert(docxStream, originalFilename) ConversionResult
    }

    class ConversionServiceImpl {
        -IJatsDocumentConverter converter
    }

    class DocxToJatsConverter {
        +convert(docxStream, originalFilename) ConversionResult
        -assembleArticle(frontXml, bodyXml, backXml) String
    }

    IDocxService <|.. ConversionServiceImpl
    IPackageExportService <|.. ConversionServiceImpl
    IJatsDocumentConverter <|.. DocxToJatsConverter
    ConversionServiceImpl --> IJatsDocumentConverter

    DocxToJatsConverter --> DocxFrontParser : usa
    DocxToJatsConverter --> DocxBodyParser : usa
    DocxToJatsConverter --> DocxBackParser : usa
    DocxToJatsConverter --> JatsFrontBuilder : construye front
    DocxToJatsConverter --> JatsBodyBuilder : construye body
    DocxToJatsConverter --> JatsBackBuilder : construye back
    DocxToJatsConverter --> ImageRegistry : extrae imágenes
    DocxToJatsConverter --> RunRenderer : renderiza runs
```

---

## 3. Diagrama de Secuencia (Conversión `.docx` → JATS XML)

```mermaid
sequenceDiagram
    actor Editor
    participant UI as Frontend (UploadSection / App.jsx)
    participant Filter as SecurityHardeningFilter
    participant Ctrl as ConvertController
    participant Guard as EditorAccessGuard
    participant Svc as ConversionServiceImpl
    participant Conv as DocxToJatsConverter
    participant Parsers as Front/Body/Back Parsers (Apache POI)

    Editor->>UI: Selecciona archivo .docx y solicita vista previa
    UI->>Filter: POST /api/convert/preview (Multipart + Bearer Token)
    Filter->>Ctrl: Pasa cabeceras OWASP y rate-limit
    Ctrl->>Guard: checkEditor(Authorization)
    Guard-->>Ctrl: Sesión ROLE_EDITOR válida
    Ctrl->>Svc: validateDocx() + preview(stream, filename)
    Svc->>Conv: convert(docxStream, filename)
    Conv->>Parsers: Parsea front, body, back e imágenes embebidas
    Parsers-->>Conv: JatsFrontBuilder, JatsBodyBuilder, JatsBackBuilder, ImageRegistry
    Conv-->>Svc: ConversionResult (XML + imágenes)
    Svc-->>Ctrl: ConversionPreviewDto (xml, imageCount)
    Ctrl-->>UI: 200 OK JSON
    UI-->>Editor: Muestra XML JATS y habilita edición de front / validación
```

