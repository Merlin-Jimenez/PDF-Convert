const { exec } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const fs = require('fs');
const { detectPdfType } = require('../utils/pdfDetector');
const { processPdfWithOcr, cleanupOcrTemp } = require('../utils/ocrProcessor');
const { generateDocxFromOcrPages } = require('../utils/docxGenerator');
const config = require('../config');

const execAsync = promisify(exec);

/**
 * CONVERSOR AVANZADO
 * Usa LibreOffice para PDFs digitales y Tesseract OCR para PDFs escaneados
 * Similar a la calidad de iLovePDF
 */
class AdvancedConverter {
  constructor() {
    this.name = 'AdvancedConverter';
  }

  /**
   * Convierte un PDF a DOCX usando el método avanzado
   * @param {string} pdfPath - Ruta al archivo PDF
   * @param {string} outputPath - Ruta donde guardar el DOCX
   * @returns {Promise<Object>} - Resultado de la conversión
   */
  async convert(pdfPath, outputPath, outputFormat = 'docx') {
    const startTime = Date.now();
    console.log(`\n🚀 Iniciando conversión avanzada: ${path.basename(pdfPath)} a ${outputFormat.toUpperCase()}`);

    try {
      // Paso 1: Detectar tipo de PDF
      console.log('🔍 Analizando tipo de PDF...');
      const pdfInfo = await detectPdfType(pdfPath);
      
      console.log(`📊 Análisis:
  - Páginas: ${pdfInfo.pageCount}
  - Caracteres: ${pdfInfo.textLength}
  - Densidad de texto: ${pdfInfo.textDensityPerPage} chars/página
  - Porcentaje de texto: ${pdfInfo.textPercentage}%
  - ¿Es escaneado?: ${pdfInfo.isScanned ? 'SÍ' : 'NO'}`);

      let result;

      if (outputFormat === 'txt') {
        console.log('📄 Formato de salida TXT solicitado. Extrayendo texto...');
        // Si es TXT, priorizamos la extracción de texto, con OCR si es escaneado.
        if (pdfInfo.isScanned) {
          result = await this.convertWithOcr(pdfPath, outputPath, startTime, outputFormat);
        } else {
          // Para PDFs digitales, podemos extraer el texto directamente sin OCR, o con OCR si es el modo avanzado.
          // Aquí optamos por la extracción directa para TXT si no es escaneado
          const extractedText = await extractTextFromPdf(pdfPath);
          fs.writeFileSync(outputPath, extractedText, 'utf8');
          const duration = ((Date.now() - startTime) / 1000).toFixed(2);
          result = {
            success: true,
            method: 'advanced-text-extraction',
            outputPath,
            duration,
            textLength: extractedText.length,
            message: 'PDF convertido a texto plano (extracción directa)'
          };
        }
      } else { // outputFormat === 'docx'
        if (pdfInfo.isScanned) {
          // PDF escaneado → usar OCR para DOCX
          console.log('📸 PDF escaneado detectado, usando OCR para DOCX...');
          result = await this.convertWithOcr(pdfPath, outputPath, startTime, outputFormat);
        } else if (config.libreoffice.available) {
          // PDF digital → usar LibreOffice para DOCX
          console.log('📄 PDF digital detectado, usando LibreOffice para DOCX...');
          try {
            result = await this.convertWithLibreOffice(pdfPath, outputPath, startTime, outputFormat);
          } catch (libreError) {
            // Si LibreOffice falla, usar conversor básico como fallback
            console.log('⚠️  LibreOffice falló, usando conversor básico para DOCX...');
            const BasicConverter = require('./basicConverter');
            const basicConverter = new BasicConverter();
            result = await basicConverter.convert(pdfPath, outputPath, outputFormat);
          }
        } else {
          // Fallback a básico
          console.log('📄 Usando conversor básico para DOCX...');
          const BasicConverter = require('./basicConverter');
          const basicConverter = new BasicConverter();
          result = await basicConverter.convert(pdfPath, outputPath, outputFormat);
        }
      }
      return result;
    } catch (error) {
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      console.error('❌ Error en conversión avanzada:', error.message);
      
      return {
        success: false,
        method: 'advanced-converter',
        error: error.message,
        duration
      };
    }
  }

  /**
   * Convierte PDF digital usando LibreOffice
   * @param {string} pdfPath - Ruta al archivo PDF
   * @param {string} outputPath - Ruta donde guardar el archivo de salida
   * @param {number} startTime - Timestamp de inicio
   * @param {string} outputFormat - Formato de salida deseado ('docx', 'txt')
   * @returns {Promise<Object>} - Resultado de la conversión
   */
  async convertWithLibreOffice(pdfPath, outputPath, startTime, outputFormat) {
    if (!config.libreoffice.available) {
      throw new Error('LibreOffice no está disponible. Instálalo o usa el modo básico.');
    }

    try {
      console.log(`⚙️  Ejecutando LibreOffice en modo headless para ${outputFormat.toUpperCase()}...`);
      
      const outputDir = path.dirname(outputPath);
      const pdfBaseName = path.basename(pdfPath, '.pdf');
      const libreOfficeOutputExtension = outputFormat === 'docx' ? 'docx:"MS Word 2007 XML"' : 'txt';
      const expectedOutput = path.join(outputDir, `${pdfBaseName}.${outputFormat}`);

      const command = `"${config.libreoffice.path}" --headless --convert-to ${libreOfficeOutputExtension} --outdir "${outputDir}" --norestore --invisible "${pdfPath}"`;
      
      console.log(`Ejecutando LibreOffice: ${command}`);
      
      const { stdout, stderr } = await execAsync(command, {
        timeout: 180000, // 3 minutos de timeout
        maxBuffer: 10 * 1024 * 1024,
        shell: 'cmd.exe'
      });

      if (stderr && stderr.trim()) {
        console.log('LibreOffice stderr:', stderr.substring(0, 500));
      }
      if (stdout && stdout.trim()) {
        console.log('LibreOffice stdout:', stdout.substring(0, 500));
      }

      await new Promise(resolve => setTimeout(resolve, 1000));

      let generatedFile = null;
      
      if (fs.existsSync(expectedOutput)) {
        generatedFile = expectedOutput;
        console.log('✓ Archivo generado por LibreOffice encontrado:', generatedFile);
      } else {
        // Buscar archivos recientes con la extensión correcta
        const files = fs.readdirSync(outputDir)
          .filter(f => f.endsWith(`.${outputFormat}`))
          .map(f => ({
            name: f,
            path: path.join(outputDir, f),
            time: fs.statSync(path.join(outputDir, f)).mtimeMs
          }))
          .sort((a, b) => b.time - a.time);
        
        if (files.length > 0) {
          generatedFile = files[0].path;
          console.log(`✓ Archivo ${outputFormat.toUpperCase()} encontrado en directorio:`, generatedFile);
        }
      }

      if (!generatedFile || !fs.existsSync(generatedFile)) {
        throw new Error(`LibreOffice no generó el archivo ${outputFormat.toUpperCase()}. Verifica que el PDF sea válido.`);
      }

      if (generatedFile !== outputPath) {
        fs.renameSync(generatedFile, outputPath);
      }

      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      
      console.log(`✅ Conversión con LibreOffice a ${outputFormat.toUpperCase()} completada en ${duration}s`);
      
      return {
        success: true,
        method: 'libreoffice',
        outputPath,
        duration,
        message: `PDF convertido a ${outputFormat.toUpperCase()} usando LibreOffice`
      };
    } catch (error) {
      throw new Error(`Error en conversión con LibreOffice: ${error.message}`);
    }
  }

  /**
   * Convierte PDF escaneado usando OCR
   * @param {string} pdfPath - Ruta al archivo PDF
   * @param {string} outputPath - Ruta donde guardar el archivo de salida
   * @param {number} startTime - Timestamp de inicio
   * @param {string} outputFormat - Formato de salida deseado ('docx', 'txt')
   * @returns {Promise<Object>} - Resultado de la conversión
   */
  async convertWithOcr(pdfPath, outputPath, startTime, outputFormat) {
    if (!config.tesseract.available) {
      throw new Error('Tesseract OCR no está disponible. Instálalo o usa el modo básico.');
    }

    const tempDir = path.join(config.directories.temp, `ocr_${Date.now()}`);

    try {
      // Procesar PDF con OCR
      const ocrResults = await processPdfWithOcr(pdfPath, tempDir);
      
      let finalOutputMessage;
      if (outputFormat === 'docx') {
        // Generar DOCX desde resultados OCR
        console.log('📝 Generando DOCX desde resultados OCR...');
        await generateDocxFromOcrPages(ocrResults, outputPath);
        finalOutputMessage = 'PDF escaneado convertido a DOCX usando Tesseract OCR';
      } else if (outputFormat === 'txt') {
        // Generar TXT desde resultados OCR
        console.log('📝 Generando TXT desde resultados OCR...');
        const fullText = ocrResults.map(page => page.text).join('\n\n');
        fs.writeFileSync(outputPath, fullText, 'utf8');
        finalOutputMessage = 'PDF escaneado convertido a TXT usando Tesseract OCR';
      } else {
        throw new Error(`Formato de salida '${outputFormat}' no soportado por OCR.`);
      }
      
      // Limpiar archivos temporales
      cleanupOcrTemp(tempDir);
      
      const duration = ((Date.now() - startTime) / 1000).toFixed(2);
      const totalChars = ocrResults.reduce((sum, page) => sum + page.text.length, 0);
      
      console.log(`✅ Conversión con OCR a ${outputFormat.toUpperCase()} completada en ${duration}s`);
      console.log(`   Total de caracteres extraídos: ${totalChars}`);
      
      return {
        success: true,
        method: 'tesseract-ocr',
        outputPath,
        duration,
        pageCount: ocrResults.length,
        textLength: totalChars,
        message: finalOutputMessage
      };
    } catch (error) {
      // Limpiar en caso de error
      if (fs.existsSync(tempDir)) {
        cleanupOcrTemp(tempDir);
      }
      
      throw error;
    }
  }

  /**
   * Verifica si el conversor avanzado está disponible
   * @returns {boolean}
   */
  isAvailable() {
    return config.libreoffice.available || config.tesseract.available;
  }

  /**
   * Retorna las capacidades disponibles
   * @returns {Object}
   */
  getCapabilities() {
    return {
      libreoffice: config.libreoffice.available,
      ocr: config.tesseract.available
    };
  }
}

module.exports = AdvancedConverter;