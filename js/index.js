//--- File: code_llm/js/index.js ---//
import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes } from './utils.js';
import { extractZipContents } from './zip-utils.js';

let pathZipMap = {}; // Map path -> JSZip File Object
let currentObjectUrls = new Set(); // Track Object URLs for input[type=file]
let droppedFileObjects = new Map(); // Map path -> File object for dropped folders/files
let currentRawTree = []; // Store the unfiltered tree
let customExclusionPatterns = []; // Store user-added exclusion patterns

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
const resetSettingsBtn = document.getElementById('resetSettingsBtn');
const loadingIndicator = document.getElementById('loadingIndicator');
const loadingMessage = document.getElementById('loadingMessage');
const inputMessageDiv = document.getElementById('inputMessage');
const dropZone = document.getElementById('dropZone');

// Button state elements
const generateBtnSpinner = generateTextButton.querySelector('.spinner');
const generateBtnIcon = generateTextButton.querySelector('.icon');
const generateBtnText = generateTextButton.querySelector('.button-text');

// --- Collapsible Sections & Options ---

// Folder Exclusions
const folderExclusionsSection = document.getElementById('folderExclusionsSection');
const folderExclusionsContent = document.getElementById('folderExclusionsContent');
const toggleFolderExclusionsBtn = document.getElementById('toggleFolderExclusions');
const folderExclusionCheckboxes = {
    Idea: document.getElementById('excludeIdea'),
    Vscode: document.getElementById('excludeVscode'),
    NodeModules: document.getElementById('excludeNodeModules'),
    Vendor: document.getElementById('excludeVendor'),
    Pycache: document.getElementById('excludePycache'),
    Target: document.getElementById('excludeTarget'),
    Build: document.getElementById('excludeBuild'),
    Dist: document.getElementById('excludeDist'),
};
// MODIFIED: Added custom exclusion elements
const customExclusionInput = document.getElementById('customExclusionInput');
const addCustomExclusionBtn = document.getElementById('addCustomExclusionBtn');
const customExclusionsListDiv = document.getElementById('customExclusionsList');
// END MODIFICATION

// Extensions
const extensionFiltersSection = document.getElementById('extensionFiltersSection');
const extensionFiltersContent = document.getElementById('extensionFiltersContent');
const toggleExtensionFiltersBtn = document.getElementById('toggleExtensionFilters');

// Output Options
const outputOptionsSection = document.getElementById('outputOptionsSection');
const outputOptionsContent = document.getElementById('outputOptionsContent');
const toggleOutputOptionsBtn = document.getElementById('toggleOutputOptions');
const includeIndexCheckbox = document.getElementById('includeIndex');
const addLineNumbersCheckbox = document.getElementById('addLineNumbers');
const wrapCodeBlocksCheckbox = document.getElementById('wrapCodeBlocks');
const skipBinaryContentCheckbox = document.getElementById('skipBinaryContent');
const fileSeparatorInput = document.getElementById('fileSeparator');
const indexBranchInput = document.getElementById('indexBranch');
const indexEndInput = document.getElementById('indexEnd');
const indexPipeInput = document.getElementById('indexPipe');
const indexSpaceInput = document.getElementById('indexSpace');


// --- Event Listeners ---
document.addEventListener('DOMContentLoaded', function () {
    if (typeof lucide !== 'undefined') { lucide.createIcons(); } else { console.warn("'lucide' library not found."); }
    setupEventListeners();
    setupDragDropListeners();
    setupCollapsibleSections();
    renderCustomExclusions(); // Render any initial (potentially loaded) custom exclusions
    resetOutputArea();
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
    resetSettingsBtn.addEventListener('click', handleResetSettings);

    // Re-filter when folder exclusion options change
    Object.values(folderExclusionCheckboxes).forEach(checkbox => {
        if (checkbox) checkbox.addEventListener('change', reFilterCurrentTree);
    });

    // MODIFIED: Add listeners for custom exclusions
    addCustomExclusionBtn.addEventListener('click', handleAddCustomExclusion);
    customExclusionInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault(); // Prevent form submission if inside a form
            handleAddCustomExclusion();
        }
    });
    // END MODIFICATION
}

function setupCollapsibleSections() {
    toggleFolderExclusionsBtn.addEventListener('click', () => toggleSection(folderExclusionsContent, toggleFolderExclusionsBtn));
    toggleExtensionFiltersBtn.addEventListener('click', () => toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn));
    toggleOutputOptionsBtn.addEventListener('click', () => toggleSection(outputOptionsContent, toggleOutputOptionsBtn));
    // Initial states
    toggleSection(folderExclusionsContent, toggleFolderExclusionsBtn, false);
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true);
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false);
}

function toggleSection(contentElement, buttonElement, forceCollapse = null) {
    const icon = buttonElement.querySelector('i[data-lucide]'); const isCurrentlyCollapsed = contentElement.classList.contains('hidden');
    let collapse = forceCollapse ?? !isCurrentlyCollapsed;
    if (collapse) { contentElement.classList.add('hidden'); buttonElement.classList.add('collapsed'); if (icon) icon.setAttribute('data-lucide', 'chevron-right'); }
    else { contentElement.classList.remove('hidden'); buttonElement.classList.remove('collapsed'); if (icon) icon.setAttribute('data-lucide', 'chevron-down'); }
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// --- Loading State Helpers ---
function showLoading(initialMessage = "Processing...") { updateLoadingMessage(initialMessage); showElement(loadingIndicator, 'flex'); directoryPicker.disabled = true; zipPicker.disabled = true; }
function updateLoadingMessage(message) { if (loadingIndicator && loadingMessage) { loadingMessage.textContent = message; } }
function hideLoading() { hideElement(loadingIndicator); directoryPicker.disabled = false; zipPicker.disabled = false; }

// --- Input Handlers ---
function cleanupObjectUrls() { currentObjectUrls.forEach(URL.revokeObjectURL); currentObjectUrls.clear(); }
function cleanupDroppedFileObjects() { droppedFileObjects.clear(); }

async function handleDirectorySelection(event) {
    const files = event.target.files; if (files.length === 0) return;
    showLoading("Reading directory structure...");
    inputMessageDiv.textContent = 'Reading directory structure...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (zipPicker.value) { zipPicker.value = ''; pathZipMap = {}; }

    currentRawTree = [];
    const fileMap = new Map();

    updateLoadingMessage("Scanning directory files...");
    for (let file of files) {
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
        if (!cleanPath) continue;

        const objectUrl = URL.createObjectURL(file); currentObjectUrls.add(objectUrl);
        currentRawTree.push({ path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size });
        fileMap.set(cleanPath, file);
    }

    try {
        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Failed to process directory:", error);
        displayError("Error processing directory.", error);
        filterAndDisplayTree(currentRawTree);
        inputMessageDiv.textContent = 'Error processing directory.';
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

    try {
        const { tree, pathZipMap: extractedPathZipMap } = await extractZipContents(file, updateLoadingMessage);
        pathZipMap = extractedPathZipMap;
        currentRawTree = tree;

        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing zip file:", error); resetUI();
        displayError(`Failed to process the zip file.`, error);
        inputMessageDiv.textContent = 'Error processing zip.';
    } finally { hideLoading(); }
}

// --- Drag and Drop ---
function setupDragDropListeners() { dropZone.addEventListener('dragenter', handleDragEnter, false); dropZone.addEventListener('dragover', handleDragOver, false); dropZone.addEventListener('dragleave', handleDragLeave, false); dropZone.addEventListener('drop', handleDrop, false); }
function handleDragEnter(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragOver(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragLeave(e) { e.preventDefault(); e.stopPropagation(); if ((e.relatedTarget && !dropZone.contains(e.relatedTarget)) || !e.relatedTarget) dropZone.classList.remove('drag-over'); }
async function handleDrop(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('drag-over'); const items = e.dataTransfer.items; let droppedEntry = null; if (items?.length > 0 && items[0].webkitGetAsEntry) droppedEntry = items[0].webkitGetAsEntry(); if (!droppedEntry) { const files = e.dataTransfer.files; if (files?.length > 0 && files[0].name.toLowerCase().endsWith('.zip')) handleZipSelection(files[0]); else displayError('Invalid Drop: Please drop a single .zip file or a folder.'); return; } if (droppedEntry.isFile) droppedEntry.file(file => { if (file.name.toLowerCase().endsWith('.zip')) handleZipSelection(file); else displayError('Invalid Drop: Please drop a single .zip file or a folder.'); }, err => displayError("Error accessing dropped file.", err)); else if (droppedEntry.isDirectory) handleDroppedDirectory(droppedEntry); else inputMessageDiv.textContent = 'Dropped item is not a file or folder.'; }

async function handleDroppedDirectory(directoryEntry) {
    showLoading("Scanning dropped folder...");
    inputMessageDiv.textContent = 'Scanning folder...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (directoryPicker.value) directoryPicker.value = '';
    if (zipPicker.value) zipPicker.value = ''; pathZipMap = {};

    currentRawTree = [];

    try {
        await readDirectoryEntriesRecursive(directoryEntry, '', currentRawTree);
        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree(currentRawTree);
        inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing dropped directory:", error);
        displayError("Failed to read or process the dropped folder.", error); resetUI();
        inputMessageDiv.textContent = 'Error processing folder.';
    } finally { hideLoading(); }
}

async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree) {
    return new Promise(async (resolve, reject) => { const directoryReader = directoryEntry.createReader(); let allEntries = []; const readBatch = () => { directoryReader.readEntries(async (entries) => { if (!entries.length) { try { for (const entry of allEntries) { updateLoadingMessage(`Scanning: ${entry.fullPath}`); if (entry.isFile) await processDroppedFileEntry(entry, currentPath, tree); else if (entry.isDirectory) await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree); } resolve(); } catch (error) { reject(error); } } else { allEntries = allEntries.concat(entries); readBatch(); } }, reject); }; readBatch(); });
}
async function processDroppedFileEntry(fileEntry, currentPath, tree) {
    return new Promise((resolve, reject) => { fileEntry.file(file => { const cleanPath = `${currentPath}${file.name}`; droppedFileObjects.set(cleanPath, file); tree.push({ path: cleanPath, type: 'blob', urlType: 'dropped', url: null, size: file.size }); resolve(); }, reject); });
}


// --- Core Logic & Filtering ---

function reFilterCurrentTree() {
    if (currentRawTree.length > 0) {
        console.log("Re-filtering tree based on exclusions...");
        filterAndDisplayTree(currentRawTree);
    }
}

// MODIFIED: Added functions for custom exclusions
function handleAddCustomExclusion() {
    const pattern = customExclusionInput.value.trim();
    if (!pattern) return; // Ignore empty input
    addCustomExclusion(pattern);
    customExclusionInput.value = ''; // Clear input field
}

function addCustomExclusion(pattern) {
    if (customExclusionPatterns.includes(pattern)) return; // Prevent duplicates
    customExclusionPatterns.push(pattern);
    customExclusionPatterns.sort(); // Keep the list sorted
    renderCustomExclusions();
    reFilterCurrentTree(); // Update the displayed tree
}

function removeCustomExclusion(patternToRemove) {
    customExclusionPatterns = customExclusionPatterns.filter(p => p !== patternToRemove);
    renderCustomExclusions();
    reFilterCurrentTree(); // Update the displayed tree
}

function renderCustomExclusions() {
    customExclusionsListDiv.innerHTML = ''; // Clear existing list
    if (customExclusionPatterns.length > 0) {
        customExclusionPatterns.forEach(pattern => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'custom-exclusion-item';

            const patternCode = document.createElement('code');
            patternCode.textContent = pattern;
            itemDiv.appendChild(patternCode);

            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.title = `Remove exclusion: ${pattern}`;
            removeBtn.className = 'remove-exclusion-btn';
            removeBtn.innerHTML = '<i data-lucide="x-circle" class="w-4 h-4"></i>';
            removeBtn.onclick = () => removeCustomExclusion(pattern);
            itemDiv.appendChild(removeBtn);

            customExclusionsListDiv.appendChild(itemDiv);
        });
    }
    if (typeof lucide !== 'undefined') lucide.createIcons(); // Render icons
}
// END MODIFICATION


// MODIFIED: getFolderExclusionRules includes custom patterns
function getFolderExclusionRules() {
    const rules = [];
    const exclusionMap = {
        Idea: '.idea', Vscode: '.vscode', NodeModules: 'node_modules',
        Vendor: 'vendor', Pycache: '__pycache__', Target: 'target',
        Build: 'build', Dist: 'dist',
    };

    // Predefined folder rules (match if path is exactly the name, starts with name/, or contains /name/)
    for (const key in folderExclusionCheckboxes) {
        const checkbox = folderExclusionCheckboxes[key];
        const dirName = exclusionMap[key];
        if (checkbox && checkbox.checked && dirName) {
            const pattern = dirName.endsWith('/') ? dirName.slice(0, -1) : dirName; // Normalize
            rules.push(path => path === pattern || path.startsWith(`${pattern}/`) || path.includes(`/${pattern}/`));
        }
    }

    // Custom exclusion rules (simple matching for now)
    // Match if path is exactly the pattern, starts with pattern/, contains /pattern/, or ends with /pattern
    customExclusionPatterns.forEach(pattern => {
        // Normalize: remove leading/trailing slashes for comparison flexibility
        const cleanPattern = pattern.replace(/^\/+|\/+$/g, '');
        if (!cleanPattern) return; // Skip empty patterns after cleaning

        rules.push(path => {
            // Exact match
            if (path === cleanPattern) return true;
            // Starts with directory pattern
            if (path.startsWith(`${cleanPattern}/`)) return true;
            // Contains directory pattern
            if (path.includes(`/${cleanPattern}/`)) return true;
            // Ends with file pattern (check last segment)
            const lastSegment = path.substring(path.lastIndexOf('/') + 1);
            if (lastSegment === cleanPattern) return true;
            // Ends with folder pattern (if pattern itself ends with /) - check path ending
            if (pattern.endsWith('/') && path.endsWith(`/${cleanPattern}`)) return true;

            return false;
        });
    });


    // Always exclude .git directory contents
    rules.push(path => path.includes('/.git/') || path.startsWith('.git/'));
    return rules;
}


function filterAndDisplayTree(rawTree) {
    resetOutputArea();
    directoryStructureDiv.innerHTML = '';
    let filteredTree = [];

    const folderExclusionTests = getFolderExclusionRules();

    try {
        filteredTree = rawTree.filter(file => {
            const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
            if (file.type !== 'blob') return false; // Only include files

            // Check against all exclusion rules (predefined + custom)
            for (const test of folderExclusionTests) {
                if (test(normalizedPath)) {
                    // console.log(`Excluding '${normalizedPath}' due to rule.`);
                    return false; // Exclude if any rule matches
                }
            }
            return true; // Include if no rules match
        });
    } catch (filterError) {
        console.error("Error applying exclusion filters:", filterError);
        displayError("Error applying filters.", filterError);
        filteredTree = rawTree.filter(f => f.type === 'blob'); // Fallback to no filtering
    }


    if (filteredTree.length === 0) {
        directoryStructureDiv.innerHTML = '<p class="text-gray-500 p-4">No files found or all files were excluded.</p>';
        extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        hideElement(generateTextButton); hideElement(treeControlsDiv); hideElement(directoryStructureDiv);
        hideElement(folderExclusionsSection);
        hideElement(extensionFiltersSection); hideElement(outputOptionsSection);
        return;
    }

    filteredTree.sort(sortContents);
    displayDirectoryStructure(filteredTree, directoryStructureDiv, extensionFiltersContent);

    showElement(generateTextButton, 'flex'); showElement(treeControlsDiv, 'flex');
    showElement(directoryStructureDiv);
    showElement(folderExclusionsSection);
    showElement(extensionFiltersSection); showElement(outputOptionsSection);

    // Toggle sections based on their last state (or default)
    toggleSection(folderExclusionsContent, toggleFolderExclusionsBtn, folderExclusionsContent.classList.contains('hidden'));
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, extensionFiltersContent.classList.contains('hidden'));
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, outputOptionsContent.classList.contains('hidden'));

    if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function handleGenerateText() {
    outputText.value = 'Generating output...';
    tokenCountDiv.innerHTML = '';
    setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
    setGenerateButtonState(true);
    showLoading("Starting generation...");

    try {
        const selectedFiles = getSelectedFiles();
        if (selectedFiles.length === 0) { displayError('No files selected.'); setGenerateButtonState(false); hideLoading(); return; }

        const options = {
            includeIndex: includeIndexCheckbox.checked,
            addLineNumbers: addLineNumbersCheckbox.checked,
            wrapCodeBlocks: wrapCodeBlocksCheckbox.checked,
            skipBinaryContent: skipBinaryContentCheckbox.checked,
            fileSeparator: fileSeparatorInput.value || '//--- File: {path} ---//',
            indexBranch: indexBranchInput.value, indexEnd: indexEndInput.value,
            indexPipe: indexPipeInput.value, indexSpace: indexSpaceInput.value,
        };

        await new Promise(resolve => setTimeout(resolve, 50)); // UI update delay

        updateLoadingMessage(`Fetching content for ${selectedFiles.length} file(s)...`);
        await new Promise(resolve => setTimeout(resolve, 50));

        const fileContents = await fetchFileContents(selectedFiles);

        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 50));

        const formattedText = formatRepoContents(fileContents, options, updateLoadingMessage);
        outputText.value = formattedText;

        if (formattedText && !outputText.value.startsWith("Error:")) {
            setButtonDisabledState(copyButton, false); setButtonDisabledState(downloadButton, false);
        } else {
            setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
        }

    } catch (error) { console.error("Error generating text file:", error); displayError("Error during generation.", error); }
    finally {
        setGenerateButtonState(false);
        hideLoading();
    }
}


async function fetchFileContents(files) {
    const contents = await Promise.all(files.map(async file => { try { let text = ''; let path = file.path; if (file.urlType === 'zip') { const zipEntry = pathZipMap[path]; if (!zipEntry) throw new Error(`Zip entry not found: ${path}`); text = await zipEntry.async('text'); } else if (file.urlType === 'directory' && file.url) { const response = await fetch(file.url); if (!response.ok) throw new Error(`HTTP ${response.status} fetching: ${path}`); text = await response.text(); } else if (file.urlType === 'dropped') { const fileObject = droppedFileObjects.get(path); if (!fileObject) throw new Error(`Dropped file object not found: ${path}`); text = await readFileAsText(fileObject); } else { throw new Error(`Invalid file data: ${path}`); } if (/[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text) || text.includes('\uFFFD')) { console.warn(`Potential binary/unreadable file: ${path}`); return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###` }; } return { path: path, text: text }; } catch (err) { console.error(`Error fetching ${file.path}:`, err); return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###` }; } })); return contents.filter(Boolean);
}
function readFileAsText(fileObject) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = (e) => resolve(e.target.result); reader.onerror = (e) => reject(new Error(`Error reading file ${fileObject.name}: ${e.target.error}`)); reader.readAsText(fileObject); }); }

// --- UI Helpers ---

function setButtonDisabledState(button, isDisabled) { if (button) button.disabled = isDisabled; }
function setGenerateButtonState(isLoading) {
    generateTextButton.disabled = isLoading;
    if (isLoading) {
        showElement(generateBtnSpinner);
        hideElement(generateBtnIcon);
        generateBtnText.textContent = "Processing...";
    } else {
        hideElement(generateBtnSpinner);
        showElement(generateBtnIcon);
        generateBtnText.textContent = "Generate Text File";
    }
}

function displayError(userMessage, error = null) {
    let fullMessage = `Error:\n------\n${userMessage}`; if (error) { fullMessage += `\n\nDetails: ${error.message || error}`; console.error("Error:", error); } outputText.value = fullMessage; tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred.</span>'; showElement(copyButton, 'flex'); showElement(downloadButton, 'flex'); setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
}

function resetUI() {
    directoryPicker.value = ''; zipPicker.value = '';
    inputMessageDiv.textContent = '';
    directoryStructureDiv.innerHTML = '';
    extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No files loaded yet.</p>';
    resetOutputArea();

    hideElement(generateTextButton); hideElement(treeControlsDiv);
    hideElement(directoryStructureDiv);
    hideElement(folderExclusionsSection);
    hideElement(extensionFiltersSection); hideElement(outputOptionsSection);
    hideElement(loadingIndicator);

    cleanupObjectUrls(); cleanupDroppedFileObjects();
    pathZipMap = {}; currentRawTree = [];
    setGenerateButtonState(false);

    // Ensure sections are reset to their default visibility states
    toggleSection(folderExclusionsContent, toggleFolderExclusionsBtn, false); // Expanded by default
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true); // Collapsed by default
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false); // Expanded by default


    showElement(copyButton, 'flex'); showElement(downloadButton, 'flex');
    setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
}

function resetOutputArea() {
    outputText.value = ''; tokenCountDiv.innerHTML = '';
    setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
}

// MODIFIED: handleResetSettings clears custom exclusions
function handleResetSettings() {
    console.log('Resetting settings to default...');

    // --- Reset Folder Exclusions ---
    folderExclusionCheckboxes.Idea.checked = true;
    folderExclusionCheckboxes.Vscode.checked = true;
    folderExclusionCheckboxes.NodeModules.checked = true;
    folderExclusionCheckboxes.Vendor.checked = true;
    folderExclusionCheckboxes.Pycache.checked = true;
    folderExclusionCheckboxes.Target.checked = true;
    folderExclusionCheckboxes.Build.checked = true;
    folderExclusionCheckboxes.Dist.checked = true;

    // --- Reset Custom Exclusions ---
    customExclusionPatterns = [];
    renderCustomExclusions(); // Clear the UI list

    // --- Reset Output Formatting Options ---
    includeIndexCheckbox.checked = true;
    addLineNumbersCheckbox.checked = false;
    wrapCodeBlocksCheckbox.checked = true;
    skipBinaryContentCheckbox.checked = false;
    fileSeparatorInput.value = "//--- File: {path} ---//";

    // --- Reset Directory Index Characters ---
    indexBranchInput.value = "├── ";
    indexEndInput.value = "└── ";
    indexPipeInput.value = "│   ";
    indexSpaceInput.value = "    ";

    // Re-filter if a tree is currently displayed
    reFilterCurrentTree();

    showTemporaryFeedback(resetSettingsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Reset!', 1500);
    if (typeof lucide !== 'undefined') lucide.createIcons();
}
// END MODIFICATION


function showElement(element, displayType = 'block') { if (element) { element.style.display = displayType; element.classList.remove('hidden'); } }
function hideElement(element) { if (element) { element.style.display = 'none'; element.classList.add('hidden'); } }

// --- Tree View Actions ---
function toggleAllFolders(expand) { const uls = directoryStructureDiv.querySelectorAll('ul.tree-folder-ul'); const buttons = directoryStructureDiv.querySelectorAll('button.tree-collapse-btn'); const newIcon = expand ? 'chevron-down' : 'chevron-right'; uls.forEach(ul => ul.classList.toggle('hidden', !expand)); buttons.forEach(button => { const icon = button.querySelector('i[data-lucide]'); if (icon) icon.setAttribute('data-lucide', newIcon); }); if (typeof lucide !== 'undefined') lucide.createIcons(); }
function toggleSelectAllFiles(select) { const checkboxes = directoryStructureDiv.querySelectorAll('input.file-checkbox'); checkboxes.forEach(cb => { if (cb.checked !== select) { cb.checked = select; cb.indeterminate = false; cb.dispatchEvent(new Event('change', { bubbles: true })); } }); }

// --- Clipboard & Download ---
function handleCopyText() { const textToCopy = outputText.value; if (copyButton.disabled || !textToCopy.trim() || textToCopy.startsWith("Error:\n------")) { console.warn("Copy attempted on disabled button or invalid content."); return; } copyToClipboard(textToCopy).then(() => showTemporaryFeedback(copyButton, '<i data-lucide="check" class="w-5 h-5 mr-2"></i> Copied!')).catch(err => { alert('Failed to copy automatically.'); console.error('Failed to copy: ', err); }); }
function handleDownloadText() { const textToDownload = outputText.value; if (downloadButton.disabled || !textToDownload.trim() || textToDownload.startsWith("Error:\n------")) { console.warn("Download attempted on disabled button or invalid content."); return; } try { const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'repo2txt_output.txt'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); } catch (error) { console.error("Error creating download:", error); displayError('Could not initiate download.', error); } }
function copyToClipboard(text) { if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(err => fallbackCopyToClipboard(text)); else return fallbackCopyToClipboard(text); }
function fallbackCopyToClipboard(text) { return new Promise((resolve, reject) => { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.focus(); ta.select(); try { const success = document.execCommand('copy'); if (success) resolve(); else reject(new Error('execCommand failed')); } catch (err) { reject(err); } finally { document.body.removeChild(ta); } }); }
function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) {
    const originalHtml = buttonElement.innerHTML;
    const originalDisabled = buttonElement.disabled;
    buttonElement.innerHTML = messageHtml;
    if (typeof lucide !== 'undefined') lucide.createIcons(); // Render icons in the temp message
    buttonElement.disabled = true; // Temporarily disable during feedback

    setTimeout(() => {
        if (document.body.contains(buttonElement)) {
            buttonElement.innerHTML = originalHtml;
            if (typeof lucide !== 'undefined') lucide.createIcons(); // Render original icons
            buttonElement.disabled = originalDisabled; // Restore original disabled state
        }
    }, duration);
}