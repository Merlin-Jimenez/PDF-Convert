// script.js
import { createFileListElement, createResultListElement } from './ui.js';

// --- SOCKET.IO ---
const socket = io(); // Connect to the socket.io server

// --- STATE MANAGEMENT ---
let files = [];
let isConverting = false;
let currentProgress = {}; // To store progress for each file

// --- DOM ELEMENTS ---
const dom = {
    uploadSection: document.getElementById('uploadSection'),
    uploadArea: document.getElementById('uploadArea'),
    fileInput: document.getElementById('fileInput'),
    selectFileBtn: document.getElementById('selectFileBtn'),
    
    conversionWorkflow: document.getElementById('conversionWorkflow'),
    fileList: document.getElementById('fileList'),
    addFilesBtn: document.getElementById('addFilesBtn'),
    
    outputFormat: document.getElementById('outputFormat'),
    forceOcr: document.getElementById('forceOcr'),
    convertBtn: document.getElementById('convertBtn'),

    progressSection: document.getElementById('progressSection'),
    progressTitle: document.getElementById('progressTitle'),
    progressStatus: document.getElementById('progressStatus'),
    progressBarFill: document.getElementById('progressBarFill'),
    progressPercent: document.getElementById('progressPercent'),

    resultsSection: document.getElementById('resultsSection'),
    resultList: document.getElementById('resultList'),
    downloadAllBtn: document.getElementById('downloadAllBtn'),
    convertMoreBtn: document.getElementById('convertMoreBtn'),

    errorSection: document.getElementById('errorSection'),
    errorMessage: document.getElementById('errorMessage'),
    retryBtn: document.getElementById('retryBtn'),
};

// --- EVENT LISTENERS ---
function setupEventListeners() {
    dom.selectFileBtn.addEventListener('click', () => dom.fileInput.click());
    dom.addFilesBtn.addEventListener('click', () => dom.fileInput.click());
    dom.uploadArea.addEventListener('click', () => dom.fileInput.click());
    
    dom.fileInput.addEventListener('change', handleFileSelect);

    dom.uploadArea.addEventListener('dragover', handleDragOver);
    dom.uploadArea.addEventListener('dragleave', handleDragLeave);
    dom.uploadArea.addEventListener('drop', handleDrop);

    dom.fileList.addEventListener('click', handleFileListItemClick);
    dom.convertBtn.addEventListener('click', startConversion);

    dom.convertMoreBtn.addEventListener('click', resetToInitialState);
    dom.retryBtn.addEventListener('click', resetToInitialState);

    socket.on('conversion_progress', updateFileProgress);
    socket.on('conversion_complete', displayResults);
    socket.on('conversion_error', (data) => displayError(data.message || 'Error desconocido del servidor.'));
}

// --- UI UPDATE FUNCTIONS ---
function renderFileList() {
    dom.fileList.innerHTML = '';
    if (files.length > 0) {
        files.forEach((file, index) => {
            const fileElement = createFileListElement(file, index);
            dom.fileList.appendChild(fileElement);
        });
        dom.uploadSection.style.display = 'none';
        dom.conversionWorkflow.style.display = 'block';
    } else {
        dom.uploadSection.style.display = 'block';
        dom.conversionWorkflow.style.display = 'none';
    }
}

function resetToInitialState() {
    files = [];
    isConverting = false;
    currentProgress = {};
    renderFileList();
    dom.resultsSection.style.display = 'none';
    dom.errorSection.style.display = 'none';
    dom.progressSection.style.display = 'none';
    dom.convertBtn.disabled = false;
    dom.convertBtn.textContent = 'Convertir Archivos';
    dom.progressBarFill.style.width = '0%';
    dom.progressPercent.textContent = '0%';
    dom.progressStatus.textContent = 'Iniciando proceso...';
}

// --- FILE HANDLING ---
function handleFileSelect(e) {
    const newFiles = Array.from(e.target.files);
    addFiles(newFiles);
    // Reset file input to allow selecting the same file again
    dom.fileInput.value = '';
}

function addFiles(newFiles) {
    const pdfFiles = newFiles.filter(file => file.type === 'application/pdf');
    // Prevent duplicates
    pdfFiles.forEach(file => {
        if (!files.some(f => f.name === file.name && f.size === file.size)) {
            files.push(file);
        }
    });
    renderFileList();
}

function removeFile(index) {
    files.splice(index, 1);
    renderFileList();
}

function handleFileListItemClick(e) {
    if (e.target.closest('.file-item-remove-btn')) {
        const index = parseInt(e.target.closest('.file-item-remove-btn').dataset.index, 10);
        removeFile(index);
    }
}

// --- DRAG AND DROP ---
function handleDragOver(e) {
    e.preventDefault();
    dom.uploadArea.classList.add('dragover');
}
function handleDragLeave(e) {
    e.preventDefault();
    dom.uploadArea.classList.remove('dragover');
}
function handleDrop(e) {
    e.preventDefault();
    dom.uploadArea.classList.remove('dragover');
    const droppedFiles = Array.from(e.dataTransfer.files);
    addFiles(droppedFiles);
}

// --- CONVERSION LOGIC ---
async function startConversion() {
    if (files.length === 0 || isConverting) return;

    isConverting = true;
    dom.convertBtn.disabled = true;
    dom.conversionWorkflow.style.display = 'none';
    dom.progressSection.style.display = 'block';

    const formData = new FormData();
    files.forEach(file => {
        formData.append('files', file);
    });
    formData.append('outputFormat', dom.outputFormat.value);
    formData.append('forceOcr', dom.forceOcr.checked);
    formData.append('socketId', socket.id); // Send socket ID for progress updates

    try {
        dom.progressStatus.textContent = 'Subiendo archivos...';

        // We use fetch for the initial upload and response, but progress is via socket.io
        const response = await fetch('/convert', {
            method: 'POST',
            body: formData,
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || `Error del servidor: ${response.status}`);
        }

        // The actual results will be received via 'conversion_complete' socket event
        // We're just waiting for the server to acknowledge the request
        const responseJson = await response.json(); 
        console.log('Server acknowledged conversion request:', responseJson);

    } catch (error) {
        console.error('Error en la conversión:', error);
        displayError(error.message);
        isConverting = false;
        dom.progressSection.style.display = 'none';
        dom.convertBtn.disabled = false;
    }
}

function updateFileProgress(data) {
    currentProgress[data.fileIndex] = data;

    // Update overall progress bar (simple average)
    let totalProgress = 0;
    for (let i = 0; i < data.totalFiles; i++) {
        totalProgress += (currentProgress[i] ? currentProgress[i].progress : 0);
    }
    const overallPercent = Math.round(totalProgress / data.totalFiles);
    
    dom.progressBarFill.style.width = `${overallPercent}%`;
    dom.progressPercent.textContent = `${overallPercent}%`;
    dom.progressStatus.textContent = data.status || `Procesando ${data.filename}...`;

    // Optionally, update individual file progress in the file list if desired
    // This would require modifying createFileListElement to include a progress indicator
}


// --- RESULT & ERROR DISPLAY ---
function displayResults(data) {
    console.log('Resultados recibidos:', data);
    const results = data.results;
    dom.resultList.innerHTML = '';
    results.forEach(result => {
        const resultElement = createResultListElement(result);
        dom.resultList.appendChild(resultElement);
    });
    dom.resultsSection.style.display = 'block';
    dom.progressSection.style.display = 'none';

    // Add event listeners for individual download buttons
    dom.resultList.querySelectorAll('.download-item-btn').forEach(button => {
        button.addEventListener('click', () => {
            const downloadUrl = button.dataset.outputPath; // outputPath is now a URL
            console.log('Intentando descargar:', downloadUrl);
            window.location.href = downloadUrl;
        });
    });

    // Handle download all (if implemented)
    // dom.downloadAllBtn.addEventListener('click', downloadAllFiles);
}

function displayError(message) {
    dom.progressSection.style.display = 'none';
    dom.errorSection.style.display = 'block';
    dom.resultsSection.style.display = 'none';
    dom.errorMessage.textContent = message;
    isConverting = false;
    dom.convertBtn.disabled = false;
}


// --- INITIALIZATION ---
function init() {
    console.log('Aplicación de conversión de PDF inicializada.');
    setupEventListeners();
    resetToInitialState();
}

// Run on DOM load
document.addEventListener('DOMContentLoaded', init);
