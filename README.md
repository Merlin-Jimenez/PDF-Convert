# PDF to DOCX Converter

Una aplicación web completa para convertir archivos PDF a documentos Word (.docx) con soporte para múltiples modos de conversión.

## 🎯 Características

- **Conversión PDF a DOCX/TXT** con interfaz web intuitiva
- **Soporte para múltiples archivos** (conversión por lotes)
- **Actualizaciones de progreso en tiempo real** vía WebSockets
- **Opciones de conversión flexibles:**
  - ✅ **Formato de salida**: Elige entre DOCX (documento de Word) o TXT (texto plano)
  - ✅ **Forzar OCR**: Útil para PDFs escaneados o basados en imágenes.
- **Detección automática** de PDFs digitales vs escaneados
- **Interfaz web moderna** con drag-and-drop
- **Descarga directa** de archivos generados individualmente
- **Soporte para OCR** con Tesseract para documentos escaneados

## 🛠️ Requisitos Previos

- Node.js v14+ 
- npm v6+
- LibreOffice (para conversión avanzada)
- Tesseract-OCR (opcional, para OCR)

## 📦 Instalación

### 1. Clonar el repositorio
```bash
git clone https://github.com/coopmaimon/ConversorPDF.git
cd ConversorPDF/src
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Configurar variables de entorno (opcional)
```bash
cp .env.example .env
```

### 4. Instalar herramientas externas (Windows/Linux/Mac)

**LibreOffice:**
- **Windows**: `winget install libreoffice` o descarga desde https://www.libreoffice.org
- **Linux**: `sudo apt-get install libreoffice`
- **Mac**: `brew install libreoffice`

**Tesseract-OCR (opcional):**
- **Windows**: `winget install UB-Mannheim.TesseractOCR`
- **Linux**: `sudo apt-get install tesseract-ocr`
- **Mac**: `brew install tesseract`

## 🚀 Uso

### Iniciar el servidor
```bash
npm start
```

El servidor estará disponible en: `http://localhost:3000`

### Uso de la interfaz web
1. Abre `http://localhost:3000` en tu navegador
2. Arrastra y suelta uno o varios PDFs, o haz clic para seleccionar
3. Configura las opciones de conversión deseadas:
    - **Convertir a:** Elige `DOCX` o `TXT`.
    - **Forzar OCR:** Marca si tus PDFs son escaneados o basados en imágenes.
4. Haz clic en "Convertir Archivos"
5. Observa el progreso en tiempo real para cada archivo
6. Descarga los archivos convertidos individualmente o todos a la vez (si la funcionalidad de descarga ZIP está implementada)

## 📁 Estructura del Proyecto

```
ConversorPDF/
├── src/
│   ├── public/              # Archivos frontend (HTML/CSS/JS)
│   ├── converters/          # Lógica de conversión
│   │   ├── advancedConverter.js
│   │   ├── basicConverter.js
│   │   └── index.js
│   ├── utils/               # Utilidades
│   │   ├── pdfConverter.js
│   │   ├── pdfDetector.js
│   │   ├── ocrProcessor.js
│   │   └── docxGenerator.js
│   ├── server.js            # Servidor Express
│   ├── config.js            # Configuración
│   └── package.json
├── .gitignore
└── README.md
```

## 🔧 Configuración

Las configuraciones automáticas se detectan en:
- **LibreOffice**: `C:\Program Files\LibreOffice` (Windows) o `/usr/bin/soffice` (Linux)
- **Tesseract**: `C:\Program Files\Tesseract-OCR` (Windows) o `/usr/bin/tesseract` (Linux)

Para rutas personalizadas, configura las variables de entorno:
```bash
LIBREOFFICE_PATH=/custom/path/soffice
TESSERACT_PATH=/custom/path/tesseract
```

## 📊 API Endpoints

- `GET /` - Interfaz web principal
- `GET /status` - Estado de los conversores disponibles
- `POST /convert` - Endpoint de conversión (multipart/form-data)
  - Soporta múltiples archivos (`files[]`)
  - Parámetros: `outputFormat` (docx/txt), `forceOcr` (true/false), `socketId` (para progreso en tiempo real)
  - Envía actualizaciones de progreso en tiempo real a través de **Socket.IO**., `socketId` (para progreso en tiempo real)
- `GET /download/:filename` - Descarga un archivo generado por su nombre

## 🔄 Flujo de Conversión

```mermaid
graph TD
    A[PDF/s Subido/s] --> B{Opciones de Usuario};
    B --> C{outputFormat = TXT?};

    C -- Sí --> D{Es escaneado?};
    D -- Sí --> E[OCR (Tesseract)];
    D -- No --> F[Extracción Directa de Texto];
    E --> G[TXT Generado];
    F --> G;

    C -- No (outputFormat = DOCX) --> H{Es escaneado?};
    H -- Sí --> I[OCR (Tesseract) -> DOCX];
    H -- No --> J{LibreOffice disponible?};
    J -- Sí --> K[Conversión LibreOffice -> DOCX];
    J -- No --> L[Conversor Básico (extracción texto/imágenes) -> DOCX];
    I --> M[DOCX Generado];
    K --> M;
    L --> M;

    G --> N[Archivos Convertidos ✅];
    M --> N;

    style A fill:#f9f,stroke:#333,stroke-width:2px;
    style B fill:#bbf,stroke:#333,stroke-width:2px;
    style C fill:#bbf,stroke:#333,stroke-width:2px;
    style D fill:#bbf,stroke:#333,stroke-width:2px;
    style E fill:#ccf,stroke:#333,stroke-width:2px;
    style F fill:#ccf,stroke:#333,stroke-width:2px;
    style G fill:#afa,stroke:#333,stroke-width:2px;
    style H fill:#bbf,stroke:#333,stroke-width:2px;
    style I fill:#ccf,stroke:#333,stroke-width:2px;
    style J fill:#bbf,stroke:#333,stroke-width:2px;
    style K fill:#ccf,stroke:#333,stroke-width:2px;
    style L fill:#ccf,stroke:#333,stroke-width:2px;
    style M fill:#afa,stroke:#333,stroke-width:2px;
    style N fill:#fc6,stroke:#333,stroke-width:2px;
```
*(Para visualizar el diagrama, se requiere un visor de Markdown compatible con Mermaid.js)*

## 🧪 Pruebas

```bash
# Probar estado de componentes
curl http://localhost:3000/status

# Probar conversión de un solo archivo a DOCX (simulando frontend)
curl -F "files=@/ruta/a/tu/archivo.pdf" \
     -F "outputFormat=docx" \
     -F "forceOcr=false" \
     -F "socketId=tu_socket_id_aqui" \
     http://localhost:3000/convert

# Probar conversión de un solo archivo a TXT (simulando frontend)
curl -F "files=@/ruta/a/tu/archivo.pdf" \
     -F "outputFormat=txt" \
     -F "forceOcr=true" \
     -F "socketId=tu_socket_id_aqui" \
     http://localhost:3000/convert

# Probar descarga
# Primero convierte un archivo y copia la URL de descarga (ej. /download/pdf-12345.docx)
# curl http://localhost:3000/download/nombre_del_archivo_generado.docx -o archivo_descargado.docx
```

## 🐛 Troubleshooting

### LibreOffice no se detecta
1. Verifica que está instalado: `soffice --version`
2. Configura la variable de entorno `LIBREOFFICE_PATH`

### Tesseract no se detecta
1. Verifica que está instalado: `tesseract --version`
2. Configura la variable de entorno `TESSERACT_PATH`

### Archivo de salida corrupto
- Asegúrate de que el PDF de entrada no esté dañado.
- Prueba con diferentes configuraciones de `outputFormat` o `forceOcr`.

## 📝 Logs y Debugging

El servidor muestra logs detallados de cada conversión, incluyendo el progreso por lote y por archivo.

## 📦 Dependencias Principales

- **express** - Framework web
- **multer** - Manejo de uploads
- **socket.io** - Comunicación en tiempo real
- **docx** - Generación de documentos Word
- **pdf-parse** - Análisis de PDFs
- **pdf-poppler** - Conversión PDF a imágenes
- **node-tesseract-ocr** - OCR
- **sharp** - Procesamiento de imágenes

## 👨‍💻 Autor

Proyecto desarrollado como aplicación reutilizable por coopmaimon

## 📄 Licencia

MIT

## 🤝 Contribuciones

Las contribuciones son bienvenidas. Por favor:
1. Fork el repositorio
2. Crea una rama con tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

## 📧 Soporte

Para reportar bugs o solicitar features, abre un issue en GitHub.

---

**Estado**: ✅ Funcional y estable
**Última actualización**: Diciembre 2025
