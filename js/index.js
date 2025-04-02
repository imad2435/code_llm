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
const USER_PRESET_PREFIX = 'repo2txt_preset_';

// --- UI Elements Cache ---
const directoryPicker = document.getElementById('directoryPicker');
const zipPicker = document.getElementById('zipPicker');
const directoryStructureDiv = document.getElementById('directoryStructure');
const generateTextButton = document.getElementById('generateTextButton');
const outputText = document.getElementById('outputText');
const tokenCountDiv = document.getElementById('tokenCount');
const lineCountDiv = document.getElementById('lineCount');
const charCountDiv = document.getElementById('charCount');
const tokenLimitWarningDiv = document.getElementById('tokenLimitWarning');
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
const filterPresetsSelect = document.getElementById('filterPresetsSelect');
const savePresetBtn = document.getElementById('savePresetBtn');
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

// --- ADDED: Size Filter Elements ---
const sizeFiltersSection = document.getElementById('sizeFiltersSection');
const sizeFiltersContent = document.getElementById('sizeFiltersContent');
const toggleSizeFiltersBtn = document.getElementById('toggleSizeFilters');
const minSizeInput = document.getElementById('minSizeInput');
const maxSizeInput = document.getElementById('maxSizeInput');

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
const includeSizeMetadataCheckbox = document.getElementById('includeSizeMetadata');
const indexBranchInput = document.getElementById('indexBranch');
const indexEndInput = document.getElementById('indexEnd');
const indexPipeInput = document.getElementById('indexPipe');
const indexSpaceInput = document.getElementById('indexSpace');
const tokenLimitInput = document.getElementById('tokenLimitInput');

// --- Built-in Filter Presets Definition ---
// ADDED filterOptions to preset config
const builtInPresets = {
    python_backend: {
        name: "Python Backend",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: false, commonExcludeVendor: false, commonExcludePycache: true, commonExcludeTarget: false, commonExcludeBuild: false, commonExcludeDist: false },
            customExclusions: [".venv/", "*.pyc", ".pytest_cache/", "instance/", ".git/"], customInclusions: ["*.py", "*.json", "*.yaml", "*.yml", "*.toml", "requirements*.txt", "Dockerfile", ".dockerignore", "README*"],
            filterOptions: { minSizeKB: null, maxSizeKB: null }, // Added
            outputOptions: { includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ", includeSizeMetadata: false, tokenLimit: null }
        }
    },
    react_frontend: {
        name: "React Frontend",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: false, commonExcludePycache: false, commonExcludeTarget: false, commonExcludeBuild: true, commonExcludeDist: true },
            customExclusions: ["coverage/", "*.log", ".git/"], customInclusions: ["src/", "*.json", "*.html", "public/", "README*"],
            filterOptions: { minSizeKB: null, maxSizeKB: 1024 }, // Added (example: exclude > 1MB)
            outputOptions: { includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ", includeSizeMetadata: false, tokenLimit: null }
        }
    },
    node_api: {
        name: "Node.js API",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: false, commonExcludePycache: false, commonExcludeTarget: false, commonExcludeBuild: false, commonExcludeDist: true },
            customExclusions: ["coverage/", "*.log", ".git/"], customInclusions: ["src/", "*.json", "*.yaml", "*.yml", "Dockerfile", ".dockerignore", "README*"],
            filterOptions: { minSizeKB: null, maxSizeKB: null }, // Added
            outputOptions: { includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ", includeSizeMetadata: false, tokenLimit: null }
        }
    },
    docs_only: {
        name: "Documentation Only",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: true, commonExcludePycache: true, commonExcludeTarget: true, commonExcludeBuild: true, commonExcludeDist: true },
            customExclusions: [".*"], customInclusions: ["*.md", "*.rst", "*.txt", "docs/", "README*"],
            filterOptions: { minSizeKB: null, maxSizeKB: null }, // Added
            outputOptions: { includeIndex: true, addLineNumbers: false, wrapCodeBlocks: false, skipBinaryContent: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ", includeSizeMetadata: false, tokenLimit: null }
        }
    }
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', function () {
    if (typeof lucide !== 'undefined') { lucide.createIcons(); } else { console.warn("'lucide' library not found."); }
    setupEventListeners();
    setupDragDropListeners();
    setupCollapsibleSections();
    populatePresetDropdown();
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
    savePresetBtn.addEventListener('click', handleSavePreset);
    loadConfigBtn.addEventListener('click', handleLoadConfigClick);
    loadConfigFileInput.addEventListener('change', handleLoadConfigFile);
    deletePresetBtn.addEventListener('click', handleDeletePreset);

    // Filters & Options (invalidate preset choice on change)
    commonExclusionCheckboxes.forEach(checkbox => { checkbox.addEventListener('change', () => { invalidatePresetSelection(); reFilterCurrentTree(); }); });
    addCustomExclusionBtn.addEventListener('click', () => { invalidatePresetSelection(); handleAddCustomExclusion(); });
    customExclusionInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); invalidatePresetSelection(); handleAddCustomExclusion(); } });
    addCustomIncludeBtn.addEventListener('click', () => { invalidatePresetSelection(); handleAddCustomInclude(); });
    customIncludeInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); invalidatePresetSelection(); handleAddCustomInclude(); } });
    // ADDED: Size filter inputs
    minSizeInput.addEventListener('change', () => { invalidatePresetSelection(); reFilterCurrentTree(); });
    maxSizeInput.addEventListener('change', () => { invalidatePresetSelection(); reFilterCurrentTree(); });

    [includeIndexCheckbox, addLineNumbersCheckbox, wrapCodeBlocksCheckbox, skipBinaryContentCheckbox, fileSeparatorInput, includeSizeMetadataCheckbox, indexBranchInput, indexEndInput, indexPipeInput, indexSpaceInput, tokenLimitInput].forEach(el => { el.addEventListener('change', invalidatePresetSelection); });
    tokenLimitInput.addEventListener('input', checkTokenLimit);
}

function invalidatePresetSelection() {
    if (filterPresetsSelect.value !== "") {
        filterPresetsSelect.value = "";
        hideElement(deletePresetContainer);
    }
}

// --- Collapsible Sections Setup ---
function setupCollapsibleSections() {
    togglePresetsBtn.addEventListener('click', () => toggleSection(presetsContent, togglePresetsBtn));
    toggleCommonExclusionsBtn.addEventListener('click', () => toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn));
    toggleFilterPatternsBtn.addEventListener('click', () => toggleSection(filterPatternsContent, toggleFilterPatternsBtn));
    toggleSizeFiltersBtn.addEventListener('click', () => toggleSection(sizeFiltersContent, toggleSizeFiltersBtn)); // Added
    toggleExtensionFiltersBtn.addEventListener('click', () => toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn));
    toggleOutputOptionsBtn.addEventListener('click', () => toggleSection(outputOptionsContent, toggleOutputOptionsBtn));
    // Initial states
    toggleSection(presetsContent, togglePresetsBtn, false);
    toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, false);
    toggleSection(filterPatternsContent, toggleFilterPatternsBtn, false);
    toggleSection(sizeFiltersContent, toggleSizeFiltersBtn, false); // Added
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

// --- Loading State --- (No changes needed)
function showLoading(initialMessage = "Processing...") { updateLoadingMessage(initialMessage); showElement(loadingIndicator, 'flex'); directoryPicker.disabled = true; zipPicker.disabled = true; }
function updateLoadingMessage(message) { if (loadingIndicator && loadingMessage) { loadingMessage.textContent = message; } }
function hideLoading() { hideElement(loadingIndicator); directoryPicker.disabled = false; zipPicker.disabled = false; }

// --- Input Handlers (Directory/Zip/Drop) --- (No changes needed)
function cleanupObjectUrls() { currentObjectUrls.forEach(URL.revokeObjectURL); currentObjectUrls.clear(); }
function cleanupDroppedFileObjects() { droppedFileObjects.clear(); }
async function handleDirectorySelection(event) {
    const files = event.target.files; if (files.length === 0) return;
    showLoading("Reading directory structure..."); inputMessageDiv.textContent = 'Reading directory structure...';
    cleanupObjectUrls(); cleanupDroppedFileObjects(); if (zipPicker.value) { zipPicker.value = ''; pathZipMap = {}; }
    currentRawTree = []; const fileMap = new Map(); updateLoadingMessage("Scanning directory files...");
    for (let file of files) { const relativePath = file.webkitRelativePath.replace(/\\/g, '/'); const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath; if (!cleanPath) continue; const objectUrl = URL.createObjectURL(file); currentObjectUrls.add(objectUrl); currentRawTree.push({ path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size }); fileMap.set(cleanPath, file); }
    try { updateLoadingMessage("Applying filters..."); filterAndDisplayTree(currentRawTree); inputMessageDiv.textContent = ''; } catch (error) { console.error("Failed to process directory:", error); displayError("Error processing directory.", error); filterAndDisplayTree(currentRawTree); inputMessageDiv.textContent = 'Error processing directory.'; } finally { hideLoading(); fileMap.clear(); }
}
async function handleZipSelection(file) {
    if (!file) return;
    showLoading("Processing zip file..."); inputMessageDiv.textContent = 'Processing zip file...';
    cleanupObjectUrls(); cleanupDroppedFileObjects(); if (directoryPicker.value) directoryPicker.value = ''; if (zipPicker.files.length > 0 && zipPicker.files[0] !== file) zipPicker.value = '';
    try { const { tree, pathZipMap: extractedPathZipMap } = await extractZipContents(file, updateLoadingMessage); pathZipMap = extractedPathZipMap; currentRawTree = tree; updateLoadingMessage("Applying filters..."); filterAndDisplayTree(currentRawTree); inputMessageDiv.textContent = ''; } catch (error) { console.error("Error processing zip file:", error); resetUI(); displayError(`Failed to process the zip file.`, error); inputMessageDiv.textContent = 'Error processing zip.'; } finally { hideLoading(); }
}
function setupDragDropListeners() { dropZone.addEventListener('dragenter', handleDragEnter, false); dropZone.addEventListener('dragover', handleDragOver, false); dropZone.addEventListener('dragleave', handleDragLeave, false); dropZone.addEventListener('drop', handleDrop, false); }
function handleDragEnter(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragOver(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); }
function handleDragLeave(e) { e.preventDefault(); e.stopPropagation(); if ((e.relatedTarget && !dropZone.contains(e.relatedTarget)) || !e.relatedTarget) dropZone.classList.remove('drag-over'); }
async function handleDrop(e) { e.preventDefault(); e.stopPropagation(); dropZone.classList.remove('drag-over'); const items = e.dataTransfer.items; let droppedEntry = null; if (items?.length > 0 && items[0].webkitGetAsEntry) droppedEntry = items[0].webkitGetAsEntry(); if (!droppedEntry) { const files = e.dataTransfer.files; if (files?.length > 0 && files[0].name.toLowerCase().endsWith('.zip')) handleZipSelection(files[0]); else displayError('Invalid Drop: Please drop a single .zip file or a folder.'); return; } if (droppedEntry.isFile) droppedEntry.file(file => { if (file.name.toLowerCase().endsWith('.zip')) handleZipSelection(file); else displayError('Invalid Drop: Please drop a single .zip file or a folder.'); }, err => displayError("Error accessing dropped file.", err)); else if (droppedEntry.isDirectory) handleDroppedDirectory(droppedEntry); else inputMessageDiv.textContent = 'Dropped item is not a file or folder.'; }
async function handleDroppedDirectory(directoryEntry) {
    showLoading("Scanning dropped folder..."); inputMessageDiv.textContent = 'Scanning folder...';
    cleanupObjectUrls(); cleanupDroppedFileObjects(); if (directoryPicker.value) directoryPicker.value = ''; if (zipPicker.value) zipPicker.value = ''; pathZipMap = {}; currentRawTree = [];
    try { await readDirectoryEntriesRecursive(directoryEntry, '', currentRawTree); updateLoadingMessage("Applying filters..."); filterAndDisplayTree(currentRawTree); inputMessageDiv.textContent = ''; } catch (error) { console.error("Error processing dropped directory:", error); displayError("Failed to read or process the dropped folder.", error); resetUI(); inputMessageDiv.textContent = 'Error processing folder.'; } finally { hideLoading(); }
}
async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree) { return new Promise(async (resolve, reject) => { const directoryReader = directoryEntry.createReader(); let allEntries = []; const readBatch = () => { directoryReader.readEntries(async (entries) => { if (!entries.length) { try { for (const entry of allEntries) { updateLoadingMessage(`Scanning: ${entry.fullPath}`); if (entry.isFile) await processDroppedFileEntry(entry, currentPath, tree); else if (entry.isDirectory) await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree); } resolve(); } catch (error) { reject(error); } } else { allEntries = allEntries.concat(entries); readBatch(); } }, reject); }; readBatch(); }); }
async function processDroppedFileEntry(fileEntry, currentPath, tree) { return new Promise((resolve, reject) => { fileEntry.file(file => { const cleanPath = `${currentPath}${file.name}`; droppedFileObjects.set(cleanPath, file); tree.push({ path: cleanPath, type: 'blob', urlType: 'dropped', url: null, size: file.size }); resolve(); }, reject); }); }

// --- Core Logic & Filtering ---

function reFilterCurrentTree() { if (currentRawTree.length > 0) { filterAndDisplayTree(currentRawTree); } }

// --- Custom Patterns (Include/Exclude) --- (No changes needed)
function handleAddCustomExclusion() { const pattern = customExclusionInput.value.trim(); if (!pattern) return; addCustomPattern(pattern, 'exclude'); customExclusionInput.value = ''; }
function handleAddCustomInclude() { const pattern = customIncludeInput.value.trim(); if (!pattern) return; addCustomPattern(pattern, 'include'); customIncludeInput.value = ''; }
function addCustomPattern(pattern, type) { const list = type === 'include' ? customIncludePatterns : customExclusionPatterns; if (!list.includes(pattern)) { list.push(pattern); list.sort(); renderCustomPatterns(); reFilterCurrentTree(); } }
function removeCustomPattern(patternToRemove, type) { if (type === 'include') { customIncludePatterns = customIncludePatterns.filter(p => p !== patternToRemove); } else { customExclusionPatterns = customExclusionPatterns.filter(p => p !== patternToRemove); } invalidatePresetSelection(); renderCustomPatterns(); reFilterCurrentTree(); }
function renderCustomPatterns() { renderPatternList(customExclusionsListDiv, customExclusionPatterns, 'exclude'); renderPatternList(customInclusionsListDiv, customIncludePatterns, 'include'); if (typeof lucide !== 'undefined') lucide.createIcons(); }
function renderPatternList(listDiv, patterns, type) {
    listDiv.innerHTML = '';
    patterns.forEach(pattern => {
        const itemDiv = document.createElement('div'); itemDiv.className = 'custom-pattern-item';
        const patternCode = document.createElement('code'); patternCode.textContent = pattern; itemDiv.appendChild(patternCode);
        const removeBtn = document.createElement('button'); removeBtn.type = 'button'; removeBtn.title = `Remove ${type}: ${pattern}`; removeBtn.className = `remove-pattern-btn ${type}`; removeBtn.innerHTML = '<i data-lucide="x-circle" class="w-4 h-4"></i>'; removeBtn.onclick = () => removeCustomPattern(pattern, type); itemDiv.appendChild(removeBtn);
        listDiv.appendChild(itemDiv);
    });
}
// --- End Custom Patterns ---

// --- Presets & Config ---
function populatePresetDropdown() {
    filterPresetsSelect.innerHTML = ''; // Clear existing options
    const defaultOption = document.createElement('option'); defaultOption.value = ""; defaultOption.textContent = "-- Select Preset --"; filterPresetsSelect.appendChild(defaultOption);
    const builtInGroup = document.createElement('optgroup'); builtInGroup.label = "Built-in Presets"; Object.entries(builtInPresets).forEach(([key, preset]) => { const option = document.createElement('option'); option.value = key; option.textContent = preset.name; option.dataset.type = 'builtin'; builtInGroup.appendChild(option); }); filterPresetsSelect.appendChild(builtInGroup);
    const userPresets = getSavedPresets();
    if (Object.keys(userPresets).length > 0) {
        const userGroup = document.createElement('optgroup'); userGroup.label = "My Presets"; Object.entries(userPresets).sort((a, b) => a[0].localeCompare(b[0])).forEach(([name, config]) => { const option = document.createElement('option'); option.value = name; option.textContent = name; option.dataset.type = 'custom'; userGroup.appendChild(option); }); filterPresetsSelect.appendChild(userGroup);
    }
}
function getSavedPresets() {
    const presets = {};
    for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key.startsWith(USER_PRESET_PREFIX)) { try { const name = key.substring(USER_PRESET_PREFIX.length); const config = JSON.parse(localStorage.getItem(key)); if (config && config.version === 1) { presets[name] = config; } else { console.warn(`Ignoring invalid preset: ${key}`); } } catch (e) { console.warn(`Error parsing preset: ${key}`, e); } } } return presets;
}
function handlePresetChange(event) {
    const selectedValue = event.target.value; const selectedOption = event.target.selectedOptions[0]; hideElement(deletePresetContainer); // Hide delete by default
    if (!selectedValue) return; let configToLoad = null; const presetType = selectedOption.dataset.type;
    if (presetType === 'builtin') { configToLoad = builtInPresets[selectedValue]?.config; } else if (presetType === 'custom') { const savedPresets = getSavedPresets(); configToLoad = savedPresets[selectedValue]; showElement(deletePresetContainer); } // Show delete only for custom
    if (configToLoad) { applyLoadedConfig(configToLoad); console.log(`Applied ${presetType} preset: ${selectedValue}`); } else { console.error(`Could not find config for preset: ${selectedValue}`); displayError(`Could not load preset: ${selectedValue}`); }
}
// MODIFIED: Added filterOptions to getCurrentConfig
function getCurrentConfig() {
    const config = {
        version: 1,
        commonExclusions: {},
        customExclusions: [...customExclusionPatterns],
        customInclusions: [...customIncludePatterns],
        filterOptions: { // Added section for non-output filters
            minSizeKB: minSizeInput.value ? parseInt(minSizeInput.value, 10) : null,
            maxSizeKB: maxSizeInput.value ? parseInt(maxSizeInput.value, 10) : null,
        },
        outputOptions: {
            includeIndex: includeIndexCheckbox.checked,
            addLineNumbers: addLineNumbersCheckbox.checked,
            wrapCodeBlocks: wrapCodeBlocksCheckbox.checked,
            skipBinaryContent: skipBinaryContentCheckbox.checked,
            fileSeparator: fileSeparatorInput.value,
            includeSizeMetadata: includeSizeMetadataCheckbox.checked,
            indexBranch: indexBranchInput.value,
            indexEnd: indexEndInput.value,
            indexPipe: indexPipeInput.value,
            indexSpace: indexSpaceInput.value,
            tokenLimit: tokenLimitInput.value ? parseInt(tokenLimitInput.value, 10) : null
        }
    };
    commonExclusionCheckboxes.forEach(cb => { config.commonExclusions[cb.id] = cb.checked; });
    return config;
}
function handleSavePreset() {
    const presetName = prompt("Enter a name for this preset configuration:", filterPresetsSelect.selectedOptions[0]?.dataset.type === 'custom' ? filterPresetsSelect.value : "");
    if (!presetName || presetName.trim().length === 0) { alert("Preset name cannot be empty."); return; }
    const trimmedName = presetName.trim(); const storageKey = USER_PRESET_PREFIX + trimmedName; const currentConfig = getCurrentConfig();
    if (localStorage.getItem(storageKey)) { if (!confirm(`A preset named "${trimmedName}" already exists. Overwrite it?`)) { return; } }
    try { localStorage.setItem(storageKey, JSON.stringify(currentConfig)); populatePresetDropdown(); filterPresetsSelect.value = trimmedName; showElement(deletePresetContainer); showTemporaryFeedback(savePresetBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Saved!', 1500); }
    catch (error) { console.error("Error saving preset:", error); displayError("Could not save preset. Storage might be full.", error); }
    finally { if (typeof lucide !== 'undefined') lucide.createIcons(); }
}
function handleDeletePreset() {
    const selectedValue = filterPresetsSelect.value; const selectedOption = filterPresetsSelect.selectedOptions[0];
    if (!selectedValue || selectedOption?.dataset.type !== 'custom') { alert("Please select a custom preset to delete."); return; }
    if (confirm(`Are you sure you want to delete the preset "${selectedValue}"?`)) { const storageKey = USER_PRESET_PREFIX + selectedValue; try { localStorage.removeItem(storageKey); populatePresetDropdown(); filterPresetsSelect.value = ""; hideElement(deletePresetContainer); console.log(`Deleted preset: ${selectedValue}`); } catch (error) { console.error("Error deleting preset:", error); displayError("Could not delete preset.", error); } }
}
function handleLoadConfigClick() { loadConfigFileInput.click(); }
function handleLoadConfigFile(event) {
    const file = event.target.files[0]; if (!file) return; const reader = new FileReader();
    reader.onload = (e) => { try { const config = JSON.parse(e.target.result); if (config?.version === 1) { applyLoadedConfig(config); invalidatePresetSelection(); showTemporaryFeedback(loadConfigBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Loaded!', 1500); } else { throw new Error("Invalid format."); } } catch (error) { console.error("Error loading config:", error); displayError(`Failed to load: ${error.message}`, error); } finally { if (typeof lucide !== 'undefined') lucide.createIcons(); loadConfigFileInput.value = ''; } };
    reader.onerror = (e) => { displayError("Error reading file.", e.target.error); loadConfigFileInput.value = ''; }; reader.readAsText(file);
}
// MODIFIED: Apply filterOptions from loaded config
function applyLoadedConfig(config) {
    // Apply existing common/custom exclusions
    commonExclusionCheckboxes.forEach(cb => { cb.checked = config.commonExclusions?.[cb.id] ?? false; });
    customExclusionPatterns = Array.isArray(config.customExclusions) ? [...config.customExclusions] : []; customIncludePatterns = Array.isArray(config.customInclusions) ? [...config.customInclusions] : []; customExclusionPatterns.sort(); customIncludePatterns.sort(); renderCustomPatterns();

    // Apply filter options (including new size filters)
    if (config.filterOptions) {
        minSizeInput.value = config.filterOptions.minSizeKB ?? "";
        maxSizeInput.value = config.filterOptions.maxSizeKB ?? "";
    } else {
        minSizeInput.value = ""; // Default if filterOptions missing
        maxSizeInput.value = "";
    }

    // Apply existing output options
    if (config.outputOptions) {
        includeIndexCheckbox.checked = config.outputOptions.includeIndex ?? true;
        addLineNumbersCheckbox.checked = config.outputOptions.addLineNumbers ?? false;
        wrapCodeBlocksCheckbox.checked = config.outputOptions.wrapCodeBlocks ?? true;
        skipBinaryContentCheckbox.checked = config.outputOptions.skipBinaryContent ?? false;
        fileSeparatorInput.value = config.outputOptions.fileSeparator ?? "//--- File: {path} ---//";
        includeSizeMetadataCheckbox.checked = config.outputOptions.includeSizeMetadata ?? false;
        indexBranchInput.value = config.outputOptions.indexBranch ?? "├── ";
        indexEndInput.value = config.outputOptions.indexEnd ?? "└── ";
        indexPipeInput.value = config.outputOptions.indexPipe ?? "│   ";
        indexSpaceInput.value = config.outputOptions.indexSpace ?? "    ";
        tokenLimitInput.value = config.outputOptions.tokenLimit ?? "";
    } else {
        // Reset output options if missing in config (optional, depends on desired behavior)
        includeIndexCheckbox.checked = true; addLineNumbersCheckbox.checked = false; wrapCodeBlocksCheckbox.checked = true; skipBinaryContentCheckbox.checked = false; fileSeparatorInput.value = "//--- File: {path} ---//"; includeSizeMetadataCheckbox.checked = false; indexBranchInput.value = "├── "; indexEndInput.value = "└── "; indexPipeInput.value = "│   "; indexSpaceInput.value = "    "; tokenLimitInput.value = "";
    }
    reFilterCurrentTree(); checkTokenLimit();
}
// --- End Presets & Config ---

// --- Filtering Logic ---
function matchesPattern(path, pattern) { const cleanPattern = pattern.replace(/^\/+|\/+$/g, ''); if (!cleanPattern) return false; if (cleanPattern.includes('*')) { const regexPattern = cleanPattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'); try { const regex = new RegExp(`^${regexPattern}`); return regex.test(path); } catch (e) { console.warn(`Invalid regex: ${pattern}`, e); return false; } } if (path === cleanPattern) return true; if (path.startsWith(`${cleanPattern}/`)) return true; if (path.includes(`/${cleanPattern}/`)) return true; if (path.endsWith(`/${cleanPattern}`)) return true; return false; }
function getExclusionRules() { const rules = []; commonExclusionCheckboxes.forEach(checkbox => { if (checkbox.checked && checkbox.dataset.pattern) { const pattern = checkbox.dataset.pattern; rules.push(path => matchesPattern(path, pattern)); } }); customExclusionPatterns.forEach(pattern => { rules.push(path => matchesPattern(path, pattern)); }); rules.push(path => matchesPattern(path, '.git/')); return rules; }
function getInclusionRules() { const rules = []; customIncludePatterns.forEach(pattern => { rules.push(path => matchesPattern(path, pattern)); }); return rules; }

// MODIFIED: Added size filtering logic to filterAndDisplayTree
function filterAndDisplayTree(rawTree) {
    resetOutputArea(); directoryStructureDiv.innerHTML = ''; let finalFilteredTree = [];
    const exclusionTests = getExclusionRules();
    const inclusionTests = getInclusionRules();

    // Get size limits in Bytes (null if not set)
    const minSizeBytes = minSizeInput.value ? parseInt(minSizeInput.value, 10) * 1024 : null;
    const maxSizeBytes = maxSizeInput.value ? parseInt(maxSizeInput.value, 10) * 1024 : null;

    try {
        let afterExclusions = rawTree.filter(file => {
            const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;

            // Basic type check
            if (file.type !== 'blob') return false;

            // Apply exclusion patterns
            for (const test of exclusionTests) {
                if (test(normalizedPath)) return false;
            }

            // Apply size filters
            const fileSize = file.size ?? 0;
            if (minSizeBytes !== null && fileSize < minSizeBytes) {
                //console.log(`Excluding ${normalizedPath} (size ${fileSize} < ${minSizeBytes})`);
                return false;
            }
            if (maxSizeBytes !== null && fileSize > maxSizeBytes) {
                //console.log(`Excluding ${normalizedPath} (size ${fileSize} > ${maxSizeBytes})`);
                return false;
            }

            return true; // Keep if not excluded by patterns or size
        });

        // Apply inclusion patterns (if any)
        if (inclusionTests.length > 0) {
            finalFilteredTree = afterExclusions.filter(file => {
                const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
                for (const test of inclusionTests) {
                    if (test(normalizedPath)) return true; // Keep if it matches any inclusion pattern
                }
                return false; // Discard if no inclusion patterns matched
            });
        } else {
            finalFilteredTree = afterExclusions; // Keep all if no inclusion patterns defined
        }
    }
    catch (filterError) {
        console.error("Error applying filters:", filterError); displayError("Error applying filters.", filterError);
        finalFilteredTree = rawTree.filter(f => f.type === 'blob'); // Fallback to basic type filter
    }

    if (finalFilteredTree.length === 0) {
        directoryStructureDiv.innerHTML = '<p class="text-gray-500 p-4">No files remaining after filtering.</p>';
        extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        hideElement(generateTextButton); hideElement(treeControlsDiv); hideElement(directoryStructureDiv);
        // Hide all sections if no files
        hideElement(presetsSection); hideElement(commonExclusionsSection); hideElement(filterPatternsSection); hideElement(sizeFiltersSection); hideElement(extensionFiltersSection); hideElement(outputOptionsSection);
        return;
    }

    // Show sections now that we have files
    showElement(presetsSection); showElement(commonExclusionsSection); showElement(filterPatternsSection); showElement(sizeFiltersSection); showElement(extensionFiltersSection); showElement(outputOptionsSection);

    finalFilteredTree.sort(sortContents);
    displayDirectoryStructure(finalFilteredTree, directoryStructureDiv, extensionFiltersContent);

    showElement(generateTextButton, 'flex'); showElement(treeControlsDiv, 'flex'); showElement(directoryStructureDiv);

    // Restore collapse state for sections that were already visible
    toggleSection(presetsContent, togglePresetsBtn, presetsContent.classList.contains('hidden'));
    toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, commonExclusionsContent.classList.contains('hidden'));
    toggleSection(filterPatternsContent, toggleFilterPatternsBtn, filterPatternsContent.classList.contains('hidden'));
    toggleSection(sizeFiltersContent, toggleSizeFiltersBtn, sizeFiltersContent.classList.contains('hidden')); // Added
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, extensionFiltersContent.classList.contains('hidden'));
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, outputOptionsContent.classList.contains('hidden'));

    if (typeof lucide !== 'undefined') lucide.createIcons();
}
// --- End Filtering Logic ---

// --- Text Generation --- (No changes needed in this section for size filtering)
async function handleGenerateText() {
    outputText.value = 'Generating output...'; resetCountsAndWarning();
    setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true); setGenerateButtonState(true); showLoading("Starting generation...");
    try {
        const selectedFiles = getSelectedFiles(); if (selectedFiles.length === 0) { displayError('No files selected.'); setGenerateButtonState(false); hideLoading(); return; }
        const options = {
            includeIndex: includeIndexCheckbox.checked, addLineNumbers: addLineNumbersCheckbox.checked, wrapCodeBlocks: wrapCodeBlocksCheckbox.checked, skipBinaryContent: skipBinaryContentCheckbox.checked, fileSeparator: fileSeparatorInput.value || '//--- File: {path} ---//',
            includeSizeMetadata: includeSizeMetadataCheckbox.checked,
            indexBranch: indexBranchInput.value, indexEnd: indexEndInput.value, indexPipe: indexPipeInput.value, indexSpace: indexSpaceInput.value,
        };
        await new Promise(resolve => setTimeout(resolve, 50));
        updateLoadingMessage(`Fetching content for ${selectedFiles.length} file(s)...`); await new Promise(resolve => setTimeout(resolve, 50));
        const fileContents = await fetchFileContents(selectedFiles);
        updateLoadingMessage("Formatting output..."); await new Promise(resolve => setTimeout(resolve, 50));
        const formattedText = formatRepoContents(fileContents, options, updateTokenCountUI);
        outputText.value = formattedText;

        updateCharLineCountUI(formattedText);
        checkTokenLimit();

        if (formattedText && !outputText.value.startsWith("Error:")) { setButtonDisabledState(copyButton, false); setButtonDisabledState(downloadButton, false); }
        else { setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true); }
    } catch (error) { console.error("Error generating text file:", error); displayError("Error during generation.", error); }
    finally { setGenerateButtonState(false); hideLoading(); }
}
function updateTokenCountUI(count) {
    if (count === null) { tokenCountDiv.innerHTML = 'Token count unavailable (tokenizer error).'; }
    else if (count === undefined) { tokenCountDiv.innerHTML = 'Token count unavailable (tokenizer not loaded).'; }
    else { tokenCountDiv.innerHTML = `Tokens: ${count.toLocaleString()} <a href="https://github.com/niieani/gpt-tokenizer" target="_blank" class="text-blue-500 hover:text-blue-700 underline">(o200k)</a>`; tokenCountDiv.dataset.count = count; }
    checkTokenLimit();
}
function updateCharLineCountUI(text) {
    const lineCount = (text.match(/\n/g) || []).length + (text.length > 0 ? 1 : 0);
    const charCount = text.length;
    lineCountDiv.textContent = `Lines: ${lineCount.toLocaleString()}`;
    charCountDiv.textContent = `Chars: ${charCount.toLocaleString()}`;
}
function checkTokenLimit() {
    const limit = tokenLimitInput.value ? parseInt(tokenLimitInput.value, 10) : 0;
    const currentTokens = tokenCountDiv.dataset.count ? parseInt(tokenCountDiv.dataset.count, 10) : 0;
    if (limit > 0 && currentTokens > 0 && currentTokens > limit) { tokenLimitWarningDiv.textContent = `⚠️ Limit Exceeded (${limit.toLocaleString()})`; showElement(tokenLimitWarningDiv); }
    else { hideElement(tokenLimitWarningDiv); }
}
async function fetchFileContents(files) { const contents = await Promise.all(files.map(async file => { try { let text = ''; let path = file.path; let size = file.size; if (file.urlType === 'zip') { const zipEntry = pathZipMap[path]; if (!zipEntry) throw new Error(`Zip entry not found: ${path}`); text = await zipEntry.async('text'); size = zipEntry._data?.uncompressedSize ?? size; } else if (file.urlType === 'directory' && file.url) { const response = await fetch(file.url); if (!response.ok) throw new Error(`HTTP ${response.status} fetching: ${path}`); text = await response.text(); } else if (file.urlType === 'dropped') { const fileObject = droppedFileObjects.get(path); if (!fileObject) throw new Error(`Dropped file object not found: ${path}`); text = await readFileAsText(fileObject); size = fileObject.size; } else { throw new Error(`Invalid file data: ${path}`); } if (/[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text) || text.includes('\uFFFD')) { console.warn(`Potential binary/unreadable file: ${path}`); return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###`, size: size }; } return { path: path, text: text, size: size }; } catch (err) { console.error(`Error fetching ${file.path}:`, err); return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###`, size: 0 }; } })); return contents.filter(Boolean); }
function readFileAsText(fileObject) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = (e) => resolve(e.target.result); reader.onerror = (e) => reject(new Error(`Error reading file ${fileObject.name}: ${e.target.error}`)); reader.readAsText(fileObject); }); }
// --- End Text Generation ---

// --- UI Helpers ---
function setButtonDisabledState(button, isDisabled) { if (button) button.disabled = isDisabled; }
function setGenerateButtonState(isLoading) { generateTextButton.disabled = isLoading; if (isLoading) { showElement(generateBtnSpinner); hideElement(generateBtnIcon); generateBtnText.textContent = "Processing..."; } else { hideElement(generateBtnSpinner); showElement(generateBtnIcon); generateBtnText.textContent = "Generate Text File"; } }
function displayError(userMessage, error = null) { let fullMessage = `Error:\n------\n${userMessage}`; if (error) { fullMessage += `\n\nDetails: ${error.message || error}`; console.error("Error:", error); } outputText.value = fullMessage; resetCountsAndWarning(); tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred.</span>'; showElement(copyButton, 'flex'); showElement(downloadButton, 'flex'); setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true); }

// MODIFIED: resetUI includes new size filter section/inputs
function resetUI() {
    directoryPicker.value = ''; zipPicker.value = ''; inputMessageDiv.textContent = ''; directoryStructureDiv.innerHTML = ''; extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No files loaded yet.</p>'; resetOutputArea();
    hideElement(generateTextButton); hideElement(treeControlsDiv); hideElement(directoryStructureDiv);
    hideElement(presetsSection); hideElement(commonExclusionsSection); hideElement(filterPatternsSection); hideElement(sizeFiltersSection); hideElement(extensionFiltersSection); hideElement(outputOptionsSection);
    hideElement(loadingIndicator);
    cleanupObjectUrls(); cleanupDroppedFileObjects(); pathZipMap = {}; currentRawTree = []; setGenerateButtonState(false);
    handleResetSettings(); // Reset all settings to default
    toggleSection(presetsContent, togglePresetsBtn, false);
    toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, false);
    toggleSection(filterPatternsContent, toggleFilterPatternsBtn, false);
    toggleSection(sizeFiltersContent, toggleSizeFiltersBtn, false); // Added
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true);
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false);
    showElement(copyButton, 'flex'); showElement(downloadButton, 'flex'); setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
}
function resetOutputArea() {
    outputText.value = ''; resetCountsAndWarning();
    setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
}
function resetCountsAndWarning() {
    tokenCountDiv.textContent = ''; tokenCountDiv.dataset.count = '0';
    lineCountDiv.textContent = ''; charCountDiv.textContent = '';
    hideElement(tokenLimitWarningDiv); tokenLimitWarningDiv.textContent = '';
}

// MODIFIED: handleResetSettings includes new size filter inputs
function handleResetSettings() {
    console.log('Resetting settings to default...');
    commonExclusionCheckboxes.forEach(cb => { cb.checked = true; }); customExclusionPatterns = []; customIncludePatterns = []; renderCustomPatterns();
    filterPresetsSelect.value = ""; hideElement(deletePresetContainer);

    // Reset size filters
    minSizeInput.value = "";
    maxSizeInput.value = "";

    // Reset output options
    includeIndexCheckbox.checked = true; addLineNumbersCheckbox.checked = false; wrapCodeBlocksCheckbox.checked = true; skipBinaryContentCheckbox.checked = false; fileSeparatorInput.value = "//--- File: {path} ---//";
    includeSizeMetadataCheckbox.checked = false;
    indexBranchInput.value = "├── "; indexEndInput.value = "└── "; indexPipeInput.value = "│   "; indexSpaceInput.value = "    ";
    tokenLimitInput.value = "";

    reFilterCurrentTree(); resetCountsAndWarning();
    showTemporaryFeedback(resetSettingsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Reset!', 1500); if (typeof lucide !== 'undefined') lucide.createIcons();
}
function showElement(element, displayType = 'block') { if (element) { element.style.display = displayType; element.classList.remove('hidden'); } }
function hideElement(element) { if (element) { element.style.display = 'none'; element.classList.add('hidden'); } }
// --- Tree View Actions --- (No changes needed)
function toggleAllFolders(expand) { const uls = directoryStructureDiv.querySelectorAll('ul.tree-folder-ul'); const buttons = directoryStructureDiv.querySelectorAll('button.tree-collapse-btn'); const newIcon = expand ? 'chevron-down' : 'chevron-right'; uls.forEach(ul => ul.classList.toggle('hidden', !expand)); buttons.forEach(button => { const icon = button.querySelector('i[data-lucide]'); if (icon) icon.setAttribute('data-lucide', newIcon); }); if (typeof lucide !== 'undefined') lucide.createIcons(); }
function toggleSelectAllFiles(select) { const checkboxes = directoryStructureDiv.querySelectorAll('input.file-checkbox'); checkboxes.forEach(cb => { if (cb.checked !== select) { cb.checked = select; cb.indeterminate = false; cb.dispatchEvent(new Event('change', { bubbles: true })); } }); }
// --- Clipboard & Download --- (No changes needed)
function handleCopyText() { const textToCopy = outputText.value; if (copyButton.disabled || !textToCopy.trim() || textToCopy.startsWith("Error:\n------")) { console.warn("Copy attempted on disabled button or invalid content."); return; } copyToClipboard(textToCopy).then(() => showTemporaryFeedback(copyButton, '<i data-lucide="check" class="w-5 h-5 mr-2"></i> Copied!')).catch(err => { alert('Failed to copy automatically.'); console.error('Failed to copy: ', err); }); }
function handleDownloadText() { const textToDownload = outputText.value; if (downloadButton.disabled || !textToDownload.trim() || textToDownload.startsWith("Error:\n------")) { console.warn("Download attempted on disabled button or invalid content."); return; } try { const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'repo2txt_output.txt'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); } catch (error) { console.error("Error creating download:", error); displayError('Could not initiate download.', error); } }
function copyToClipboard(text) { if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(err => fallbackCopyToClipboard(text)); else return fallbackCopyToClipboard(text); }
function fallbackCopyToClipboard(text) { return new Promise((resolve, reject) => { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.focus(); ta.select(); try { const success = document.execCommand('copy'); if (success) resolve(); else reject(new Error('execCommand failed')); } catch (err) { reject(err); } finally { document.body.removeChild(ta); } }); }
function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) {
    if (!buttonElement) return; if (buttonElement.tagName.toLowerCase() === 'select') { buttonElement.disabled = true; setTimeout(() => { if (document.body.contains(buttonElement)) { buttonElement.disabled = false; } }, duration); return; }
    const originalHtml = buttonElement.innerHTML; const originalDisabled = buttonElement.disabled; buttonElement.innerHTML = messageHtml; if (typeof lucide !== 'undefined') lucide.createIcons(); buttonElement.disabled = true;
    setTimeout(() => { if (document.body.contains(buttonElement)) { buttonElement.innerHTML = originalHtml; if (typeof lucide !== 'undefined') lucide.createIcons(); buttonElement.disabled = originalDisabled; } }, duration);
}