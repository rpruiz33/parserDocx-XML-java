# Especificación Detallada de Casos de Uso — Parser Colectivo

**Sistema:** Parser Colectivo (DOCX → JATS XML)  
**Metodología:** Plantilla estándar UML / Ingeniería de Software I (UNLa)  
**Diagrama asociado:** [DIAGRAMA_CASOS_DE_USO_UML.drawio](DIAGRAMA_CASOS_DE_USO_UML.drawio)

---

## CU-01: Convertir manuscrito DOCX a JATS XML

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-01` — Convertir manuscrito DOCX a JATS XML |
| **Actor Principal** | Editor (`ROLE_EDITOR`) |
| **Actores Secundarios** | Base de Datos (MySQL / H2) |
| **Descripción** | Permite al editor cargar un manuscrito científico en formato `.docx`, transformarlo automáticamente a XML JATS (SciELO SPS / NISO Z39.96), extraer sus imágenes embebidas y persistir los artefactos generados. |
| **Precondiciones** | 1. El usuario posee una sesión iniciada con rol `ROLE_EDITOR` y token Bearer vigente.<br>2. El archivo de entrada tiene extensión `.docx` y tamaño ≤ 25 MB. |
| **Postcondiciones** | 1. Se visualiza el XML JATS en el visor con conteo de líneas, tamaño e imágenes.<br>2. Se persisten en BD el manuscrito (`articulos`), las imágenes (`imagenes_articulo`) y el XML normalizado como `.xml` (`documentos_xml`). |

**Flujo Principal (Normal):**
1. El Editor arrastra o selecciona un archivo `.docx` en `UploadSection` y presiona **CONVERTIR Y PREVISUALIZAR**.
2. El sistema envía `POST /api/convert/preview` con el archivo `MultipartFile` y el token `Bearer`.
3. `EditorAccessGuard` valida el token y confirma que el rol es `ROLE_EDITOR`.
4. `ConversionServiceImpl.validateDocx()` verifica que el archivo no esté vacío y termine en `.docx`.
5. `DocxToJatsConverter` ejecuta el parseo en tres etapas (`DocxFrontParser` con `Cursor`, `DocxBodyParser` con `ImageRegistry`/`RunRenderer` y `DocxBackParser` con `inReferences`), ensambla el XML e inyecta los conteos reales (`fig-count`, `table-count`, `ref-count`).
6. `ComplianceValidationServiceImpl` audita el XML generado frente a las reglas PMC y SciELO.
7. El backend persiste el Word en Base64 + texto plano (`articulos`), las imágenes en Base64 (`imagenes_articulo`) y el XML (`documentos_xml` con extensión `.xml`).
8. El sistema retorna `ConversionPreviewDto` (`xml`, `imageCount`, `articuloId`) y renderiza el visor XML, el resumen de metadatos en modo lectura y el Centro de Calidad.

**Flujos Alternativos y Excepciones:**
- **E1 (Sin sesión o rol distinto a Editor):** En el paso 3, si no hay sesión (`401`) o el usuario es `ROLE_ADMIN` (`403`), el sistema bloquea la conversión y muestra un mensaje solicitando iniciar sesión como Editor.
- **E2 (Archivo inválido o vacío):** En el paso 4, si el archivo no es `.docx` o está vacío, el sistema responde `400 Bad Request` e informa el motivo sin procesar.
- **A1 (BD no disponible en autoguardado):** En el paso 7, si falla la persistencia, el sistema registra una advertencia en el log y retorna igualmente la vista previa del XML al Editor.

---

## CU-02: Editar metadatos en 4 Bloques (In-Place)

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-02` — Editar metadatos en 4 Bloques (In-Place) |
| **Actor Principal** | Editor (`ROLE_EDITOR`) |
| **Descripción** | Permite habilitar el modo edición sobre un XML ya convertido o cargado, aplicar plantillas editoriales y modificar metadatos del `<front>` directamente en el árbol DOM sin reprocesar el `.docx`. |
| **Precondiciones** | 1. El usuario está autenticado como `ROLE_EDITOR`.<br>2. Existe un XML JATS cargado en el espacio de trabajo. |
| **Postcondiciones** | 1. El árbol DOM del XML queda actualizado con los nuevos valores de los 4 Bloques y autores.<br>2. El sistema revalida la estructura (`JatsValidator`) y actualiza automáticamente la auditoría PMC/SciELO. |

**Flujo Principal (Normal):**
1. El Editor presiona **HABILITAR MODO EDICIÓN** en `FrontEditorSection`.
2. *(Opcional)* Selecciona una plantilla en la barra rápida: **Salud Colectiva (UNLa)** o **Revista Científica Multirevista** (limpia los campos institucionales y autores previos).
3. Modifica los campos deseados en los 5 bloques (Tipo de artículo, Estándares raíz DTD/SPS/idioma, Revista/ISSN/DOI, Fechas/Historial/Licencias CC, Títulos/Resúmenes/Palabras clave y Autores).
4. Presiona **APLICAR CAMBIOS AL XML**.
5. El frontend ejecuta `validateFrontMetadata()` verificando formatos (DOI, ISSN, ORCID, emails, fechas coherentes y campos obligatorios).
6. El sistema envía `POST /api/convert/apply-front` con `{ xml, front }`.
7. `JatsFrontEditor` parsea el XML mediante `SecureXmlParserFactory` (anti-XXE), actualiza los nodos `<article>`, `<journal-meta>` y `<article-meta>` y `JatsValidator` valida el resultado.
8. El backend retorna `FrontEditResult`; el frontend actualiza el visor XML y re-ejecuta `CU-03` (auditoría).

**Flujos Alternativos y Excepciones:**
- **A1 (Errores de validación en cliente):** En el paso 5, si faltan datos obligatorios o un formato es inválido, el sistema marca los campos en rojo, lista los errores y detiene el envío hasta que el Editor los corrija.
- **A2 (Edición directa de código XML):** Desde `XmlViewerSection` el Editor puede pasar a *Editor Directo*, modificar el XML crudo y presionar **Guardar y Sincronizar XML**; el cliente valida el XML con `DOMParser` y recarga los formularios del `<front>`.

---

## CU-03: Auditar conformidad PMC y SciELO

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-03` — Auditar conformidad PMC y SciELO |
| **Actor Principal** | Editor (`ROLE_EDITOR`) |
| **Actores Secundarios** | Stylecheckers Oficiales (PubMed Central / SciELO) |
| **Descripción** | Evalúa automáticamente el XML JATS contra el conjunto de reglas técnicas de PubMed Central (PMC) y SciELO Publishing Schema (SPS 1.9 / 1.10), calculando el porcentaje de efectividad y detallando errores y advertencias. |
| **Precondiciones** | Existe un documento XML JATS cargado en pantalla. |
| **Postcondiciones** | Se muestra el anillo de efectividad global, los porcentajes por estándar y el checklist desplegable de reglas cumplidas, advertencias (`WARNING`) y errores bloqueantes (`ERROR`). |

**Flujo Principal (Normal):**
1. Al finalizar una conversión (`CU-01`), una edición (`CU-02`) o al presionar **↻ Re-auditar**, el frontend envía `POST /api/compliance` con `{ xml }`.
2. `ComplianceValidationServiceImpl` parsea el XML de forma segura (`SecureXmlParserFactory`) y ejecuta los checks de PMC (`checksPmc`) y SciELO (`checksScielo`).
3. El sistema retorna `ComplianceReportDto` con `pmcApto`, `scieloApto` y las listas de `CheckItem`.
4. `QualityCenter` renderiza el anillo de porcentaje global, las barras de progreso por estándar y los botones para desplegar cada checklist.
5. *(Extensión)* El Editor copia el XML al portapapeles o abre los enlaces directos a **SciELO Stylechecker** / **PMC Stylechecker** para verificación externa.

**Flujos Alternativos y Excepciones:**
- **E1 (XML malformado o vacío):** Si el XML no puede parsearse, el servicio informa `pmcApto = false` / `scieloApto = false` o responde `400 Bad Request` si el campo `xml` está vacío.

---

## CU-04: Exportar XML o paquete ZIP

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-04` — Exportar XML o paquete ZIP |
| **Actor Principal** | Editor (`ROLE_EDITOR`) |
| **Descripción** | Permite descargar el documento XML JATS generado/editado o empaquetar `article.xml` junto con la carpeta `images/` en un archivo `.zip` listo para su uso autónomo (aparte de OJS). |
| **Precondiciones** | 1. El usuario está autenticado como `ROLE_EDITOR`.<br>2. Existe un XML en memoria o un `.docx` seleccionado. |
| **Postcondiciones** | El navegador descarga el archivo `<nombre>-jats.xml`, `<nombre>-jats-editado.xml` o `<nombre>-jats.zip`. |

**Flujo Principal (Normal):**
1. El Editor presiona **DESCARGAR XML JATS (.XML)**, **DESCARGAR XML EDITADO (.XML)** o solicita el paquete ZIP (`POST /api/convert/package`).
2. Para XML editado, el frontend envía `POST /api/convert/export-xml` con `{ xml, filename }` y `FrontEditServiceImpl` sanitiza el nombre y devuelve el flujo `application/xml`.
3. Para paquete ZIP, `ConversionServiceImpl.createZipPackage()` genera en memoria un `.zip` con `article.xml` en la raíz y los binarios de `ImageRegistry` bajo `images/`.
4. El navegador descarga el archivo resultante y muestra confirmación con el conteo de líneas.

**Flujos Alternativos y Excepciones:**
- **E1 (Sin permisos de Editor):** Si no hay sesión `ROLE_EDITOR`, el endpoint devuelve `401`/`403`.

---

## CU-05: Gestionar usuarios y métricas

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-05` — Gestionar usuarios y métricas |
| **Actor Principal** | Administrador (`ROLE_ADMIN` único) |
| **Descripción** | Permite al administrador único supervisar las métricas globales de conversión/conformidad y administrar el estado activo/inactivo de las cuentas de editores. |
| **Precondiciones** | El usuario inició sesión con el rol único `ROLE_ADMIN`. |
| **Postcondiciones** | Se visualizan las métricas actualizadas y, ante una baja de usuario, quedan invalidadas todas sus sesiones activas. |

**Flujo Principal (Normal):**
1. El Administrador accede automáticamente al `AdminPanel` tras autenticarse (las vistas de conversión/edición permanecen ocultas).
2. El sistema consulta `GET /api/admin/usuarios` y `GET /api/admin/resumen`.
3. `AdminController` calcula total de XMLs, promedio de efectividad global/PMC/SciELO, editores activos y administradores activos.
4. El Administrador visualiza los KPIs, gráficos de barras y la tabla de usuarios.
5. *(Extensión)* Presiona **Activar / Desactivar** sobre una cuenta de editor (`PATCH /api/admin/usuarios/{id}/activo`).
6. Si se desactiva la cuenta, `AdminController` invoca `AuthTokenManager.invalidateAllUserSessions(id)` cerrando todas sus sesiones vigentes.

**Flujos Alternativos y Excepciones:**
- **E1 (Intento de auto-desactivación):** Si el Administrador intenta desactivar su propia cuenta, `AdminController` responde `400 Bad Request`.
- **E2 (Intento de crear un segundo Administrador):** Cualquier petición `PATCH /api/admin/usuarios/{id}/rol` con `ROLE_ADMIN` es rechazada con `400 Bad Request` (`"Solo puede existir un único Administrador en el sistema."`).
- **E3 (Acceso por Editor o sin sesión):** `EditorAccessGuard.checkAdmin()` responde `403` o `401`.

---

## CU-06: Iniciar sesión

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-06` — Iniciar sesión |
| **Actor Principal** | Usuario (Editor o Administrador) |
| **Descripción** | Autentica al usuario mediante credenciales locales y emite un token Bearer con vigencia de 8 horas. |
| **Precondiciones** | La cuenta existe en la tabla `usuarios` y no ha excedido el Rate Limit (`15 req/min` por IP). |
| **Postcondiciones** | El cliente almacena el token y perfil en `localStorage` y habilita las vistas correspondientes al rol (`ROLE_EDITOR` o `ROLE_ADMIN`). |

**Flujo Principal (Normal):**
1. El usuario abre el modal de acceso, ingresa `username` (o `email`) y `password` y envía `POST /api/auth/login`.
2. `SecurityHardeningFilter` verifica el Rate Limit por IP e inyecta cabeceras `Cache-Control: no-store`.
3. `AuthServiceImpl.login()` busca el usuario, verifica el hash SHA-256 con sal (`verifyPassword`) y luego valida que `activo == true`.
4. `AuthTokenManager.createSessionToken()` genera un token aleatorio de 32 bytes con TTL de 8 horas y retorna `AuthResponse`.

**Flujos Alternativos y Excepciones:**
- **E1 (Credenciales incorrectas):** Responde `400 Bad Request` con mensaje genérico `"Credenciales incorrectas"`.
- **E2 (Cuenta desactivada):** Responde `403 Forbidden` únicamente tras validar contraseña correcta.
- **E3 (Rate Limit excedido):** Responde `429 Too Many Requests` y registra `[SECURITY-ALERT]`.

---

## CU-07: Registrar nueva cuenta de Editor

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-07` — Registrar nueva cuenta de Editor |
| **Actor Principal** | Editor (nuevo usuario) |
| **Descripción** | Permite crear una nueva cuenta editorial asignándole estrictamente el rol `ROLE_EDITOR`. |
| **Precondiciones** | El correo no debe estar registrado previamente; contraseña ≥ 6 caracteres; DOI válido. |
| **Postcondiciones** | Se crea el registro en `usuarios` con `rol = ROLE_EDITOR` y se inicia sesión automáticamente. |

**Flujo Principal (Normal):**
1. El usuario selecciona la pestaña **Registrarse**, completa `email`, `password`, `confirmPassword`, `doi` y opcionalmente marca **Pertenezco a otra revista** ingresando su `orcid`.
2. Envía `POST /api/auth/register`.
3. `AuthServiceImpl.register()` valida email, longitud de clave, formato del DOI y, si `otraRevista == true`, valida y normaliza el ORCID (`https://orcid.org/XXXX-XXXX-XXXX-XXXX`).
4. Verifica que el email no exista, genera el `username`, hashea la clave con SHA-256 + sal, persiste con rol fijo `ROLE_EDITOR` y emite token Bearer.

**Flujos Alternativos y Excepciones:**
- **E1 (Email ya existente):** Responde `400 Bad Request` con mensaje genérico (`"No se pudo completar el registro con los datos proporcionados."`) para evitar enumeración de correos.
- **E2 (Falta ORCID en otra revista):** Responde `400 Bad Request` solicitando formato válido de 16 dígitos.

---

## CU-08: Consultar, cargar y eliminar registros propios

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-08` — Consultar, cargar y eliminar registros propios |
| **Actor Principal** | Editor (`ROLE_EDITOR`) / Administrador (`ROLE_ADMIN` solo lectura/borrado) |
| **Descripción** | Permite listar los registros persistidos en `documentos_xml` y `articulos`, recargar un XML en el visor/editor, descargar el `.xml` o `.docx` original o eliminar un registro previa confirmación. |
| **Precondiciones** | Sesión autenticada válida. |
| **Postcondiciones** | Si se carga un XML, se pueblan el visor y el editor de metadatos; si se elimina, se remueve de la BD manteniendo integridad referencial. |

**Flujo Principal (Normal):**
1. Al iniciar sesión, el frontend consulta `GET /api/documentos` y `GET /api/articulos`.
2. El backend filtra los listados por `usuarioCreador` / `usuarioSubida` si el rol es `ROLE_EDITOR` (el `ROLE_ADMIN` ve el listado global).
3. El usuario puede presionar **Cargar** (`GET /api/documentos/{id}`), **Descargar** (`GET /api/documentos/{id}/xml` o `GET /api/articulos/{id}/docx`) o **✕ Eliminar** (previo `window.confirm()`).
4. En cada acceso por ID, el controlador verifica `tieneAcceso(session, recurso)`.

**Flujos Alternativos y Excepciones:**
- **E1 (Intento de acceso IDOR a recurso ajeno):** Si un Editor intenta leer, descargar o borrar un `id` perteneciente a otro usuario, el backend responde `403 Forbidden`.

---

## CU-09: Consultar XML patrón por articleId (`/jats`)

| Campo | Detalle |
| :--- | :--- |
| **Código / Nombre** | `CU-09` — Consultar XML patrón por articleId |
| **Actor Principal** | Sistemas Externos (OJS / SciELO / PMC) |
| **Descripción** | Expone endpoints REST para recuperar artículos patrón normalizados desde `archivosXMLPatron/` según su identificador. |
| **Precondiciones** | Existe un archivo patrón coincidente en `archivosXMLPatron/`. |
| **Postcondiciones** | Se devuelve el XML JATS normalizado y validado contra `JatsValidator`. |

**Flujo Principal (Normal):**
1. El sistema consumidor realiza `GET /jats/{articleId}` o `POST /jats` con `{ "articleId": "..." }`.
2. `JatsPatternServiceImpl` escanea dinámicamente `archivosXMLPatron/`, normaliza la lógica de financiamiento (`supported-by` vs `award-group`) y valida el XML con `JatsValidator`.
3. Retorna el archivo XML adjunto con HTTP `200 OK`.

**Flujos Alternativos y Excepciones:**
- **E1 (ID inexistente):** Si no hay coincidencia en `archivosXMLPatron/`, retorna `404 Not Found` o `400 Bad Request`.

