//--- File: code_llm/js/index.js ---//
import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes } from './utils.js';
import { extractZipContents } from './zip-utils.js';

// --- State Variables ---
let pathZipMap = {};
let currentObjectUrls = new Set();
let droppedFileObjects = new Map();
let currentRawTree = [];
let customExclusionPatterns = [];
let customIncludePatterns = [];
const USER_PRESET_PREFIX = 'repo2txt_preset_'; // Prefix for localStorage keys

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
const generateBtnSpinner = generateTextButton.querySelector('.spinner');
const generateBtnIcon = generateTextButton.querySelector('.icon');
const generateBtnText = generateTextButton.querySelector('.button-text');

// --- Config & Presets Elements ---
const presetsSection = document.getElementById('presetsSection');
const presetsContent = document.getElementById('presetsContent');
const togglePresetsBtn = document.getElementById('togglePresets');
const filterPresetsSelect = document.getElementById('filterPresetsSelect'); // Changed ID
const savePresetBtn = document.getElementById('savePresetBtn'); // Changed ID
const loadConfigBtn = document.getElementById('loadConfigBtn');
const loadConfigFileInput = document.getElementById('loadConfigFileInput');
const deletePresetContainer = document.getElementById('deletePresetContainer');
const deletePresetBtn = document.getElementById('deletePresetBtn');

// --- Include/Exclude Pattern Elements ---
const filterPatternsSection = document.getElementById('filterPatternsSection');
const filterPatternsContent = document.getElementById('filterPatternsContent');
const toggleFilterPatternsBtn = document.getElementById('toggleFilterPatterns');
const customExclusionInput = document.getElementById('customExclusionInput');
const addCustomExclusionBtn = document.getElementById('addCustomExclusionBtn');
const customExclusionsListDiv = document.getElementById('customExclusionsList');
const customIncludeInput = document.getElementById('customIncludeInput');
const addCustomIncludeBtn = document.getElementById('addCustomIncludeBtn');
const customInclusionsListDiv = document.getElementById('customInclusionsList');

// --- Common Folder Exclusion Elements ---
const commonExclusionsSection = document.getElementById('commonExclusionsSection');
const commonExclusionsContent = document.getElementById('commonExclusionsContent');
const toggleCommonExclusionsBtn = document.getElementById('toggleCommonExclusions');
const commonExclusionCheckboxes = Array.from(document.querySelectorAll('.common-exclusion-checkbox'));

// --- Other Section Elements ---
const extensionFiltersSection = document.getElementById('extensionFiltersSection');
const extensionFiltersContent = document.getElementById('extensionFiltersContent');
const toggleExtensionFiltersBtn = document.getElementById('toggleExtensionFilters');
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

// --- Built-in Filter Presets Definition ---
const builtInPresets = {
    python_backend: {
        name: "Python Backend", // Display name
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: false, commonExcludeVendor: false, commonExcludePycache: true, commonExcludeTarget: false, commonExcludeBuild: false, commonExcludeDist: false },
            customExclusions: [".venv/", "*.pyc", ".pytest_cache/", "instance/", ".git/"], customInclusions: ["*.py", "*.json", "*.yaml", "*.yml", "*.toml", "requirements*.txt", "Dockerfile", ".dockerignore", "README*"],
            outputOptions: { includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    " }
        }
    },
    react_frontend: {
        name: "React Frontend",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: false, commonExcludePycache: false, commonExcludeTarget: false, commonExcludeBuild: true, commonExcludeDist: true },
            customExclusions: ["coverage/", "*.log", ".git/"], customInclusions: ["src/", "*.json", "*.html", "public/", "README*"], // Simplified inclusion
            outputOptions: { includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    " }
        }
    },
    node_api: {
        name: "Node.js API",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: false, commonExcludePycache: false, commonExcludeTarget: false, commonExcludeBuild: false, commonExcludeDist: true },
            customExclusions: ["coverage/", "*.log", ".git/"], customInclusions: ["src/", "*.json", "*.yaml", "*.yml", "Dockerfile", ".dockerignore", "README*"],
            outputOptions: { includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    " }
        }
    },
    docs_only: {
        name: "Documentation Only",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: true, commonExcludePycache: true, commonExcludeTarget: true, commonExcludeBuild: true, commonExcludeDist: true },
            customExclusions: [".*"], customInclusions: ["*.md", "*.rst", "*.txt", "docs/", "README*"],
            outputOptions: { includeIndex: true, addLineNumbers: false, wrapCodeBlocks: false, skipBinaryContent: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    " }
        }
    }
};


// --- Initialization ---
document.addEventListener('DOMContentLoaded', function () {
    if (typeof lucide !== 'undefined') { lucide.createIcons(); } else { console.warn("'lucide' library not found."); }
    setupEventListeners();
    setupDragDropListeners();
    setupCollapsibleSections();
    populatePresetDropdown(); // Populate dropdown on load
    renderCustomPatterns();
    resetOutputArea();
});

// --- Event Listeners Setup ---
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

    // Config & Presets
    filterPresetsSelect.addEventListener('change', handlePresetChange);
    savePresetBtn.addEventListener('click', handleSavePreset); // Changed handler
    loadConfigBtn.addEventListener('click', handleLoadConfigClick);
    loadConfigFileInput.addEventListener('change', handleLoadConfigFile);
    deletePresetBtn.addEventListener('click', handleDeletePreset); // Listener for delete button

    // Common folder exclusion checkboxes
    commonExclusionCheckboxes.forEach(checkbox => {
        checkbox.addEventListener('change', () => {
            filterPresetsSelect.value = ""; // Selection changed, invalidate preset choice
            hideElement(deletePresetContainer);
            reFilterCurrentTree();
        });
    });

    // Custom Exclusions & Inclusions (invalidate preset choice on change)
    addCustomExclusionBtn.addEventListener('click', () => { filterPresetsSelect.value = ""; hideElement(deletePresetContainer); handleAddCustomExclusion(); });
    customExclusionInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); filterPresetsSelect.value = ""; hideElement(deletePresetContainer); handleAddCustomExclusion(); } });
    addCustomIncludeBtn.addEventListener('click', () => { filterPresetsSelect.value = ""; hideElement(deletePresetContainer); handleAddCustomInclude(); });
    customIncludeInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); filterPresetsSelect.value = ""; hideElement(deletePresetContainer); handleAddCustomInclude(); } });

    // Output options changes also invalidate preset selection
    [includeIndexCheckbox, addLineNumbersCheckbox, wrapCodeBlocksCheckbox, skipBinaryContentCheckbox, fileSeparatorInput, indexBranchInput, indexEndInput, indexPipeInput, indexSpaceInput].forEach(el => {
        el.addEventListener('change', () => { filterPresetsSelect.value = ""; hideElement(deletePresetContainer); });
    });
}

// --- Collapsible Sections Setup ---
function setupCollapsibleSections() {
    togglePresetsBtn.addEventListener('click', () => toggleSection(presetsContent, togglePresetsBtn));
    toggleFilterPatternsBtn.addEventListener('click', () => toggleSection(filterPatternsContent, toggleFilterPatternsBtn));
    toggleCommonExclusionsBtn.addEventListener('click', () => toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn));
    toggleExtensionFiltersBtn.addEventListener('click', () => toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn));
    toggleOutputOptionsBtn.addEventListener('click', () => toggleSection(outputOptionsContent, toggleOutputOptionsBtn));
    // Initial states
    toggleSection(presetsContent, togglePresetsBtn, false);
    toggleSection(filterPatternsContent, toggleFilterPatternsBtn, false);
    toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, false);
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

// --- Loading State ---
function showLoading(initialMessage = "Processing...") { updateLoadingMessage(initialMessage); showElement(loadingIndicator, 'flex'); directoryPicker.disabled = true; zipPicker.disabled = true; }
function updateLoadingMessage(message) { if (loadingIndicator && loadingMessage) { loadingMessage.textContent = message; } }
function hideLoading() { hideElement(loadingIndicator); directoryPicker.disabled = false; zipPicker.disabled = false; }

// --- Input Handlers ---
function cleanupObjectUrls() { currentObjectUrls.forEach(URL.revokeObjectURL); currentObjectUrls.clear(); }
function cleanupDroppedFileObjects() { droppedFileObjects.clear(); }

async function handleDirectorySelection(event) {
    const files = event.target.files; if (files.length === 0) return;
    showLoading("Reading directory structure..."); inputMessageDiv.textContent = 'Reading directory structure...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (zipPicker.value) { zipPicker.value = ''; pathZipMap = {}; }
    currentRawTree = []; const fileMap = new Map();
    updateLoadingMessage("Scanning directory files...");
    for (let file of files) {
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/'); const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath; if (!cleanPath) continue;
        const objectUrl = URL.createObjectURL(file); currentObjectUrls.add(objectUrl); currentRawTree.push({ path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size }); fileMap.set(cleanPath, file);
    }
    try { updateLoadingMessage("Applying filters..."); filterAndDisplayTree(currentRawTree); inputMessageDiv.textContent = ''; }
    catch (error) { console.error("Failed to process directory:", error); displayError("Error processing directory.", error); filterAndDisplayTree(currentRawTree); inputMessageDiv.textContent = 'Error processing directory.'; }
    finally { hideLoading(); fileMap.clear(); }
}
async function handleZipSelection(file) {
    if (!file) return;
    showLoading("Processing zip file..."); inputMessageDiv.textContent = 'Processing zip file...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (directoryPicker.value) directoryPicker.value = ''; if (zipPicker.files.length > 0 && zipPicker.files[0] !== file) zipPicker.value = '';
    try { const { tree, pathZipMap: extractedPathZipMap } = await extractZipContents(file, updateLoadingMessage); pathZipMap = extractedPathZipMap; currentRawTree = tree; updateLoadingMessage("Applying filters..."); filterAndDisplayTree(currentRawTree); inputMessageDiv.textContent = ''; }
    catch (error) { console.error("Error processing zip file:", error); resetUI(); displayError(`Failed to process the zip file.`, error); inputMessageDiv.textContent = 'Error processing zip.'; }
    finally { hideLoading(); }
}

// --- Drag and Drop ---
function setupDragDropListeners() { dropZone.addEventListener('dragenter', handleDragEnter, false); dropZone.addEventListener('dragover', handleDragOver, false); dropZone.addEventListener('dragleave', handleDragLeave, false); dropZone.addEventListener('drop', handleDrop, false); }
function handleDragEnter(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragOver(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragLeave(e) { e.preventDefault(); e.stopPropagation(); if ((e.relatedTarget && !dropZone.contains(e.relatedTarget)) || !e.relatedTarget) dropZone.classList.remove('drag-over'); }
async function handleDrop(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('drag-over'); const items = e.dataTransfer.items; let droppedEntry = null; if (items?.length > 0 && items[0].webkitGetAsEntry) droppedEntry = items[0].webkitGetAsEntry(); if (!droppedEntry) { const files = e.dataTransfer.files; if (files?.length > 0 && files[0].name.toLowerCase().endsWith('.zip')) handleZipSelection(files[0]); else displayError('Invalid Drop: Please drop a single .zip file or a folder.'); return; } if (droppedEntry.isFile) droppedEntry.file(file => { if (file.name.toLowerCase().endsWith('.zip')) handleZipSelection(file); else displayError('Invalid Drop: Please drop a single .zip file or a folder.'); }, err => displayError("Error accessing dropped file.", err)); else if (droppedEntry.isDirectory) handleDroppedDirectory(droppedEntry); else inputMessageDiv.textContent = 'Dropped item is not a file or folder.'; }
async function handleDroppedDirectory(directoryEntry) {
    showLoading("Scanning dropped folder..."); inputMessageDiv.textContent = 'Scanning folder...';
    cleanupObjectUrls(); cleanupDroppedFileObjects();
    if (directoryPicker.value) directoryPicker.value = ''; if (zipPicker.value) zipPicker.value = ''; pathZipMap = {}; currentRawTree = [];
    try { await readDirectoryEntriesRecursive(directoryEntry, '', currentRawTree); updateLoadingMessage("Applying filters..."); filterAndDisplayTree(currentRawTree); inputMessageDiv.textContent = ''; }
    catch (error) { console.error("Error processing dropped directory:", error); displayError("Failed to read or process the dropped folder.", error); resetUI(); inputMessageDiv.textContent = 'Error processing folder.'; }
    finally { hideLoading(); }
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
        // console.log("Re-filtering tree based on patterns...");
        filterAndDisplayTree(currentRawTree);
    }
}

// --- Custom Patterns (Include/Exclude) ---
function handleAddCustomExclusion() {
    const pattern = customExclusionInput.value.trim();
    if (!pattern) return;
    addCustomPattern(pattern, 'exclude');
    customExclusionInput.value = '';
}
function handleAddCustomInclude() {
    const pattern = customIncludeInput.value.trim();
    if (!pattern) return;
    addCustomPattern(pattern, 'include');
    customIncludeInput.value = '';
}
function addCustomPattern(pattern, type) {
    const list = type === 'include' ? customIncludePatterns : customExclusionPatterns;
    if (!list.includes(pattern)) {
        list.push(pattern); list.sort(); renderCustomPatterns(); reFilterCurrentTree();
    }
}
function removeCustomPattern(patternToRemove, type) {
    if (type === 'include') { customIncludePatterns = customIncludePatterns.filter(p => p !== patternToRemove); }
    else { customExclusionPatterns = customExclusionPatterns.filter(p => p !== patternToRemove); }
    filterPresetsSelect.value = ""; // Removing a pattern invalidates preset selection
    hideElement(deletePresetContainer);
    renderCustomPatterns(); reFilterCurrentTree();
}
function renderCustomPatterns() {
    renderPatternList(customExclusionsListDiv, customExclusionPatterns, 'exclude');
    renderPatternList(customInclusionsListDiv, customIncludePatterns, 'include');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}
function renderPatternList(listDiv, patterns, type) {
    listDiv.innerHTML = '';
    patterns.forEach(pattern => {
        const itemDiv = document.createElement('div'); itemDiv.className = 'custom-pattern-item';
        const patternCode = document.createElement('code'); patternCode.textContent = pattern; itemDiv.appendChild(patternCode);
        const removeBtn = document.createElement('button'); removeBtn.type = 'button'; removeBtn.title = `Remove ${type}: ${pattern}`; removeBtn.className = `remove-pattern-btn ${type}`;
        removeBtn.innerHTML = '<i data-lucide="x-circle" class="w-4 h-4"></i>'; removeBtn.onclick = () => removeCustomPattern(pattern, type); itemDiv.appendChild(removeBtn);
        listDiv.appendChild(itemDiv);
    });
}
// --- End Custom Patterns ---

// --- Presets & Config ---

function populatePresetDropdown() {
    filterPresetsSelect.innerHTML = ''; // Clear existing options

    // Add default option
    const defaultOption = document.createElement('option');
    defaultOption.value = "";
    defaultOption.textContent = "-- Select Preset --";
    filterPresetsSelect.appendChild(defaultOption);

    // Add built-in presets
    const builtInGroup = document.createElement('optgroup');
    builtInGroup.label = "Built-in Presets";
    Object.entries(builtInPresets).forEach(([key, preset]) => {
        const option = document.createElement('option');
        option.value = key; // Use the key as value
        option.textContent = preset.name; // Use the display name
        option.dataset.type = 'builtin'; // Mark as built-in
        builtInGroup.appendChild(option);
    });
    filterPresetsSelect.appendChild(builtInGroup);

    // Add user-saved presets from localStorage
    const userPresets = getSavedPresets();
    if (Object.keys(userPresets).length > 0) {
        const userGroup = document.createElement('optgroup');
        userGroup.label = "My Presets";
        Object.entries(userPresets).sort((a, b) => a[0].localeCompare(b[0])).forEach(([name, config]) => {
            const option = document.createElement('option');
            option.value = name; // Use the saved name as value
            option.textContent = name;
            option.dataset.type = 'custom'; // Mark as custom
            userGroup.appendChild(option);
        });
        filterPresetsSelect.appendChild(userGroup);
    }
}

function getSavedPresets() {
    const presets = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith(USER_PRESET_PREFIX)) {
            try {
                const name = key.substring(USER_PRESET_PREFIX.length);
                const config = JSON.parse(localStorage.getItem(key));
                if (config && config.version === 1) {
                    presets[name] = config;
                } else {
                    console.warn(`Ignoring invalid preset format in localStorage: ${key}`);
                }
            } catch (e) {
                console.warn(`Error parsing preset from localStorage: ${key}`, e);
            }
        }
    }
    return presets;
}

function handlePresetChange(event) {
    const selectedValue = event.target.value;
    const selectedOption = event.target.selectedOptions[0];

    if (!selectedValue) {
        hideElement(deletePresetContainer);
        return; // "-- Select Preset --" chosen
    }

    let configToLoad = null;
    const presetType = selectedOption.dataset.type;

    if (presetType === 'builtin') {
        configToLoad = builtInPresets[selectedValue]?.config;
    } else if (presetType === 'custom') {
        const savedPresets = getSavedPresets();
        configToLoad = savedPresets[selectedValue];
        showElement(deletePresetContainer); // Show delete button only for custom presets
    }

    if (configToLoad) {
        applyLoadedConfig(configToLoad);
        console.log(`Applied ${presetType} preset: ${selectedValue}`);
    } else {
        console.error(`Could not find config for preset: ${selectedValue}`);
        displayError(`Could not load preset: ${selectedValue}`);
        hideElement(deletePresetContainer);
    }
}

function getCurrentConfig() {
    const config = {
        version: 1,
        commonExclusions: {},
        customExclusions: [...customExclusionPatterns],
        customInclusions: [...customIncludePatterns],
        outputOptions: {
            includeIndex: includeIndexCheckbox.checked, addLineNumbers: addLineNumbersCheckbox.checked,
            wrapCodeBlocks: wrapCodeBlocksCheckbox.checked, skipBinaryContent: skipBinaryContentCheckbox.checked,
            fileSeparator: fileSeparatorInput.value, indexBranch: indexBranchInput.value, indexEnd: indexEndInput.value, indexPipe: indexPipeInput.value, indexSpace: indexSpaceInput.value,
        }
    };
    commonExclusionCheckboxes.forEach(cb => { config.commonExclusions[cb.id] = cb.checked; });
    return config;
}

function handleSavePreset() {
    const presetName = prompt("Enter a name for this preset configuration:", filterPresetsSelect.selectedOptions[0]?.dataset.type === 'custom' ? filterPresetsSelect.value : "");
    if (!presetName || presetName.trim().length === 0) {
        alert("Preset name cannot be empty.");
        return; // User cancelled or entered empty name
    }

    const trimmedName = presetName.trim();
    const storageKey = USER_PRESET_PREFIX + trimmedName;
    const currentConfig = getCurrentConfig();

    // Check if overwriting existing preset
    if (localStorage.getItem(storageKey)) {
        if (!confirm(`A preset named "${trimmedName}" already exists. Overwrite it?`)) {
            return; // User chose not to overwrite
        }
    }

    try {
        localStorage.setItem(storageKey, JSON.stringify(currentConfig));
        populatePresetDropdown(); // Update dropdown with the new/updated preset
        filterPresetsSelect.value = trimmedName; // Select the newly saved preset
        showElement(deletePresetContainer); // Ensure delete button is visible for the new/updated custom preset
        showTemporaryFeedback(savePresetBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Saved!', 1500);
    } catch (error) {
        console.error("Error saving preset to localStorage:", error);
        displayError("Could not save preset. Storage might be full.", error);
    } finally {
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
}

function handleDeletePreset() {
    const selectedValue = filterPresetsSelect.value;
    const selectedOption = filterPresetsSelect.selectedOptions[0];

    if (!selectedValue || selectedOption?.dataset.type !== 'custom') {
        alert("Please select a custom preset to delete.");
        return;
    }

    if (confirm(`Are you sure you want to delete the preset "${selectedValue}"?`)) {
        const storageKey = USER_PRESET_PREFIX + selectedValue;
        try {
            localStorage.removeItem(storageKey);
            populatePresetDropdown(); // Refresh the dropdown
            filterPresetsSelect.value = ""; // Reset selection
            hideElement(deletePresetContainer); // Hide delete button
            console.log(`Deleted preset: ${selectedValue}`);
            // Optional: Show feedback
        } catch (error) {
            console.error("Error deleting preset:", error);
            displayError("Could not delete preset.", error);
        }
    }
}

function handleLoadConfigClick() { loadConfigFileInput.click(); } // Trigger hidden file input

function handleLoadConfigFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const config = JSON.parse(e.target.result);
            if (config && typeof config === 'object' && config.version === 1) {
                applyLoadedConfig(config);
                filterPresetsSelect.value = ""; // Loading from file invalidates preset selection
                hideElement(deletePresetContainer);
                showTemporaryFeedback(loadConfigBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Loaded!', 1500);
            } else { throw new Error("Invalid or unsupported configuration file format."); }
        } catch (error) { console.error("Error loading config:", error); displayError(`Failed to load configuration: ${error.message}`, error); }
        finally { if (typeof lucide !== 'undefined') lucide.createIcons(); loadConfigFileInput.value = ''; }
    };
    reader.onerror = (e) => { displayError("Error reading configuration file.", e.target.error); loadConfigFileInput.value = ''; };
    reader.readAsText(file);
}

function applyLoadedConfig(config) {
    // Apply common exclusions
    commonExclusionCheckboxes.forEach(cb => { cb.checked = config.commonExclusions?.[cb.id] ?? false; });
    // Apply custom patterns
    customExclusionPatterns = Array.isArray(config.customExclusions) ? [...config.customExclusions] : [];
    customIncludePatterns = Array.isArray(config.customInclusions) ? [...config.customInclusions] : [];
    customExclusionPatterns.sort(); customIncludePatterns.sort(); renderCustomPatterns();
    // Apply output options
    if (config.outputOptions) {
        includeIndexCheckbox.checked = config.outputOptions.includeIndex ?? true;
        addLineNumbersCheckbox.checked = config.outputOptions.addLineNumbers ?? false;
        wrapCodeBlocksCheckbox.checked = config.outputOptions.wrapCodeBlocks ?? true;
        skipBinaryContentCheckbox.checked = config.outputOptions.skipBinaryContent ?? false;
        fileSeparatorInput.value = config.outputOptions.fileSeparator ?? "//--- File: {path} ---//";
        indexBranchInput.value = config.outputOptions.indexBranch ?? "├── ";
        indexEndInput.value = config.outputOptions.indexEnd ?? "└── ";
        indexPipeInput.value = config.outputOptions.indexPipe ?? "│   ";
        indexSpaceInput.value = config.outputOptions.indexSpace ?? "    ";
    }
    // Re-filter the tree with new settings
    reFilterCurrentTree();
}
// --- End Presets & Config ---


// --- Filtering Logic ---
function matchesPattern(path, pattern) {
    const cleanPattern = pattern.replace(/^\/+|\/+$/g, ''); if (!cleanPattern) return false;
    if (cleanPattern.includes('*')) {
        const regexPattern = cleanPattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
        try { const regex = new RegExp(`^${regexPattern}`); return regex.test(path); } // Match from start
        catch (e) { console.warn(`Invalid regex from glob: ${pattern}`, e); return false; }
    }
    if (path === cleanPattern) return true; if (path.startsWith(`${cleanPattern}/`)) return true; if (path.includes(`/${cleanPattern}/`)) return true; if (path.endsWith(`/${cleanPattern}`)) return true; return false;
}
function getExclusionRules() {
    const rules = [];
    commonExclusionCheckboxes.forEach(checkbox => { if (checkbox.checked && checkbox.dataset.pattern) { const pattern = checkbox.dataset.pattern; rules.push(path => matchesPattern(path, pattern)); } });
    customExclusionPatterns.forEach(pattern => { rules.push(path => matchesPattern(path, pattern)); });
    rules.push(path => matchesPattern(path, '.git/')); return rules;
}
function getInclusionRules() {
    const rules = []; customIncludePatterns.forEach(pattern => { rules.push(path => matchesPattern(path, pattern)); }); return rules;
}
function filterAndDisplayTree(rawTree) {
    resetOutputArea(); directoryStructureDiv.innerHTML = ''; let finalFilteredTree = [];
    const exclusionTests = getExclusionRules(); const inclusionTests = getInclusionRules();
    try {
        let afterExclusions = rawTree.filter(file => { const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path; if (file.type !== 'blob') return false; for (const test of exclusionTests) { if (test(normalizedPath)) return false; } return true; });
        if (inclusionTests.length > 0) { finalFilteredTree = afterExclusions.filter(file => { const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path; for (const test of inclusionTests) { if (test(normalizedPath)) return true; } return false; }); }
        else { finalFilteredTree = afterExclusions; }
    } catch (filterError) { console.error("Error applying filters:", filterError); displayError("Error applying filters.", filterError); finalFilteredTree = rawTree.filter(f => f.type === 'blob'); }
    if (finalFilteredTree.length === 0) {
        directoryStructureDiv.innerHTML = '<p class="text-gray-500 p-4">No files remaining after filtering.</p>'; extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        hideElement(generateTextButton); hideElement(treeControlsDiv); hideElement(directoryStructureDiv); hideElement(presetsSection); hideElement(filterPatternsSection); hideElement(commonExclusionsSection); hideElement(extensionFiltersSection); hideElement(outputOptionsSection); return;
    }
    showElement(presetsSection); showElement(filterPatternsSection); showElement(commonExclusionsSection); showElement(extensionFiltersSection); showElement(outputOptionsSection);
    finalFilteredTree.sort(sortContents); displayDirectoryStructure(finalFilteredTree, directoryStructureDiv, extensionFiltersContent);
    showElement(generateTextButton, 'flex'); showElement(treeControlsDiv, 'flex'); showElement(directoryStructureDiv);
    // Restore section visibility based on current state
    toggleSection(presetsContent, togglePresetsBtn, presetsContent.classList.contains('hidden')); toggleSection(filterPatternsContent, toggleFilterPatternsBtn, filterPatternsContent.classList.contains('hidden')); toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, commonExclusionsContent.classList.contains('hidden')); toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, extensionFiltersContent.classList.contains('hidden')); toggleSection(outputOptionsContent, toggleOutputOptionsBtn, outputOptionsContent.classList.contains('hidden'));
    if (typeof lucide !== 'undefined') lucide.createIcons();
}
// --- End Filtering Logic ---

// --- Text Generation ---
async function handleGenerateText() {
    outputText.value = 'Generating output...'; tokenCountDiv.innerHTML = '';
    setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true); setGenerateButtonState(true); showLoading("Starting generation...");
    try {
        const selectedFiles = getSelectedFiles(); if (selectedFiles.length === 0) { displayError('No files selected.'); setGenerateButtonState(false); hideLoading(); return; }
        const options = { includeIndex: includeIndexCheckbox.checked, addLineNumbers: addLineNumbersCheckbox.checked, wrapCodeBlocks: wrapCodeBlocksCheckbox.checked, skipBinaryContent: skipBinaryContentCheckbox.checked, fileSeparator: fileSeparatorInput.value || '//--- File: {path} ---//', indexBranch: indexBranchInput.value, indexEnd: indexEndInput.value, indexPipe: indexPipeInput.value, indexSpace: indexSpaceInput.value, };
        await new Promise(resolve => setTimeout(resolve, 50));
        updateLoadingMessage(`Fetching content for ${selectedFiles.length} file(s)...`); await new Promise(resolve => setTimeout(resolve, 50));
        const fileContents = await fetchFileContents(selectedFiles);
        updateLoadingMessage("Formatting output..."); await new Promise(resolve => setTimeout(resolve, 50));
        const formattedText = formatRepoContents(fileContents, options, updateLoadingMessage); outputText.value = formattedText;
        if (formattedText && !outputText.value.startsWith("Error:")) { setButtonDisabledState(copyButton, false); setButtonDisabledState(downloadButton, false); }
        else { setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true); }
    } catch (error) { console.error("Error generating text file:", error); displayError("Error during generation.", error); }
    finally { setGenerateButtonState(false); hideLoading(); }
}
async function fetchFileContents(files) {
    const contents = await Promise.all(files.map(async file => { try { let text = ''; let path = file.path; if (file.urlType === 'zip') { const zipEntry = pathZipMap[path]; if (!zipEntry) throw new Error(`Zip entry not found: ${path}`); text = await zipEntry.async('text'); } else if (file.urlType === 'directory' && file.url) { const response = await fetch(file.url); if (!response.ok) throw new Error(`HTTP ${response.status} fetching: ${path}`); text = await response.text(); } else if (file.urlType === 'dropped') { const fileObject = droppedFileObjects.get(path); if (!fileObject) throw new Error(`Dropped file object not found: ${path}`); text = await readFileAsText(fileObject); } else { throw new Error(`Invalid file data: ${path}`); } if (/[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text) || text.includes('\uFFFD')) { console.warn(`Potential binary/unreadable file: ${path}`); return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###` }; } return { path: path, text: text }; } catch (err) { console.error(`Error fetching ${file.path}:`, err); return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###` }; } })); return contents.filter(Boolean);
}
function readFileAsText(fileObject) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = (e) => resolve(e.target.result); reader.onerror = (e) => reject(new Error(`Error reading file ${fileObject.name}: ${e.target.error}`)); reader.readAsText(fileObject); }); }
// --- End Text Generation ---

// --- UI Helpers ---
function setButtonDisabledState(button, isDisabled) { if (button) button.disabled = isDisabled; }
function setGenerateButtonState(isLoading) { generateTextButton.disabled = isLoading; if (isLoading) { showElement(generateBtnSpinner); hideElement(generateBtnIcon); generateBtnText.textContent = "Processing..."; } else { hideElement(generateBtnSpinner); showElement(generateBtnIcon); generateBtnText.textContent = "Generate Text File"; } }
function displayError(userMessage, error = null) { let fullMessage = `Error:\n------\n${userMessage}`; if (error) { fullMessage += `\n\nDetails: ${error.message || error}`; console.error("Error:", error); } outputText.value = fullMessage; tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred.</span>'; showElement(copyButton, 'flex'); showElement(downloadButton, 'flex'); setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true); }
function resetUI() {
    directoryPicker.value = ''; zipPicker.value = ''; inputMessageDiv.textContent = ''; directoryStructureDiv.innerHTML = ''; extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No files loaded yet.</p>'; resetOutputArea();
    hideElement(generateTextButton); hideElement(treeControlsDiv); hideElement(directoryStructureDiv); hideElement(presetsSection); hideElement(filterPatternsSection); hideElement(commonExclusionsSection); hideElement(extensionFiltersSection); hideElement(outputOptionsSection); hideElement(loadingIndicator);
    cleanupObjectUrls(); cleanupDroppedFileObjects(); pathZipMap = {}; currentRawTree = []; setGenerateButtonState(false);
    handleResetSettings(); // Reset all settings to default
    // Ensure sections are reset to their default visibility states AFTER reset
    toggleSection(presetsContent, togglePresetsBtn, false); toggleSection(filterPatternsContent, toggleFilterPatternsBtn, false); toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, false); toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true); toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false);
    showElement(copyButton, 'flex'); showElement(downloadButton, 'flex'); setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
}
function resetOutputArea() { outputText.value = ''; tokenCountDiv.innerHTML = ''; setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true); }
function handleResetSettings() {
    console.log('Resetting settings to default...');
    commonExclusionCheckboxes.forEach(cb => { cb.checked = true; }); // Reset common to checked
    customExclusionPatterns = []; customIncludePatterns = []; renderCustomPatterns(); // Clear custom patterns
    filterPresetsSelect.value = ""; hideElement(deletePresetContainer); // Reset preset dropdown
    // Reset Output Options
    includeIndexCheckbox.checked = true; addLineNumbersCheckbox.checked = false; wrapCodeBlocksCheckbox.checked = true; skipBinaryContentCheckbox.checked = false; fileSeparatorInput.value = "//--- File: {path} ---//";
    indexBranchInput.value = "├── "; indexEndInput.value = "└── "; indexPipeInput.value = "│   "; indexSpaceInput.value = "    ";
    reFilterCurrentTree(); // Re-filter if a tree is displayed
    showTemporaryFeedback(resetSettingsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Reset!', 1500);
    if (typeof lucide !== 'undefined') lucide.createIcons();
}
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
    if (!buttonElement) return; // Safety check
    if (buttonElement.tagName.toLowerCase() === 'select') { buttonElement.disabled = true; setTimeout(() => { if (document.body.contains(buttonElement)) { buttonElement.disabled = false; } }, duration); return; }
    const originalHtml = buttonElement.innerHTML; const originalDisabled = buttonElement.disabled; buttonElement.innerHTML = messageHtml; if (typeof lucide !== 'undefined') lucide.createIcons(); buttonElement.disabled = true;
    setTimeout(() => { if (document.body.contains(buttonElement)) { buttonElement.innerHTML = originalHtml; if (typeof lucide !== 'undefined') lucide.createIcons(); buttonElement.disabled = originalDisabled; } }, duration);
}