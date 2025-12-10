const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const http = require('http'); // Import http module
const { Server } = require('socket.io'); // Import Server from socket.io

// Configurar UTF-8 para consola en Windows
if (process.platform === 'win32') {
  process.stdout.setEncoding('utf8');
  process.stderr.setEncoding('utf8');
}

const config = require('./config');
const ConverterOrchestrator = require('./converters');

const app = express();
const httpServer = http.createServer(app); // Create HTTP server
const io = new Server(httpServer, { // Initialize socket.io with CORS
  cors: {
    origin: "*", // Adjust as per your frontend URL
    methods: ["GET", "POST"]
  }
});
const orchestrator = new ConverterOrchestrator();

// Configuración de multer para subida de archivos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, config.directories.upload);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'pdf-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB límite por archivo
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos PDF'));
    }
  }
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir archivos estáticos
app.use(express.static(path.join(__dirname, 'public')));

// ==================== RUTAS ====================

/**
 * GET /
 * Sirve la página principal
 */
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/**
 * GET /status
 * Estado del sistema y conversores disponibles
 */
app.get('/status', (req, res) => {
  const status = orchestrator.getStatus();
  
  res.json({
    status: 'ok',
    config: {
      mode: config.conversionMode,
      libreoffice: config.libreoffice.available,
      tesseract: config.tesseract.available
    },
    converters: status
  });
});

/**
 * GET /health
 * Health check
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

/**
 * POST /convert
 * Convierte uno o varios PDFs a DOCX o TXT
 * 
 * Body:
 * - files: archivos PDF (multipart/form-data, se pueden enviar varios)
 * - outputFormat: 'docx' o 'txt' (por defecto 'docx')
 * - forceOcr: 'true' o 'false' (opcional, para forzar OCR)
 * - socketId: ID del socket del cliente para actualizaciones de progreso en tiempo real
 */
app.post('/convert', upload.array('files', 10), async (req, res) => {
    const startTime = Date.now();
    const { outputFormat, forceOcr, socketId } = req.body;
    const clientSocket = io.sockets.sockets.get(socketId);

    if (!req.files || req.files.length === 0) {
        if (clientSocket) clientSocket.emit('conversion_error', { message: 'No se proporcionaron archivos PDF' });
        return res.status(400).json({ success: false, message: 'No se proporcionaron archivos PDF' });
    }

    if (!clientSocket) {
      console.warn(`No se encontró socket con ID: ${socketId}. No se enviará progreso en tiempo real.`);
    }

    const totalFiles = req.files.length;
    const results = [];

    console.log('\n' + '='.repeat(70));
    console.log(`🔄 NUEVA SOLICITUD DE CONVERSIÓN POR LOTE (${totalFiles} archivos)`);
    console.log('='.repeat(70));

    for (let i = 0; i < totalFiles; i++) {
        const file = req.files[i];
        const originalName = file.originalname;
        const pdfPath = file.path;
        const outputExtension = `.${outputFormat || 'docx'}`;
        const outputFilename = `${path.basename(originalName, '.pdf')}_${Date.now()}${outputExtension}`;
        const outputPath = path.join(config.directories.output, outputFilename);
        
        console.log(`--- Procesando (${i + 1}/${totalFiles}): ${originalName} ---`);
        if (clientSocket) {
            clientSocket.emit('conversion_progress', {
                fileIndex: i,
                filename: originalName,
                progress: 0,
                status: `Iniciando ${originalName}...`,
                totalFiles,
            });
        }

        try {
            let mode = 'auto';
            if (forceOcr === 'true') {
                mode = 'advanced';
            }

            // Aquí se podría implementar un progreso más granular si el orquestador lo soportara
            const result = await orchestrator.convert(pdfPath, outputPath, mode, outputFormat);

            if (result.success) {
                console.log(`✅ Éxito: ${originalName} -> ${outputFilename}`);
                results.push({
                    success: true,
                    fileIndex: i,
                    originalName,
                    outputPath: `/download/${path.basename(outputPath)}`,
                    ...result,
                });
                if (clientSocket) {
                    clientSocket.emit('conversion_progress', {
                        fileIndex: i,
                        filename: originalName,
                        progress: 100,
                        status: `${originalName} completado.`,
                        totalFiles,
                    });
                }
            } else {
                console.log(`❌ Fallo: ${originalName} - ${result.error}`);
                results.push({
                    success: false,
                    fileIndex: i,
                    originalName,
                    message: result.error,
                    method: result.method,
                });
                if (clientSocket) {
                    clientSocket.emit('conversion_progress', {
                        fileIndex: i,
                        filename: originalName,
                        progress: 100,
                        status: `${originalName} fallido.`,
                        error: result.error,
                        totalFiles,
                    });
                }
            }
        } catch (error) {
            console.error(`❌ ERROR CRÍTICO procesando ${originalName}:`, error.message);
            results.push({
                success: false,
                fileIndex: i,
                originalName,
                message: `Error crítico del servidor: ${error.message}`,
            });
            if (clientSocket) {
                clientSocket.emit('conversion_progress', {
                    fileIndex: i,
                    filename: originalName,
                    progress: 100,
                    status: `${originalName} error crítico.`,
                    error: error.message,
                    totalFiles,
                });
            }
        } finally {
          if (fs.existsSync(pdfPath)) {
            try {
              fs.unlinkSync(pdfPath);
            } catch (e) {
              console.error('Error eliminando archivo temporal PDF:', e.message);
            }
          }
        }
    }

    const totalDuration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log('\n' + '='.repeat(70));
    console.log(`✨ LOTE COMPLETADO en ${totalDuration}s`);
    console.log('='.repeat(70) + '\n');
    
    // Emitir evento de finalización para todos los archivos
    if (clientSocket) {
        clientSocket.emit('conversion_complete', { results, totalDuration });
    }

    res.json(results);
});

/**
 * GET /download/:filename
 * Descarga un archivo generado
 */
app.get('/download/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(config.directories.output, filename);
  
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      error: 'Archivo no encontrado'
    });
  }
  
  res.download(filePath, filename, (err) => {
    if (err) {
      console.error('Error enviando archivo:', err);
    }
    
    // Limpiar archivos después de enviar
    setTimeout(() => {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch (e) {
        console.error('Error eliminando archivo:', e.message);
      }
    }, 2000);
  });
});

// Manejo de errores
app.use((err, req, res, next) => {
  console.error('Error en servidor:', err);
  
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'El archivo es demasiado grande (máximo 50MB por archivo)'
      });
    }
  }
  
  res.status(500).json({
    error: 'Error interno del servidor',
    details: err.message
  });
});

// Iniciar servidor
const PORT = config.port;
httpServer.listen(PORT, () => { // Changed app.listen to httpServer.listen
  console.log('\n' + '='.repeat(70));
  console.log('🚀 SERVIDOR PDF TO DOCX CONVERTERR');
  console.log('='.repeat(70));
  console.log(`📡 Servidor ejecutándose en http://localhost:${PORT}`);
  console.log(`📋 Modo de conversión: ${config.conversionMode.toUpperCase()}`);
  console.log('\n📊 Estado de componentes:');
  console.log(`   - Conversor básico: ✅ DISPONIBLE`);
  console.log(`   - LibreOffice: ${config.libreoffice.available ? '✅ DISPONIBLE' : '❌ NO DISPONIBLE'}`);
  console.log(`   - Tesseract OCR: ${config.tesseract.available ? '✅ DISPONIBLE' : '❌ NO DISPONIBLE'}`);
  console.log('\n📍 Endpoints disponibles:');
  console.log(`   - GET  /          → Información del sistema`);
  console.log(`   - GET  /status    → Estado de conversores`);
  console.log(`   - POST /convert   → Convertir PDF a DOCX/TXT (soporta múltiples archivos)`);
  console.log(`   - GET  /download/:filename → Descargar archivo convertido`);
  console.log('='.repeat(70) + '\n');
});