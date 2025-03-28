import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes } from './utils.js';
import { extractZipContents } from './zip-utils.js';

let pathZipMap = {}; // Map path -> JSZip File Object
let currentObjectUrls = new Set(); // Track Object URLs for input[type=file]
let droppedFileObjects = new Map(); // Map path -> File object for dropped folders/files

// UI Elements Cache
const directoryPicker = document.getElementById('directoryPicker');
const zipPicker = document.getElementById('zipPicker');
const directoryStructureDiv = document.getElementById('directoryStructure');
const extensionCheckboxesDiv = document.getElementById('extentionCheckboxes');
const generateTextButton = document.getElementById('generateTextButton');
const outputText = document.getElementById('outputText');
const tokenCountDiv = document.getElementById('tokenCount');
const copyButton = document.getElementById('copyButton');
const downloadButton = document.getElementById('downloadButton');
const treeControlsDiv = document.getElementById('treeControls');
const outputOptionsDiv = document.getElementById('outputOptions');
const expandAllBtn = document.getElementById('expandAllBtn');
const collapseAllBtn = document.getElementById('collapseAllBtn');
const selectAllBtn = document.getElementById('selectAllBtn');
const deselectAllBtn = document.getElementById('deselectAllBtn');
const loadingIndicator = document.getElementById('loadingIndicator');
const loadingMessage = document.getElementById('loadingMessage');
const inputMessageDiv = document.getElementById('inputMessage');
const dropZone = document.getElementById('dropZone'); // The main content div

// Button state elements
const generateBtnSpinner = generateTextButton.querySelector('.spinner');
const generateBtnIcon = generateTextButton.querySelector('.icon');
const generateBtnText = generateTextButton.querySelector('.button-text');

// --- Event Listeners ---
document.addEventListener('DOMContentLoaded', function () {
    if (typeof ignore === 'undefined') {
        console.error("Error: 'ignore' library function not found. Gitignore filtering will not work. Ensure js/vendor/ignore.min.js is loaded correctly.");
        displayError("Initialization Error: Could not find the file filtering library ('ignore'). Please check the browser console.");
    }
    if (typeof lucide !== 'undefined') {
        lucide.createIcons(); // Initial icon rendering
    } else {
        console.warn("'lucide' library not found. Icons will not be rendered.");
    }
    setupEventListeners();
    setupDragDropListeners(); // Setup drag and drop
});

function setupEventListeners() {
    directoryPicker.addEventListener('change', handleDirectorySelection);
    zipPicker.addEventListener('change', (event) => handleZipSelection(event.target.files[0])); // Pass file directly
    generateTextButton.addEventListener('click', handleGenerateText);
    copyButton.addEventListener('click', handleCopyText);
    downloadButton.addEventListener('click', handleDownloadText);

    // Tree Controls
    expandAllBtn.addEventListener('click', () => toggleAllFolders(true));
    collapseAllBtn.addEventListener('click', () => toggleAllFolders(false));
    selectAllBtn.addEventListener('click', () => toggleSelectAllFiles(true));
    deselectAllBtn.addEventListener('click', () => toggleSelectAllFiles(false));
}

// --- Loading State Helpers ---
function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage); // Set initial message
    showElement(loadingIndicator, 'flex');
    // Disable inputs during loading
    directoryPicker.disabled = true;
    zipPicker.disabled = true;
    // Consider disabling dropzone interaction visually if needed
}

function updateLoadingMessage(message) {
    if (loadingIndicator && loadingMessage) {
        loadingMessage.textContent = message;
    }
}

function hideLoading() {
    hideElement(loadingIndicator);
    directoryPicker.disabled = false;
    zipPicker.disabled = false;
}

// --- Input Handlers ---

/** Revokes previously created object URLs to free memory */
function cleanupObjectUrls() {
    if (currentObjectUrls.size > 0) {
        // console.log(`Revoking ${currentObjectUrls.size} Object URLs.`);
        currentObjectUrls.forEach(url => URL.revokeObjectURL(url));
        currentObjectUrls.clear();
    }
}

/** Clears stored file objects from dropped folders */
function cleanupDroppedFileObjects() {
    droppedFileObjects.clear();
}

async function handleDirectorySelection(event) {
    const files = event.target.files;
    if (files.length === 0) return;

    showLoading("Reading directory structure...");
    inputMessageDiv.textContent = 'Reading directory structure...';
    cleanupObjectUrls(); // Clean up previous Object URLs if any
    cleanupDroppedFileObjects(); // Clean up dropped file objects

    // Clear zip picker
    if (zipPicker.value) {
        zipPicker.value = '';
        pathZipMap = {};
        inputMessageDiv.textContent = 'Zip selection cleared. Reading directory...';
    }

    const gitignoreContent = ['.git/**'];
    const tree = [];
    const gitignorePromises = [];
    const fileMap = new Map(); // Only needed for reading .gitignore locally

    updateLoadingMessage("Processing directory files...");
    for (let file of files) {
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
        if (!cleanPath) continue;

        const objectUrl = URL.createObjectURL(file);
        currentObjectUrls.add(objectUrl); // Track for cleanup

        tree.push({
            path: cleanPath,
            type: 'blob',
            urlType: 'directory', // Indicates source is webkitdirectory input
            url: objectUrl,
            size: file.size
        });
        fileMap.set(cleanPath, file); // Store File object for gitignore reading

        if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
            gitignorePromises.push(readGitignore(file, cleanPath));
        }
    }

    try {
        updateLoadingMessage(`Reading .gitignore files (${gitignorePromises.length} found)...`);
        await Promise.all(gitignorePromises.map(p => p.then(content => gitignoreContent.push(...content))));
        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(tree, gitignoreContent);
        inputMessageDiv.textContent = ''; // Clear message
    } catch (error) {
        console.error("Failed to process local gitignore files:", error);
        displayError("Error processing one or more local .gitignore files. File filtering based on these rules may be incomplete.", error);
        filterAndDisplayTree(tree, gitignoreContent); // Still display tree
        inputMessageDiv.textContent = 'Error processing .gitignore.';
    } finally {
        hideLoading();
        fileMap.clear(); // Don't need these File objects anymore
    }
}

// Modified to accept File object directly for reuse with drag/drop
async function handleZipSelection(file) {
    if (!file) return;

    showLoading("Processing zip file...");
    inputMessageDiv.textContent = 'Processing zip file...';
    cleanupObjectUrls(); // Clean up Object URLs if switching from directory
    cleanupDroppedFileObjects(); // Clean up dropped file objects

    // Clear the other inputs
    if (directoryPicker.value) directoryPicker.value = '';
    // Ensure zipPicker value is cleared if triggered by drop, not change
    if (zipPicker.files.length > 0 && zipPicker.files[0] !== file) {
        zipPicker.value = '';
    }


    try {
        // Pass the updateLoadingMessage function to extractZipContents
        const { tree, gitignoreContent, pathZipMap: extractedPathZipMap } = await extractZipContents(file, updateLoadingMessage);
        pathZipMap = extractedPathZipMap;
        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(tree, gitignoreContent);
        inputMessageDiv.textContent = ''; // Clear message
    } catch (error) {
        console.error("Error processing zip file:", error);
        resetUI();
        displayError(`Failed to process the zip file. Please ensure it's a valid, non-corrupted .zip archive.`, error);
        inputMessageDiv.textContent = 'Error processing zip.';
    } finally {
        hideLoading();
    }
}

// Helper function to read gitignore content (used by directory and drop handlers)
async function readGitignore(file, filePath) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target.result;
                const lines = content.split('\n');
                const gitignorePath = filePath.includes('/') ? filePath.substring(0, filePath.lastIndexOf('/')) : '';
                const rules = [];
                lines.forEach(line => {
                    line = line.trim();
                    if (line && !line.startsWith('#')) {
                        rules.push(gitignorePath ? `${gitignorePath}/${line}` : line);
                    }
                });
                resolve(rules);
            } catch (readError) {
                reject(new Error(`Error processing content of ${filePath}: ${readError.message}`));
            }
        };
        reader.onerror = (e) => reject(new Error(`Error reading file ${filePath}: ${e.target.error}`));
        reader.readAsText(file);
    });
}


// --- Drag and Drop ---

function setupDragDropListeners() {
    dropZone.addEventListener('dragenter', handleDragEnter, false);
    dropZone.addEventListener('dragover', handleDragOver, false);
    dropZone.addEventListener('dragleave', handleDragLeave, false);
    dropZone.addEventListener('drop', handleDrop, false);
}

function handleDragEnter(e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.add('drag-over');
}

function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    // You can add visual cues here if needed while dragging over
    dropZone.classList.add('drag-over'); // Keep class while over
}

function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    // Check if the leave target is outside the dropZone boundaries
    if (e.relatedTarget && !dropZone.contains(e.relatedTarget)) {
        dropZone.classList.remove('drag-over');
    } else if (!e.relatedTarget) { // Handles leaving the browser window
        dropZone.classList.remove('drag-over');
    }
}

async function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');

    const items = e.dataTransfer.items;
    let droppedEntry = null;

    if (items && items.length > 0) {
        // Prefer webkitGetAsEntry for folder support
        if (items[0].webkitGetAsEntry) {
            droppedEntry = items[0].webkitGetAsEntry();
        }
    }

    if (!droppedEntry) {
        // Fallback or handle non-entry drops if necessary (e.g., maybe files directly)
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
            const file = files[0];
            if (file.name.toLowerCase().endsWith('.zip')) {
                // Pass the File object to handleZipSelection
                handleZipSelection(file);
            } else {
                inputMessageDiv.textContent = 'Dropped item is not a .zip file or folder.';
                displayError('Invalid Drop: Please drop a single .zip file or a folder.');
            }
        } else {
            inputMessageDiv.textContent = 'Could not process dropped item.';
        }
        return;
    }


    if (droppedEntry.isFile) {
        droppedEntry.file(file => {
            if (file.name.toLowerCase().endsWith('.zip')) {
                // Pass the File object to handleZipSelection
                handleZipSelection(file);
            } else {
                inputMessageDiv.textContent = 'Dropped file is not a .zip file.';
                displayError('Invalid Drop: Please drop a single .zip file or a folder.');
            }
        }, err => {
            console.error("Error accessing dropped file:", err);
            displayError("Error accessing the dropped file.", err);
        });
    } else if (droppedEntry.isDirectory) {
        handleDroppedDirectory(droppedEntry);
    } else {
        inputMessageDiv.textContent = 'Dropped item is not a file or folder.';
    }
}

async function handleDroppedDirectory(directoryEntry) {
    showLoading("Scanning dropped folder...");
    inputMessageDiv.textContent = 'Scanning folder...';
    cleanupObjectUrls(); // Clean up Object URLs if switching
    cleanupDroppedFileObjects(); // Clear previous dropped files map

    // Clear other inputs
    if (directoryPicker.value) directoryPicker.value = '';
    if (zipPicker.value) zipPicker.value = '';
    pathZipMap = {};

    const tree = [];
    const gitignoreContent = ['.git/**'];
    const gitignorePromises = [];

    try {
        // Recursively read directory contents
        await readDirectoryEntriesRecursive(directoryEntry, '', tree, gitignorePromises);

        updateLoadingMessage(`Reading .gitignore files (${gitignorePromises.length} found)...`);
        // Wait for all gitignore reads triggered during traversal
        await Promise.all(gitignorePromises.map(p => p.then(content => gitignoreContent.push(...content))));

        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(tree, gitignoreContent);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing dropped directory:", error);
        displayError("Failed to read or process the dropped folder.", error);
        resetUI(); // Reset on major failure
        inputMessageDiv.textContent = 'Error processing folder.';
    } finally {
        hideLoading();
    }
}

// Recursive function to read FileSystemDirectoryEntry
async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree, gitignorePromises) {
    return new Promise(async (resolve, reject) => {
        const directoryReader = directoryEntry.createReader();
        let allEntries = [];

        const readBatch = () => {
            directoryReader.readEntries(async (entries) => {
                if (!entries.length) {
                    // No more entries, process accumulated batch
                    try {
                        for (const entry of allEntries) {
                            updateLoadingMessage(`Scanning: ${entry.fullPath}`); // Provide feedback
                            if (entry.isFile) {
                                await processDroppedFileEntry(entry, currentPath, tree, gitignorePromises);
                            } else if (entry.isDirectory) {
                                // Recurse into subdirectory
                                await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree, gitignorePromises);
                            }
                        }
                        resolve(); // Finished processing this directory level
                    } catch (error) {
                        reject(error); // Propagate errors
                    }
                } else {
                    allEntries = allEntries.concat(entries);
                    readBatch(); // Read the next batch
                }
            }, reject); // Pass reject for readEntries errors
        };

        readBatch(); // Start reading
    });
}

// Process a single FileSystemFileEntry obtained from directory drop
async function processDroppedFileEntry(fileEntry, currentPath, tree, gitignorePromises) {
    return new Promise((resolve, reject) => {
        fileEntry.file(file => {
            const cleanPath = `${currentPath}${file.name}`;
            // Store the actual File object for later reading
            droppedFileObjects.set(cleanPath, file);

            tree.push({
                path: cleanPath,
                type: 'blob',
                urlType: 'dropped', // Indicates source is drag-and-drop
                url: null, // No object URL, will use FileReader based on path
                size: file.size
            });

            // Check for gitignore and trigger async read
            if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
                gitignorePromises.push(readGitignore(file, cleanPath));
            }
            resolve();
        }, reject); // Pass reject for file reading errors
    });
}


// --- Core Logic ---

function filterAndDisplayTree(tree, gitignoreContent) {
    resetOutputArea();

    let filteredTree = [];
    if (typeof ignore === 'undefined') {
        console.warn("'ignore' library function not available, skipping .gitignore filtering.");
        filteredTree = tree.filter(file => file.type === 'blob');
        displayError("Warning: File filtering library ('ignore') failed to load. .gitignore rules were not applied.", null);
    } else {
        try {
            const ig = ignore().add(gitignoreContent);
            filteredTree = tree.filter(file => {
                const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
                return file.type === 'blob' && !ig.ignores(normalizedPath);
            });
        } catch (libError) {
            console.error("Error using the 'ignore' library:", libError);
            displayError("An error occurred while applying .gitignore rules.", libError);
            filteredTree = tree.filter(file => file.type === 'blob'); // Fallback
        }
    }


    if (filteredTree.length === 0) {
        directoryStructureDiv.innerHTML = '<p class="text-gray-500 p-4">No files found or all files were ignored (check .gitignore rules).</p>';
        extensionCheckboxesDiv.innerHTML = '';
        hideElement(generateTextButton);
        hideElement(treeControlsDiv);
        hideElement(outputOptionsDiv);
        return;
    }

    filteredTree.sort(sortContents);
    displayDirectoryStructure(filteredTree, directoryStructureDiv, extensionCheckboxesDiv);

    showElement(generateTextButton, 'flex');
    showElement(treeControlsDiv, 'flex');
    showElement(outputOptionsDiv, 'block');

    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

async function handleGenerateText() {
    outputText.value = 'Generating output...';
    tokenCountDiv.innerHTML = '';
    hideElement(copyButton);
    hideElement(downloadButton);
    setGenerateButtonState(true, 'Generating...');
    showLoading("Preparing files..."); // Show loading overlay

    try {
        const selectedFiles = getSelectedFiles();
        if (selectedFiles.length === 0) {
            displayError('No files selected. Please check the boxes next to the files you want to include.');
            setGenerateButtonState(false);
            hideLoading(); // Hide loading on selection error
            return;
        }

        // Read options from the UI
        const options = {
            includeIndex: document.getElementById('includeIndex').checked,
            addLineNumbers: document.getElementById('addLineNumbers').checked,
            wrapCodeBlocks: document.getElementById('wrapCodeBlocks').checked, // <-- Read the new option
            fileSeparator: document.getElementById('fileSeparator').value || '//--- File: {path} ---//' // <-- Updated default
        };

        await new Promise(resolve => setTimeout(resolve, 20)); // UI update chance

        updateLoadingMessage(`Fetching content for ${selectedFiles.length} files...`);
        const fileContents = await fetchFileContents(selectedFiles);

        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 20)); // UI update chance
        // Pass update message function to formatRepoContents
        const formattedText = formatRepoContents(fileContents, options, updateLoadingMessage);

        outputText.value = formattedText;

        if (formattedText && !outputText.value.startsWith("Error:")) {
            showElement(copyButton, 'flex');
            showElement(downloadButton, 'flex');
        }

    } catch (error) {
        console.error("Error generating text file:", error);
        displayError("An error occurred while generating the text file. Please check file selections and accessibility.", error);
    } finally {
        setGenerateButtonState(false);
        hideLoading(); // Hide loading overlay when done or on error
    }
}

async function fetchFileContents(files) {
    const contents = await Promise.all(files.map(async file => {
        try {
            let text = '';
            let path = file.path;

            if (file.urlType === 'zip') {
                const zipEntry = pathZipMap[path];
                if (zipEntry) {
                    text = await zipEntry.async('text');
                } else {
                    throw new Error(`Internal error: Zip entry not found for path "${path}"`);
                }
            } else if (file.urlType === 'directory' && file.url) { // From webkitdirectory input
                const response = await fetch(file.url);
                if (!response.ok) {
                    throw new Error(`HTTP error ${response.status} fetching local file "${path}"`);
                }
                text = await response.text();
            } else if (file.urlType === 'dropped') { // From dropped folder
                const fileObject = droppedFileObjects.get(path);
                if (fileObject) {
                    text = await readFileAsText(fileObject); // Use FileReader helper
                } else {
                    throw new Error(`Internal error: Dropped file object not found for path "${path}"`);
                }
            }
            else {
                throw new Error(`Invalid file data or configuration for path "${path}"`);
            }

            if (/[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text) || text.includes('\uFFFD')) {
                console.warn(`File "${path}" appears to be binary or has encoding issues. Skipping content.`);
                return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###` };
            }

            return { path: path, text: text };
        } catch (err) {
            console.error(`Error fetching content for ${file.path}:`, err);
            return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###` };
        }
    }));
    return contents.filter(content => content != null);
}

// Helper to read File objects using FileReader (for dropped files)
function readFileAsText(fileObject) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (e) => reject(new Error(`Error reading file ${fileObject.name}: ${e.target.error}`));
        reader.readAsText(fileObject);
    });
}

// --- UI Helpers ---

function setGenerateButtonState(isLoading, message = "Generate Text File") {
    generateTextButton.disabled = isLoading;
    if (isLoading) {
        showElement(generateBtnSpinner);
        hideElement(generateBtnIcon);
        generateBtnText.textContent = message;
    } else {
        hideElement(generateBtnSpinner);
        showElement(generateBtnIcon);
        generateBtnText.textContent = "Generate Text File";
    }
}

function displayError(userMessage, error = null) {
    let fullMessage = `Error:\n------\n${userMessage}`;

    if (error && error.message) {
        fullMessage += `\n\nDetails: ${error.message}`;
        console.error("An error occurred:", error);
    } else if (error) {
        console.error("An error occurred:", error);
    }

    outputText.value = fullMessage;
    tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred. See details above.</span>';
    hideElement(copyButton);
    hideElement(downloadButton);
}

function resetUI() {
    directoryPicker.value = '';
    zipPicker.value = '';
    inputMessageDiv.textContent = '';

    directoryStructureDiv.innerHTML = '';
    extensionCheckboxesDiv.innerHTML = '';
    resetOutputArea();

    hideElement(generateTextButton);
    hideElement(treeControlsDiv);
    hideElement(outputOptionsDiv);
    hideElement(copyButton);
    hideElement(downloadButton);
    hideElement(loadingIndicator);

    cleanupObjectUrls(); // Clean up Object URLs
    cleanupDroppedFileObjects(); // Clean up dropped file objects

    pathZipMap = {};
    setGenerateButtonState(false);
}

function resetOutputArea() {
    outputText.value = '';
    tokenCountDiv.innerHTML = '';
    hideElement(copyButton);
    hideElement(downloadButton);
}

function showElement(element, displayType = 'block') {
    if (element) {
        element.style.display = displayType;
        element.classList.remove('hidden');
    }
}

function hideElement(element) {
    if (element) {
        element.style.display = 'none';
        element.classList.add('hidden');
    }
}

// --- Tree View Actions ---

function toggleAllFolders(expand) {
    const uls = directoryStructureDiv.querySelectorAll('ul.tree-folder-ul');
    const buttons = directoryStructureDiv.querySelectorAll('button.tree-collapse-btn');
    const newIcon = expand ? 'chevron-down' : 'chevron-right';

    uls.forEach(ul => ul.classList.toggle('hidden', !expand));
    buttons.forEach(button => {
        const icon = button.querySelector('i[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', newIcon);
    });
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

function toggleSelectAllFiles(select) {
    const checkboxes = directoryStructureDiv.querySelectorAll('input.file-checkbox');
    checkboxes.forEach(cb => {
        if (cb.checked !== select) {
            cb.checked = select;
            cb.indeterminate = false;
            cb.dispatchEvent(new Event('change', { bubbles: true }));
        }
    });
}


// --- Clipboard & Download ---

function handleCopyText() {
    const textToCopy = outputText.value;
    if (!textToCopy.trim() || textToCopy.startsWith("Error:\n------")) {
        displayError("Nothing valid to copy. Generate the text file first or resolve the error.");
        return;
    }

    copyToClipboard(textToCopy)
        .then(() => showTemporaryFeedback(copyButton, '<i data-lucide="check" class="w-5 h-5 mr-2"></i> Copied!'))
        .catch(err => {
            alert('Failed to copy text automatically. You might need to copy it manually.\nSee console for details.');
            console.error('Failed to copy text to clipboard: ', err);
        });
}

function handleDownloadText() {
    const textToDownload = outputText.value;
    if (!textToDownload.trim() || textToDownload.startsWith("Error:\n------")) {
        displayError('No valid content to download. Please generate the text file first or resolve the error.');
        return;
    }
    try {
        const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'repo2txt_output.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Error creating download link:", error);
        displayError('Could not create or initiate the download.', error);
    }
}

function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).catch(err => {
            console.warn('Clipboard API failed, attempting fallback:', err);
            return fallbackCopyToClipboard(text);
        });
    } else {
        console.warn('Clipboard API not available (context insecure or browser unsupported), using fallback.');
        return fallbackCopyToClipboard(text);
    }
}

function fallbackCopyToClipboard(text) {
    return new Promise((resolve, reject) => {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed'; textArea.style.top = '-9999px'; textArea.style.left = '-9999px';
        textArea.style.opacity = '0'; textArea.style.pointerEvents = 'none';
        document.body.appendChild(textArea);
        textArea.focus(); textArea.select();
        try {
            const success = document.execCommand('copy');
            document.body.removeChild(textArea);
            if (success) resolve(); else reject(new Error('execCommand failed'));
        } catch (err) {
            document.body.removeChild(textArea); reject(err);
        }
    });
}

function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) {
    const originalHtml = buttonElement.innerHTML;
    const originalDisabled = buttonElement.disabled;
    buttonElement.innerHTML = messageHtml;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    buttonElement.disabled = true;
    setTimeout(() => {
        buttonElement.innerHTML = originalHtml;
        if (typeof lucide !== 'undefined') lucide.createIcons();
        buttonElement.disabled = originalDisabled;
    }, duration);
}