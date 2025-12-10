// src/public/ui.js

/**
 * Formatea el tamaño de un archivo de bytes a un formato legible.
 * @param {number} bytes - El tamaño del archivo en bytes.
 * @returns {string} El tamaño del archivo formateado.
 */
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Crea el elemento HTML para un archivo en la lista de subida.
 * @param {File} file - El objeto de archivo.
 * @param {number} index - El índice del archivo en la lista.
 * @returns {HTMLElement} El elemento de la lista (`<li>`) para el archivo.
 */
export function createFileListElement(file, index) {
    const li = document.createElement('li');
    li.classList.add('file-list-item');
    li.dataset.fileIndex = index;

    li.innerHTML = `
        <div class="file-item-icon">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M5.625 1.5c-1.036 0-1.875.84-1.875 1.875v17.25c0 1.035.84 1.875 1.875 1.875h12.75c1.035 0 1.875-.84 1.875-1.875V8.813a1.5 1.5 0 0 0-.44-1.06l-5.437-5.438a1.5 1.5 0 0 0-1.06-.44H5.625Z" /></svg>
        </div>
        <div class="file-item-details">
            <p class="file-item-name">${file.name}</p>
            <p class="file-item-size">${formatFileSize(file.size)}</p>
        </div>
        <button type="button" class="file-item-remove-btn" data-index="${index}">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M6.32 6.32a.75.75 0 0 1 1.06 0L12 10.94l4.62-4.62a.75.75 0 1 1 1.06 1.06L13.06 12l4.62 4.62a.75.75 0 1 1-1.06 1.06L12 13.06l-4.62 4.62a.75.75 0 0 1-1.06-1.06L10.94 12 6.32 7.38a.75.75 0 0 1 0-1.06Z" /></svg>
        </button>
    `;
    return li;
}

/**
 * Crea el elemento HTML para un resultado de conversión en la lista de resultados.
 * @param {object} result - El objeto de resultado de la conversión.
 * @returns {HTMLElement} El elemento de la lista (`<li>`) para el resultado.
 */
export function createResultListElement(result) {
    const li = document.createElement('li');
    li.classList.add('result-list-item');
    li.classList.toggle('result-item-success', result.success);
    li.classList.toggle('result-item-error', !result.success);

    const statusIcon = result.success 
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25Zm-1.72 6.97a.75.75 0 1 0-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 1 0 1.06 1.06L12 13.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L13.06 12l1.72-1.72a.75.75 0 1 0-1.06-1.06L12 10.94l-1.72-1.72Z" clip-rule="evenodd" /></svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25Zm-1.72 6.97a.75.75 0 1 0-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 1 0 1.06 1.06L12 13.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L13.06 12l1.72-1.72a.75.75 0 1 0-1.06-1.06L12 10.94l-1.72-1.72Z" clip-rule="evenodd" /></svg>`;
    
    const downloadButton = result.success
        ? `<button type="button" class="download-item-btn" data-output-path="${result.outputPath}">Descargar</button>`
        : '';

    li.innerHTML = `
        <div class="result-item-icon">${statusIcon}</div>
        <div class="result-item-details">
            <p class="result-item-name">${result.originalName}</p>
            <p class="result-item-message">${result.message}</p>
        </div>
        ${downloadButton}
    `;

    return li;
}
