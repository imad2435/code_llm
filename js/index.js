import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes } from './utils.js';
import { extractZipContents } from './zip-utils.js';

let pathZipMap = {}; // Map path -> JSZip File Object
let currentObjectUrls = new Set(); // Track Object URLs for input[type=file]
let droppedFileObjects = new Map(); // Map path -> File object for dropped folders/files

// --- UI Elements Cache ---
const directoryPicker = document.getElementById('directoryPicker');
const zipPicker = document.getElementById('zipPicker');
const directoryStructureDiv = document.getElementById('directoryStructure');
const generateTextButton = document.getElementById('generateTextButton');
const outputText = document.getElementById('outputText');
const tokenCountDiv = document.getElementById('tokenCount');
const copyButton = document.getElementById('copyButton');
const downloadButton = document.getElementById('downloadButton');
const treeControlsDiv = document.getElementById('treeControls');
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

// Collapsible sections and options
const ignoreFileOptionsSection = document.getElementById('ignoreFileOptionsSection');
const ignoreOptionsContent = document.getElementById('ignoreOptionsContent');
const toggleIgnoreOptionsBtn = document.getElementById('toggleIgnoreOptions');
const useDockerignoreCheckbox = document.getElementById('useDockerignore');
const useNpmignoreCheckbox = document.getElementById('useNpmignore');
const useEslintignoreCheckbox = document.getElementById('useEslintignore'); // New
const usePrettierignoreCheckbox = document.getElementById('usePrettierignore'); // New
const useStylelintignoreCheckbox = document.getElementById('useStylelintignore'); // New

const extensionFiltersSection = document.getElementById('extensionFiltersSection');
const extensionFiltersContent = document.getElementById('extensionFiltersContent');
const toggleExtensionFiltersBtn = document.getElementById('toggleExtensionFilters');

const outputOptionsSection = document.getElementById('outputOptionsSection');
const outputOptionsContent = document.getElementById('outputOptionsContent');
const toggleOutputOptionsBtn = document.getElementById('toggleOutputOptions');
const excludeSkippedCheckbox = document.getElementById('excludeSkipped');

// Map ignore file type names to their checkbox elements
const ignoreCheckboxes = {
    dockerignore: useDockerignoreCheckbox,
    npmignore: useNpmignoreCheckbox,
    eslintignore: useEslintignoreCheckbox,
    prettierignore: usePrettierignoreCheckbox,
    stylelintignore: useStylelintignoreCheckbox,
};
// Map file names to their type key in currentIgnoreFilesContent
const ignoreFileNameToType = {
    '.dockerignore': 'dockerignore',
    '.npmignore': 'npmignore',
    '.eslintignore': 'eslintignore',
    '.prettierignore': 'prettierignore',
    '.stylelintignore': 'stylelintignore',
};

// --- Event Listeners ---
document.addEventListener('DOMContentLoaded', function () {
    if (typeof ignore === 'undefined') {
        console.error("Error: 'ignore' library function not found.");
        displayError("Initialization Error: Could not find the file filtering library ('ignore').");
    }
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    } else { console.warn("'lucide' library not found."); }
    setupEventListeners();
    setupDragDropListeners();
    setupCollapsibleSections();
});

function setupEventListeners() {
    directoryPicker.addEventListener('change', handleDirectorySelection);
    zipPicker.addEventListener('change', (event) => handleZipSelection(event.target.files[0]));
    generateTextButton.addEventListener('click', handleGenerateText);
    copyButton.addEventListener('click', handleCopyText);
    downloadButton.addEventListener('click', handleDownloadText);

    // Tree Controls
    expandAllBtn.addEventListener('click', () => toggleAllFolders(true));
    collapseAllBtn.addEventListener('click', () => toggleAllFolders(false));
    selectAllBtn.addEventListener('click', () => toggleSelectAllFiles(true));
    deselectAllBtn.addEventListener('click', () => toggleSelectAllFiles(false));

    // Re-filter when any ignore option changes
    Object.values(ignoreCheckboxes).forEach(checkbox => {
        if (checkbox) checkbox.addEventListener('change', reFilterCurrentTree);
    });
}

function setupCollapsibleSections() {
    toggleIgnoreOptionsBtn.addEventListener('click', () => toggleSection(ignoreOptionsContent, toggleIgnoreOptionsBtn));
    toggleExtensionFiltersBtn.addEventListener('click', () => toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn));
    toggleOutputOptionsBtn.addEventListener('click', () => toggleSection(outputOptionsContent, toggleOutputOptionsBtn));

    // Initial states (can adjust these)
    toggleSection(ignoreOptionsContent, toggleIgnoreOptionsBtn, false); // Keep Ignore Options expanded initially
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true); // Collapse extensions
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false); // Keep Output Options expanded
}

function toggleSection(contentElement, buttonElement, forceCollapse = null) {
    const icon = buttonElement.querySelector('i[data-lucide]');
    const isCurrentlyCollapsed = contentElement.classList.contains('hidden');
    let collapse = forceCollapse ?? !isCurrentlyCollapsed; // Determine final state

    if (collapse) {
        contentElement.classList.add('hidden');
        buttonElement.classList.add('collapsed');
        if (icon) icon.setAttribute('data-lucide', 'chevron-right');
    } else {
        contentElement.classList.remove('hidden');
        buttonElement.classList.remove('collapsed');
        if (icon) icon.setAttribute('data-lucide', 'chevron-down');
    }
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

// --- Loading State Helpers ---
// showLoading, updateLoadingMessage, hideLoading (no changes)
function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage); showElement(loadingIndicator, 'flex');
    directoryPicker.disabled = true; zipPicker.disabled = true;
}
function updateLoadingMessage(message) { if (loadingIndicator && loadingMessage) { loadingMessage.textContent = message; } }
function hideLoading() { hideElement(loadingIndicator); directoryPicker.disabled = false; zipPicker.disabled = false; }

// --- Input Handlers ---
let currentRawTree = []; // Store the unfiltered tree for re-filtering
let currentIgnoreFilesContent = { // Initialize with all keys
    gitignore: [], dockerignore: [], npmignore: [],
    eslintignore: [], prettierignore: [], stylelintignore: []
};

/** Revokes previously created object URLs */
function cleanupObjectUrls() { /* ... (no changes) ... */ currentObjectUrls.forEach(URL.revokeObjectURL); currentObjectUrls.clear(); }
/** Clears stored file objects from dropped folders */
function cleanupDroppedFileObjects() { /* ... (no changes) ... */ droppedFileObjects.clear(); }

// Gets the current state of which ignore files are enabled
function getEnabledIgnoreOptions() {
    const options = {};
    for (const type in ignoreCheckboxes) {
        if (ignoreCheckboxes[type]) {
            options[`use${type.charAt(0).toUpperCase() + type.slice(1)}`] = ignoreCheckboxes[type].checked;
        }
    }
    return options;
}

async function handleDirectorySelection(event) {
    const files = event.target.files; if (files.length === 0) return;
    showLoading("Reading directory structure...");
    inputMessageDiv.textContent = 'Reading directory structure...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (zipPicker.value) { zipPicker.value = ''; pathZipMap = {}; }

    // Prepare promise arrays for all potential ignore files
    const ignorePromises = { gitignore: [], dockerignore: [], npmignore: [], eslintignore: [], prettierignore: [], stylelintignore: [] };
    currentRawTree = [];
    const fileMap = new Map();
    const enabledOptions = getEnabledIgnoreOptions(); // Check which are enabled *now*

    updateLoadingMessage("Scanning directory files...");
    for (let file of files) {
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
        if (!cleanPath) continue;

        const objectUrl = URL.createObjectURL(file); currentObjectUrls.add(objectUrl);
        currentRawTree.push({ path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size });
        fileMap.set(cleanPath, file);

        // Check for .gitignore (always)
        if (cleanPath === '.gitignore' || cleanPath.endsWith('/.gitignore')) {
            ignorePromises.gitignore.push(readIgnoreFile(file, cleanPath));
        } else {
            // Check other ignore files only if enabled
            const fileName = cleanPath.split('/').pop();
            const fileType = ignoreFileNameToType[fileName];
            const optionKey = fileType ? `use${fileType.charAt(0).toUpperCase() + fileType.slice(1)}` : null;
            // Only check root-level files and if the corresponding option is enabled
            if (fileType && enabledOptions[optionKey] && !cleanPath.includes('/')) {
                ignorePromises[fileType].push(readIgnoreFile(file, cleanPath));
            }
        }
    }

    try {
        updateLoadingMessage(`Reading ignore files...`);
        // Reset content before reading
        currentIgnoreFilesContent = { gitignore: [], dockerignore: [], npmignore: [], eslintignore: [], prettierignore: [], stylelintignore: [] };

        // Wait for all relevant promises
        const promiseResults = await Promise.all(
            Object.entries(ignorePromises).map(async ([type, promises]) => {
                const content = await Promise.all(promises);
                return [type, content.flat()]; // Return [type, flattened_rules]
            })
        );

        // Populate currentIgnoreFilesContent from results
        promiseResults.forEach(([type, rules]) => {
            currentIgnoreFilesContent[type] = rules;
        });
        // Always ensure .git/** is present in gitignore rules
        currentIgnoreFilesContent.gitignore.unshift('.git/**');
        // Deduplicate (optional but good practice)
        currentIgnoreFilesContent.gitignore = [...new Set(currentIgnoreFilesContent.gitignore)];


        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Failed to process ignore files:", error);
        displayError("Error processing one or more ignore files.", error);
        currentIgnoreFilesContent = { gitignore: ['.git/**'], dockerignore: [], npmignore: [], eslintignore: [], prettierignore: [], stylelintignore: [] }; // Reset to safe default
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
        inputMessageDiv.textContent = 'Error processing ignore files.';
    } finally {
        hideLoading(); fileMap.clear();
    }
}

async function handleZipSelection(file) {
    if (!file) return;
    showLoading("Processing zip file...");
    inputMessageDiv.textContent = 'Processing zip file...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (directoryPicker.value) directoryPicker.value = '';
    if (zipPicker.files.length > 0 && zipPicker.files[0] !== file) zipPicker.value = '';

    const options = getEnabledIgnoreOptions(); // Get current state of checkboxes

    try {
        const { tree, ignoreFiles, pathZipMap: extractedPathZipMap } = await extractZipContents(file, options, updateLoadingMessage);
        pathZipMap = extractedPathZipMap;
        currentRawTree = tree;
        currentIgnoreFilesContent = ignoreFiles; // Store all rules read from zip

        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing zip file:", error); resetUI();
        displayError(`Failed to process the zip file.`, error);
        inputMessageDiv.textContent = 'Error processing zip.';
    } finally { hideLoading(); }
}

async function readIgnoreFile(file, filePath) { /* ... (no changes needed) ... */
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target.result; const lines = content.split('\n');
                const basePath = filePath.includes('/') ? filePath.substring(0, filePath.lastIndexOf('/')) : '';
                const rules = [];
                lines.forEach(line => {
                    line = line.trim();
                    if (line && !line.startsWith('#')) {
                        const rule = (line.startsWith('/') || !basePath) ? line : `${basePath}/${line}`;
                        rules.push(rule);
                    }
                }); resolve(rules);
            } catch (readError) { reject(new Error(`Error processing ${filePath}: ${readError.message}`)); }
        }; reader.onerror = (e) => reject(new Error(`Error reading ${filePath}: ${e.target.error}`));
        reader.readAsText(file);
    });
}

// --- Drag and Drop ---

function setupDragDropListeners() { /* ... (no changes) ... */
    dropZone.addEventListener('dragenter', handleDragEnter, false);
    dropZone.addEventListener('dragover', handleDragOver, false);
    dropZone.addEventListener('dragleave', handleDragLeave, false);
    dropZone.addEventListener('drop', handleDrop, false);
}
function handleDragEnter(e) { /* ... (no changes) ... */ e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragOver(e) { /* ... (no changes) ... */ e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragLeave(e) { /* ... (no changes) ... */
    e.preventDefault(); e.stopPropagation();
    if ((e.relatedTarget && !dropZone.contains(e.relatedTarget)) || !e.relatedTarget) dropZone.classList.remove('drag-over');
}
async function handleDrop(e) { /* ... (no changes) ... */
    e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('drag-over');
    const items = e.dataTransfer.items; let droppedEntry = null;
    if (items?.length > 0 && items[0].webkitGetAsEntry) droppedEntry = items[0].webkitGetAsEntry();
    if (!droppedEntry) { const files = e.dataTransfer.files; if (files?.length > 0 && files[0].name.toLowerCase().endsWith('.zip')) handleZipSelection(files[0]); else displayError('Invalid Drop: Please drop a single .zip file or a folder.'); return; }
    if (droppedEntry.isFile) droppedEntry.file(file => { if (file.name.toLowerCase().endsWith('.zip')) handleZipSelection(file); else displayError('Invalid Drop: Please drop a single .zip file or a folder.'); }, err => displayError("Error accessing dropped file.", err));
    else if (droppedEntry.isDirectory) handleDroppedDirectory(droppedEntry);
    else inputMessageDiv.textContent = 'Dropped item is not a file or folder.';
}

async function handleDroppedDirectory(directoryEntry) {
    showLoading("Scanning dropped folder...");
    inputMessageDiv.textContent = 'Scanning folder...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (directoryPicker.value) directoryPicker.value = '';
    if (zipPicker.value) zipPicker.value = ''; pathZipMap = {};

    const ignorePromises = { gitignore: [], dockerignore: [], npmignore: [], eslintignore: [], prettierignore: [], stylelintignore: [] };
    currentRawTree = [];
    const enabledOptions = getEnabledIgnoreOptions();

    try {
        await readDirectoryEntriesRecursive(directoryEntry, '', currentRawTree, ignorePromises, enabledOptions);

        updateLoadingMessage(`Reading ignore files...`);
        // Reset content before reading
        currentIgnoreFilesContent = { gitignore: [], dockerignore: [], npmignore: [], eslintignore: [], prettierignore: [], stylelintignore: [] };

        const promiseResults = await Promise.all(
            Object.entries(ignorePromises).map(async ([type, promises]) => [type, (await Promise.all(promises)).flat()])
        );
        promiseResults.forEach(([type, rules]) => { currentIgnoreFilesContent[type] = rules; });
        currentIgnoreFilesContent.gitignore.unshift('.git/**'); // Ensure .git is ignored
        currentIgnoreFilesContent.gitignore = [...new Set(currentIgnoreFilesContent.gitignore)]; // Dedupe


        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing dropped directory:", error);
        displayError("Failed to read or process the dropped folder.", error); resetUI();
        inputMessageDiv.textContent = 'Error processing folder.';
    } finally { hideLoading(); }
}

// Pass enabledOptions down
async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree, ignorePromises, enabledOptions) {
    return new Promise(async (resolve, reject) => {
        const directoryReader = directoryEntry.createReader(); let allEntries = [];
        const readBatch = () => {
            directoryReader.readEntries(async (entries) => {
                if (!entries.length) {
                    try {
                        for (const entry of allEntries) {
                            updateLoadingMessage(`Scanning: ${entry.fullPath}`);
                            if (entry.isFile) await processDroppedFileEntry(entry, currentPath, tree, ignorePromises, enabledOptions);
                            else if (entry.isDirectory) await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree, ignorePromises, enabledOptions); // Pass options down
                        } resolve();
                    } catch (error) { reject(error); }
                } else { allEntries = allEntries.concat(entries); readBatch(); }
            }, reject);
        }; readBatch();
    });
}

// Pass enabledOptions down
async function processDroppedFileEntry(fileEntry, currentPath, tree, ignorePromises, enabledOptions) {
    return new Promise((resolve, reject) => {
        fileEntry.file(file => {
            const cleanPath = `${currentPath}${file.name}`;
            droppedFileObjects.set(cleanPath, file);
            tree.push({ path: cleanPath, type: 'blob', urlType: 'dropped', url: null, size: file.size });

            // Check for ignore files based on enabled options
            if (cleanPath === '.gitignore' || cleanPath.endsWith('/.gitignore')) {
                ignorePromises.gitignore.push(readIgnoreFile(file, cleanPath));
            } else {
                const fileName = cleanPath.split('/').pop();
                const fileType = ignoreFileNameToType[fileName];
                const optionKey = fileType ? `use${fileType.charAt(0).toUpperCase() + fileType.slice(1)}` : null;
                // Check root level and if option enabled
                if (fileType && enabledOptions[optionKey] && !cleanPath.includes('/')) {
                    ignorePromises[fileType].push(readIgnoreFile(file, cleanPath));
                }
            }
            resolve();
        }, reject);
    });
}

// --- Core Logic ---

function reFilterCurrentTree() {
    if (currentRawTree.length > 0) {
        console.log("Re-filtering tree due to ignore option change...");
        // For directory/drop sources, we rely on the initially read content stored in currentIgnoreFilesContent.
        // We don't re-read files here, just re-apply filtering based on current checkbox states.
        filterAndDisplayTree(currentRawTree, currentIgnoreFilesContent);
    }
}

function filterAndDisplayTree(rawTree, ignoreFiles) {
    resetOutputArea();
    directoryStructureDiv.innerHTML = '';

    // Ensure ignoreFiles is an object and provide defaults for all types
    const allIgnoreRules = {
        gitignore: [], dockerignore: [], npmignore: [],
        eslintignore: [], prettierignore: [], stylelintignore: [],
        ...(ignoreFiles || {}) // Merge loaded rules, overwriting defaults if present
    };

    let filteredTree = [];

    if (typeof ignore === 'undefined') {
        console.warn("Ignore library not available.");
        filteredTree = rawTree.filter(file => file.type === 'blob');
        // Error display handled elsewhere or could be added here
    } else {
        try {
            const ig = ignore().add(allIgnoreRules.gitignore); // Always start with gitignore

            // Conditionally add rules from other enabled ignore files
            for (const type in ignoreCheckboxes) {
                if (ignoreCheckboxes[type]?.checked && allIgnoreRules[type]?.length > 0) {
                    console.log(`Applying ${allIgnoreRules[type].length} .${type} rules.`);
                    ig.add(allIgnoreRules[type]);
                }
            }

            filteredTree = rawTree.filter(file => {
                const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
                return file.type === 'blob' && !ig.ignores(normalizedPath);
            });
        } catch (libError) {
            console.error("Error applying ignore rules:", libError);
            displayError("An error occurred while applying ignore rules.", libError);
            filteredTree = rawTree.filter(file => file.type === 'blob'); // Fallback
        }
    }

    if (filteredTree.length === 0) {
        directoryStructureDiv.innerHTML = '<p class="text-gray-500 p-4">No files found or all files were ignored.</p>';
        extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        hideElement(generateTextButton); hideElement(treeControlsDiv);
        hideElement(directoryStructureDiv);
        hideElement(ignoreFileOptionsSection); // Hide sections if no files
        hideElement(extensionFiltersSection);
        hideElement(outputOptionsSection);
        return;
    }

    filteredTree.sort(sortContents);
    displayDirectoryStructure(filteredTree, directoryStructureDiv, extensionFiltersContent);

    showElement(generateTextButton, 'flex'); showElement(treeControlsDiv, 'flex');
    showElement(directoryStructureDiv);
    showElement(ignoreFileOptionsSection); // Show sections now that there are files
    showElement(extensionFiltersSection);
    showElement(outputOptionsSection);

    // Restore visual state of collapsible sections
    toggleSection(ignoreOptionsContent, toggleIgnoreOptionsBtn, ignoreOptionsContent.classList.contains('hidden'));
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, extensionFiltersContent.classList.contains('hidden'));
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, outputOptionsContent.classList.contains('hidden'));

    if (typeof lucide !== 'undefined') lucide.createIcons();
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
        const options = {
            includeIndex: document.getElementById('includeIndex').checked,
            addLineNumbers: document.getElementById('addLineNumbers').checked,
            wrapCodeBlocks: document.getElementById('wrapCodeBlocks').checked,
            excludeSkipped: excludeSkippedCheckbox.checked,
            fileSeparator: document.getElementById('fileSeparator').value || '//--- File: {path} ---//'
        };
        await new Promise(resolve => setTimeout(resolve, 20));
        updateLoadingMessage(`Fetching content for ${selectedFiles.length} files...`);
        const fileContents = await fetchFileContents(selectedFiles);
        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 20));
        const formattedText = formatRepoContents(fileContents, options, updateLoadingMessage);
        outputText.value = formattedText;
        if (formattedText && !outputText.value.startsWith("Error:")) {
            showElement(copyButton, 'flex'); showElement(downloadButton, 'flex');
        }
    } catch (error) {
        console.error("Error generating text file:", error);
        displayError("An error occurred during generation.", error);
    } finally {
        setGenerateButtonState(false); hideLoading();
    }
}

async function fetchFileContents(files) { /* ... (no changes needed) ... */
    const contents = await Promise.all(files.map(async file => {
        try {
            let text = ''; let path = file.path;
            if (file.urlType === 'zip') { const zipEntry = pathZipMap[path]; if (!zipEntry) throw new Error(`Zip entry not found: ${path}`); text = await zipEntry.async('text'); }
            else if (file.urlType === 'directory' && file.url) { const response = await fetch(file.url); if (!response.ok) throw new Error(`HTTP ${response.status} fetching: ${path}`); text = await response.text(); }
            else if (file.urlType === 'dropped') { const fileObject = droppedFileObjects.get(path); if (!fileObject) throw new Error(`Dropped file object not found: ${path}`); text = await readFileAsText(fileObject); }
            else { throw new Error(`Invalid file data: ${path}`); }
            if (/[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text) || text.includes('\uFFFD')) { console.warn(`Potential binary/unreadable file: ${path}`); return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###` }; }
            return { path: path, text: text };
        } catch (err) { console.error(`Error fetching ${file.path}:`, err); return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###` }; }
    })); return contents.filter(Boolean);
}
function readFileAsText(fileObject) { /* ... (no changes needed) ... */ return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = (e) => resolve(e.target.result); reader.onerror = (e) => reject(new Error(`Error reading file ${fileObject.name}: ${e.target.error}`)); reader.readAsText(fileObject); }); }


// --- UI Helpers ---

function setGenerateButtonState(isLoading, message = "Generate Text File") { /* ... (no changes) ... */ generateTextButton.disabled = isLoading; if (isLoading) { showElement(generateBtnSpinner); hideElement(generateBtnIcon); generateBtnText.textContent = message; } else { hideElement(generateBtnSpinner); showElement(generateBtnIcon); generateBtnText.textContent = "Generate Text File"; } }
function displayError(userMessage, error = null) { /* ... (no changes) ... */ let fullMessage = `Error:\n------\n${userMessage}`; if (error) { fullMessage += `\n\nDetails: ${error.message || error}`; console.error("Error:", error); } outputText.value = fullMessage; tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred.</span>'; hideElement(copyButton); hideElement(downloadButton); }

function resetUI() {
    directoryPicker.value = ''; zipPicker.value = '';
    inputMessageDiv.textContent = '';
    directoryStructureDiv.innerHTML = '';
    extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No files loaded yet.</p>';
    resetOutputArea();

    hideElement(generateTextButton); hideElement(treeControlsDiv);
    hideElement(directoryStructureDiv);
    hideElement(ignoreFileOptionsSection); // Hide sections on reset
    hideElement(extensionFiltersSection);
    hideElement(outputOptionsSection);
    hideElement(copyButton); hideElement(downloadButton);
    hideElement(loadingIndicator);

    cleanupObjectUrls(); cleanupDroppedFileObjects();
    pathZipMap = {}; currentRawTree = [];
    currentIgnoreFilesContent = { gitignore: [], dockerignore: [], npmignore: [], eslintignore: [], prettierignore: [], stylelintignore: [] }; // Reset all
    setGenerateButtonState(false);

    // Reset collapsible sections visually
    toggleSection(ignoreOptionsContent, toggleIgnoreOptionsBtn, false); // Expand ignore options
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true); // Collapse extensions
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false); // Expand output options
}

function resetOutputArea() { /* ... (no changes) ... */ outputText.value = ''; tokenCountDiv.innerHTML = ''; hideElement(copyButton); hideElement(downloadButton); }
function showElement(element, displayType = 'block') { /* ... (no changes) ... */ if (element) { element.style.display = displayType; element.classList.remove('hidden'); } }
function hideElement(element) { /* ... (no changes) ... */ if (element) { element.style.display = 'none'; element.classList.add('hidden'); } }


// --- Tree View Actions ---
function toggleAllFolders(expand) { /* ... (no changes) ... */ const uls = directoryStructureDiv.querySelectorAll('ul.tree-folder-ul'); const buttons = directoryStructureDiv.querySelectorAll('button.tree-collapse-btn'); const newIcon = expand ? 'chevron-down' : 'chevron-right'; uls.forEach(ul => ul.classList.toggle('hidden', !expand)); buttons.forEach(button => { const icon = button.querySelector('i[data-lucide]'); if (icon) icon.setAttribute('data-lucide', newIcon); }); if (typeof lucide !== 'undefined') lucide.createIcons(); }
function toggleSelectAllFiles(select) { /* ... (no changes) ... */ const checkboxes = directoryStructureDiv.querySelectorAll('input.file-checkbox'); checkboxes.forEach(cb => { if (cb.checked !== select) { cb.checked = select; cb.indeterminate = false; cb.dispatchEvent(new Event('change', { bubbles: true })); } }); }

// --- Clipboard & Download ---
function handleCopyText() { /* ... (no changes) ... */ const textToCopy = outputText.value; if (!textToCopy.trim() || textToCopy.startsWith("Error:\n------")) { displayError("Nothing valid to copy."); return; } copyToClipboard(textToCopy).then(() => showTemporaryFeedback(copyButton, '<i data-lucide="check" class="w-5 h-5 mr-2"></i> Copied!')).catch(err => { alert('Failed to copy automatically.'); console.error('Failed to copy: ', err); }); }
function handleDownloadText() { /* ... (no changes) ... */ const textToDownload = outputText.value; if (!textToDownload.trim() || textToDownload.startsWith("Error:\n------")) { displayError('No valid content to download.'); return; } try { const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'repo2txt_output.txt'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); } catch (error) { console.error("Error creating download:", error); displayError('Could not initiate download.', error); } }
function copyToClipboard(text) { /* ... (no changes) ... */ if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(err => fallbackCopyToClipboard(text)); else return fallbackCopyToClipboard(text); }
function fallbackCopyToClipboard(text) { /* ... (no changes) ... */ return new Promise((resolve, reject) => { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.focus(); ta.select(); try { const success = document.execCommand('copy'); if (success) resolve(); else reject(new Error('execCommand failed')); } catch (err) { reject(err); } finally { document.body.removeChild(ta); } }); }
function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) { /* ... (no changes) ... */ const originalHtml = buttonElement.innerHTML; const originalDisabled = buttonElement.disabled; buttonElement.innerHTML = messageHtml; if (typeof lucide !== 'undefined') lucide.createIcons(); buttonElement.disabled = true; setTimeout(() => { buttonElement.innerHTML = originalHtml; if (typeof lucide !== 'undefined') lucide.createIcons(); buttonElement.disabled = originalDisabled; }, duration); }