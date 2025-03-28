import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes } from './utils.js';
import { extractZipContents } from './zip-utils.js';

let pathZipMap = {}; // Map path -> JSZip File Object
let currentObjectUrls = new Set(); // Track Object URLs for input[type=file]
let droppedFileObjects = new Map(); // Map path -> File object for dropped folders/files

// --- UI Elements Cache ---
const directoryPicker = document.getElementById('directoryPicker');
const zipPicker = document.getElementById('zipPicker');
const directoryStructureDiv = document.getElementById('directoryStructure');
// const extensionCheckboxesDiv = document.getElementById('extentionCheckboxes'); // Now inside collapsible section
const generateTextButton = document.getElementById('generateTextButton');
const outputText = document.getElementById('outputText');
const tokenCountDiv = document.getElementById('tokenCount');
const copyButton = document.getElementById('copyButton');
const downloadButton = document.getElementById('downloadButton');
const treeControlsDiv = document.getElementById('treeControls');
// const outputOptionsDiv = document.getElementById('outputOptions'); // Now inside collapsible section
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

// Collapsible sections and new options
const ignoreFileOptions = document.getElementById('ignoreFileOptions');
const useDockerignoreCheckbox = document.getElementById('useDockerignore');
const useNpmignoreCheckbox = document.getElementById('useNpmignore');
const extensionFiltersSection = document.getElementById('extensionFiltersSection');
const extensionFiltersContent = document.getElementById('extensionFiltersContent');
const toggleExtensionFiltersBtn = document.getElementById('toggleExtensionFilters');
const outputOptionsSection = document.getElementById('outputOptionsSection');
const outputOptionsContent = document.getElementById('outputOptionsContent');
const toggleOutputOptionsBtn = document.getElementById('toggleOutputOptions');
const excludeSkippedCheckbox = document.getElementById('excludeSkipped');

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
    setupCollapsibleSections(); // Setup toggles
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

    // Re-filter when ignore options change
    useDockerignoreCheckbox.addEventListener('change', reFilterCurrentTree);
    useNpmignoreCheckbox.addEventListener('change', reFilterCurrentTree);
}

function setupCollapsibleSections() {
    toggleExtensionFiltersBtn.addEventListener('click', () => toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn));
    toggleOutputOptionsBtn.addEventListener('click', () => toggleSection(outputOptionsContent, toggleOutputOptionsBtn));

    // Initially collapse extension filters
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true);
    // Keep output options expanded initially
    // toggleSection(outputOptionsContent, toggleOutputOptionsBtn, true);
}

function toggleSection(contentElement, buttonElement, forceCollapse = false) {
    const icon = buttonElement.querySelector('i[data-lucide]');
    const isCurrentlyCollapsed = contentElement.classList.contains('hidden');

    if (forceCollapse || !isCurrentlyCollapsed) {
        contentElement.classList.add('hidden');
        buttonElement.classList.add('collapsed');
        if (icon) icon.setAttribute('data-lucide', 'chevron-right');
    } else {
        contentElement.classList.remove('hidden');
        buttonElement.classList.remove('collapsed');
        if (icon) icon.setAttribute('data-lucide', 'chevron-down');
    }
    if (typeof lucide !== 'undefined') {
        lucide.createIcons(); // Re-render icons if changed
    }
}

// --- Loading State Helpers ---
function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage);
    showElement(loadingIndicator, 'flex');
    directoryPicker.disabled = true;
    zipPicker.disabled = true;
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
let currentRawTree = []; // Store the unfiltered tree for re-filtering
let currentIgnoreFilesContent = { gitignore: [], dockerignore: [], npmignore: [] };

/** Revokes previously created object URLs */
function cleanupObjectUrls() {
    currentObjectUrls.forEach(URL.revokeObjectURL);
    currentObjectUrls.clear();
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
    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    if (zipPicker.value) { zipPicker.value = ''; pathZipMap = {}; } // Clear zip input

    const gitignorePromises = [];
    const dockerignorePromises = [];
    const npmignorePromises = [];
    currentRawTree = []; // Reset raw tree
    const fileMap = new Map(); // For reading ignore files locally

    const useDockerignore = useDockerignoreCheckbox.checked;
    const useNpmignore = useNpmignoreCheckbox.checked;

    updateLoadingMessage("Scanning directory files...");
    for (let file of files) {
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
        if (!cleanPath) continue;

        const objectUrl = URL.createObjectURL(file);
        currentObjectUrls.add(objectUrl);

        currentRawTree.push({
            path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size
        });
        fileMap.set(cleanPath, file); // Store for ignore file reading

        // Check for ignore files at the root level
        if (cleanPath === '.gitignore' || cleanPath.endsWith('/.gitignore')) {
            gitignorePromises.push(readIgnoreFile(file, cleanPath));
        } else if (useDockerignore && cleanPath === '.dockerignore') {
            dockerignorePromises.push(readIgnoreFile(file, cleanPath));
        } else if (useNpmignore && cleanPath === '.npmignore') {
            npmignorePromises.push(readIgnoreFile(file, cleanPath));
        }
    }

    try {
        updateLoadingMessage(`Reading ignore files...`);
        const [gitignoreContent, dockerignoreContent, npmignoreContent] = await Promise.all([
            Promise.all(gitignorePromises).then(results => results.flat()),
            Promise.all(dockerignorePromises).then(results => results.flat()),
            Promise.all(npmignorePromises).then(results => results.flat())
        ]);

        currentIgnoreFilesContent = {
            gitignore: ['.git/**', ...gitignoreContent], // Always include .git/**
            dockerignore: dockerignoreContent,
            npmignore: npmignoreContent
        };

        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Failed to process ignore files:", error);
        displayError("Error processing one or more ignore files.", error);
        // Still attempt to display the tree with default gitignore
        currentIgnoreFilesContent = { gitignore: ['.git/**'], dockerignore: [], npmignore: [] };
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
        inputMessageDiv.textContent = 'Error processing ignore files.';
    } finally {
        hideLoading();
        fileMap.clear(); // Clean up temp map
    }
}

async function handleZipSelection(file) {
    if (!file) return;

    showLoading("Processing zip file...");
    inputMessageDiv.textContent = 'Processing zip file...';
    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    if (directoryPicker.value) directoryPicker.value = ''; // Clear directory input
    if (zipPicker.files.length > 0 && zipPicker.files[0] !== file) zipPicker.value = ''; // Clear if different file

    const options = {
        useDockerignore: useDockerignoreCheckbox.checked,
        useNpmignore: useNpmignoreCheckbox.checked,
    };

    try {
        const { tree, ignoreFiles, pathZipMap: extractedPathZipMap } = await extractZipContents(file, options, updateLoadingMessage);
        pathZipMap = extractedPathZipMap;
        currentRawTree = tree;
        currentIgnoreFilesContent = ignoreFiles; // Includes gitignore, dockerignore, npmignore

        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing zip file:", error);
        resetUI();
        displayError(`Failed to process the zip file. Please ensure it's a valid, non-corrupted .zip archive.`, error);
        inputMessageDiv.textContent = 'Error processing zip.';
    } finally {
        hideLoading();
    }
}

// Helper function to read ignore file content (generalized)
async function readIgnoreFile(file, filePath) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target.result;
                const lines = content.split('\n');
                const basePath = filePath.includes('/') ? filePath.substring(0, filePath.lastIndexOf('/')) : '';
                const rules = [];
                lines.forEach(line => {
                    line = line.trim();
                    if (line && !line.startsWith('#')) {
                        // Prepend base path to rules unless they start with '/'
                        const rule = (line.startsWith('/') || !basePath) ? line : `${basePath}/${line}`;
                        rules.push(rule);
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


// --- Drag and Drop --- (Largely unchanged, but calls modified handlers)

function setupDragDropListeners() {
    dropZone.addEventListener('dragenter', handleDragEnter, false);
    dropZone.addEventListener('dragover', handleDragOver, false);
    dropZone.addEventListener('dragleave', handleDragLeave, false);
    dropZone.addEventListener('drop', handleDrop, false);
}

function handleDragEnter(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragOver(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragLeave(e) {
    e.preventDefault(); e.stopPropagation();
    if ((e.relatedTarget && !dropZone.contains(e.relatedTarget)) || !e.relatedTarget) {
        dropZone.classList.remove('drag-over');
    }
}

async function handleDrop(e) {
    e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('drag-over');
    const items = e.dataTransfer.items; let droppedEntry = null;

    if (items && items.length > 0 && items[0].webkitGetAsEntry) {
        droppedEntry = items[0].webkitGetAsEntry();
    }

    if (!droppedEntry) { // Fallback for files or non-entry drops
        const files = e.dataTransfer.files;
        if (files && files.length > 0 && files[0].name.toLowerCase().endsWith('.zip')) {
            handleZipSelection(files[0]);
        } else {
            displayError('Invalid Drop: Please drop a single .zip file or a folder.');
        } return;
    }

    if (droppedEntry.isFile) {
        droppedEntry.file(file => {
            if (file.name.toLowerCase().endsWith('.zip')) handleZipSelection(file);
            else displayError('Invalid Drop: Please drop a single .zip file or a folder.');
        }, err => displayError("Error accessing the dropped file.", err));
    } else if (droppedEntry.isDirectory) {
        handleDroppedDirectory(droppedEntry);
    } else { inputMessageDiv.textContent = 'Dropped item is not a file or folder.'; }
}

async function handleDroppedDirectory(directoryEntry) {
    showLoading("Scanning dropped folder...");
    inputMessageDiv.textContent = 'Scanning folder...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (directoryPicker.value) directoryPicker.value = '';
    if (zipPicker.value) zipPicker.value = ''; pathZipMap = {};

    const gitignorePromises = [];
    const dockerignorePromises = [];
    const npmignorePromises = [];
    currentRawTree = []; // Reset raw tree

    const useDockerignore = useDockerignoreCheckbox.checked;
    const useNpmignore = useNpmignoreCheckbox.checked;

    try {
        await readDirectoryEntriesRecursive(directoryEntry, '', currentRawTree, gitignorePromises, dockerignorePromises, npmignorePromises, useDockerignore, useNpmignore);

        updateLoadingMessage(`Reading ignore files...`);
        const [gitignoreContent, dockerignoreContent, npmignoreContent] = await Promise.all([
            Promise.all(gitignorePromises).then(results => results.flat()),
            Promise.all(dockerignorePromises).then(results => results.flat()),
            Promise.all(npmignorePromises).then(results => results.flat())
        ]);

        currentIgnoreFilesContent = {
            gitignore: ['.git/**', ...gitignoreContent],
            dockerignore: dockerignoreContent,
            npmignore: npmignoreContent
        };

        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing dropped directory:", error);
        displayError("Failed to read or process the dropped folder.", error); resetUI();
        inputMessageDiv.textContent = 'Error processing folder.';
    } finally { hideLoading(); }
}

async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree, gitignorePromises, dockerignorePromises, npmignorePromises, useDockerignore, useNpmignore) {
    return new Promise(async (resolve, reject) => {
        const directoryReader = directoryEntry.createReader(); let allEntries = [];
        const readBatch = () => {
            directoryReader.readEntries(async (entries) => {
                if (!entries.length) {
                    try { // Process collected entries for this level
                        for (const entry of allEntries) {
                            updateLoadingMessage(`Scanning: ${entry.fullPath}`);
                            if (entry.isFile) {
                                await processDroppedFileEntry(entry, currentPath, tree, gitignorePromises, dockerignorePromises, npmignorePromises, useDockerignore, useNpmignore);
                            } else if (entry.isDirectory) {
                                await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree, gitignorePromises, dockerignorePromises, npmignorePromises, useDockerignore, useNpmignore);
                            }
                        } resolve();
                    } catch (error) { reject(error); }
                } else { allEntries = allEntries.concat(entries); readBatch(); } // Read next batch
            }, reject); // Error reading entries
        }; readBatch(); // Start reading
    });
}

async function processDroppedFileEntry(fileEntry, currentPath, tree, gitignorePromises, dockerignorePromises, npmignorePromises, useDockerignore, useNpmignore) {
    return new Promise((resolve, reject) => {
        fileEntry.file(file => {
            const cleanPath = `${currentPath}${file.name}`;
            droppedFileObjects.set(cleanPath, file); // Store File for later reading
            tree.push({ path: cleanPath, type: 'blob', urlType: 'dropped', url: null, size: file.size });

            // Check for ignore files
            if (cleanPath === '.gitignore' || cleanPath.endsWith('/.gitignore')) {
                gitignorePromises.push(readIgnoreFile(file, cleanPath));
            } else if (useDockerignore && cleanPath === '.dockerignore') {
                dockerignorePromises.push(readIgnoreFile(file, cleanPath));
            } else if (useNpmignore && cleanPath === '.npmignore') {
                npmignorePromises.push(readIgnoreFile(file, cleanPath));
            }
            resolve();
        }, reject); // Error getting file object
    });
}


// --- Core Logic ---

// Re-filter the currently loaded tree when ignore options change
function reFilterCurrentTree() {
    if (currentRawTree.length > 0) {
        console.log("Re-filtering tree due to ignore option change...");
        // Update ignore content based on current checkbox state (only relevant for directory/drop sources)
        if (currentRawTree[0]?.urlType === 'directory' || currentRawTree[0]?.urlType === 'dropped') {
            currentIgnoreFilesContent.dockerignore = useDockerignoreCheckbox.checked ? currentIgnoreFilesContent.dockerignore : [];
            currentIgnoreFilesContent.npmignore = useNpmignoreCheckbox.checked ? currentIgnoreFilesContent.npmignore : [];
            // Note: This assumes the content was already read. If not, we'd need to re-read, which is complex.
            // This simplification works if files were read initially, but might not reflect *newly* checked options perfectly
            // if the corresponding ignore files weren't read during the initial scan.
            // A full re-scan would be more accurate but slower.
        }
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
    }
}


function filterAndDisplayTree(rawTree, ignoreFiles) {
    resetOutputArea();
    directoryStructureDiv.innerHTML = ''; // Clear previous tree

    const { gitignore = [], dockerignore = [], npmignore = [] } = ignoreFiles || {};
    let filteredTree = [];

    if (typeof ignore === 'undefined') {
        console.warn("'ignore' library function not available, skipping ignore file filtering.");
        filteredTree = rawTree.filter(file => file.type === 'blob');
        displayError("Warning: File filtering library ('ignore') failed to load. Ignore file rules were not applied.", null);
    } else {
        try {
            const ig = ignore().add(gitignore); // Start with gitignore rules

            // Conditionally add rules from other ignore files
            if (useDockerignoreCheckbox.checked && dockerignore.length > 0) {
                console.log(`Applying ${dockerignore.length} .dockerignore rules.`);
                ig.add(dockerignore);
            }
            if (useNpmignoreCheckbox.checked && npmignore.length > 0) {
                console.log(`Applying ${npmignore.length} .npmignore rules.`);
                ig.add(npmignore);
            }

            filteredTree = rawTree.filter(file => {
                // Normalize path: remove leading slash if present
                const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
                // Ensure it's a file ('blob') and not ignored
                return file.type === 'blob' && !ig.ignores(normalizedPath);
            });
        } catch (libError) {
            console.error("Error applying ignore rules:", libError);
            displayError("An error occurred while applying ignore rules.", libError);
            filteredTree = rawTree.filter(file => file.type === 'blob'); // Fallback: filter only non-blobs
        }
    }

    if (filteredTree.length === 0) {
        directoryStructureDiv.innerHTML = '<p class="text-gray-500 p-4">No files found or all files were ignored (check ignore rules and filters).</p>';
        // extensionCheckboxesDiv.innerHTML = ''; // Content div cleared below
        extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No file extensions found for filtering.</p>'; // Clear extensions
        hideElement(generateTextButton);
        hideElement(treeControlsDiv);
        hideElement(directoryStructureDiv); // Hide the empty tree container
        hideElement(ignoreFileOptions); // Hide ignore options if no files
        hideElement(extensionFiltersSection); // Hide extension filters section
        hideElement(outputOptionsSection); // Hide output options section
        return;
    }

    filteredTree.sort(sortContents);
    // Pass the *content div* for extensions now
    displayDirectoryStructure(filteredTree, directoryStructureDiv, extensionFiltersContent);

    showElement(generateTextButton, 'flex');
    showElement(treeControlsDiv, 'flex');
    showElement(directoryStructureDiv); // Show tree container
    showElement(ignoreFileOptions); // Show ignore options
    showElement(extensionFiltersSection); // Show extension filters section
    showElement(outputOptionsSection); // Show output options section

    // Ensure sections are correctly shown/hidden based on previous state (might be closed)
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, extensionFiltersContent.classList.contains('hidden'));
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, outputOptionsContent.classList.contains('hidden'));


    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

async function handleGenerateText() {
    outputText.value = 'Generating output...';
    tokenCountDiv.innerHTML = '';
    hideElement(copyButton); hideElement(downloadButton);
    setGenerateButtonState(true, 'Generating...');
    showLoading("Preparing files...");

    try {
        const selectedFiles = getSelectedFiles();
        if (selectedFiles.length === 0) {
            displayError('No files selected.'); setGenerateButtonState(false); hideLoading(); return;
        }

        // Read options from the UI
        const options = {
            includeIndex: document.getElementById('includeIndex').checked,
            addLineNumbers: document.getElementById('addLineNumbers').checked,
            wrapCodeBlocks: document.getElementById('wrapCodeBlocks').checked,
            excludeSkipped: excludeSkippedCheckbox.checked, // <-- Read new option
            fileSeparator: document.getElementById('fileSeparator').value || '//--- File: {path} ---//'
        };

        await new Promise(resolve => setTimeout(resolve, 20)); // UI update

        updateLoadingMessage(`Fetching content for ${selectedFiles.length} files...`);
        const fileContents = await fetchFileContents(selectedFiles);

        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 20)); // UI update
        const formattedText = formatRepoContents(fileContents, options, updateLoadingMessage);

        outputText.value = formattedText;

        if (formattedText && !outputText.value.startsWith("Error:")) {
            showElement(copyButton, 'flex'); showElement(downloadButton, 'flex');
        }

    } catch (error) {
        console.error("Error generating text file:", error);
        displayError("An error occurred while generating the text file.", error);
    } finally {
        setGenerateButtonState(false); hideLoading();
    }
}

async function fetchFileContents(files) {
    // This function remains largely the same, but the formatting step will handle exclusion
    const contents = await Promise.all(files.map(async file => {
        try {
            let text = ''; let path = file.path;
            if (file.urlType === 'zip') {
                const zipEntry = pathZipMap[path];
                if (!zipEntry) throw new Error(`Zip entry not found: ${path}`);
                text = await zipEntry.async('text');
            } else if (file.urlType === 'directory' && file.url) {
                const response = await fetch(file.url);
                if (!response.ok) throw new Error(`HTTP ${response.status} fetching: ${path}`);
                text = await response.text();
            } else if (file.urlType === 'dropped') {
                const fileObject = droppedFileObjects.get(path);
                if (!fileObject) throw new Error(`Dropped file object not found: ${path}`);
                text = await readFileAsText(fileObject);
            } else { throw new Error(`Invalid file data: ${path}`); }

            // Basic binary check (heuristic) - still include marker in fetched content
            if (/[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text) || text.includes('\uFFFD')) {
                console.warn(`Potential binary/unreadable file: ${path}`);
                return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###` };
            }
            return { path: path, text: text };
        } catch (err) {
            console.error(`Error fetching ${file.path}:`, err);
            return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###` };
        }
    }));
    return contents.filter(Boolean);
}

function readFileAsText(fileObject) { /* ... (no changes needed) ... */
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (e) => reject(new Error(`Error reading file ${fileObject.name}: ${e.target.error}`));
        reader.readAsText(fileObject);
    });
}

// --- UI Helpers ---

function setGenerateButtonState(isLoading, message = "Generate Text File") { /* ... (no changes needed) ... */
    generateTextButton.disabled = isLoading;
    if (isLoading) {
        showElement(generateBtnSpinner); hideElement(generateBtnIcon);
        generateBtnText.textContent = message;
    } else {
        hideElement(generateBtnSpinner); showElement(generateBtnIcon);
        generateBtnText.textContent = "Generate Text File";
    }
}

function displayError(userMessage, error = null) { /* ... (no changes needed) ... */
    let fullMessage = `Error:\n------\n${userMessage}`;
    if (error) { fullMessage += `\n\nDetails: ${error.message || error}`; console.error("Error:", error); }
    outputText.value = fullMessage;
    tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred. See details above.</span>';
    hideElement(copyButton); hideElement(downloadButton);
}

function resetUI() {
    directoryPicker.value = ''; zipPicker.value = '';
    inputMessageDiv.textContent = '';
    directoryStructureDiv.innerHTML = '';
    extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No files loaded yet.</p>'; // Reset content
    resetOutputArea();

    hideElement(generateTextButton); hideElement(treeControlsDiv);
    hideElement(directoryStructureDiv); // Hide tree container
    hideElement(ignoreFileOptions);
    hideElement(extensionFiltersSection); // Hide sections
    hideElement(outputOptionsSection);
    hideElement(copyButton); hideElement(downloadButton);
    hideElement(loadingIndicator);

    cleanupObjectUrls(); cleanupDroppedFileObjects();
    pathZipMap = {}; currentRawTree = []; currentIgnoreFilesContent = { gitignore: [], dockerignore: [], npmignore: [] };
    setGenerateButtonState(false);

    // Reset collapsible sections visually
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true); // Collapse extensions
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false); // Expand options
}

function resetOutputArea() { /* ... (no changes needed) ... */
    outputText.value = ''; tokenCountDiv.innerHTML = '';
    hideElement(copyButton); hideElement(downloadButton);
}

function showElement(element, displayType = 'block') { /* ... (no changes needed) ... */
    if (element) { element.style.display = displayType; element.classList.remove('hidden'); }
}

function hideElement(element) { /* ... (no changes needed) ... */
    if (element) { element.style.display = 'none'; element.classList.add('hidden'); }
}

// --- Tree View Actions ---

function toggleAllFolders(expand) { /* ... (no changes needed) ... */
    const uls = directoryStructureDiv.querySelectorAll('ul.tree-folder-ul');
    const buttons = directoryStructureDiv.querySelectorAll('button.tree-collapse-btn');
    const newIcon = expand ? 'chevron-down' : 'chevron-right';
    uls.forEach(ul => ul.classList.toggle('hidden', !expand));
    buttons.forEach(button => {
        const icon = button.querySelector('i[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', newIcon);
    });
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function toggleSelectAllFiles(select) { /* ... (no changes needed) ... */
    const checkboxes = directoryStructureDiv.querySelectorAll('input.file-checkbox');
    checkboxes.forEach(cb => {
        if (cb.checked !== select) {
            cb.checked = select; cb.indeterminate = false;
            cb.dispatchEvent(new Event('change', { bubbles: true }));
        }
    });
}

// --- Clipboard & Download ---
// handleCopyText, handleDownloadText, copyToClipboard, fallbackCopyToClipboard, showTemporaryFeedback
// ... (no changes needed in these clipboard/download functions) ...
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