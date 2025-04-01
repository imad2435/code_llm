//--- File: code_llm/js/index.js ---//
import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes } from './utils.js';
import { extractZipContents } from './zip-utils.js';

let pathZipMap = {}; // Map path -> JSZip File Object
let currentObjectUrls = new Set(); // Track Object URLs for input[type=file]
let droppedFileObjects = new Map(); // Map path -> File object for dropped folders/files
let currentRawTree = []; // Store the unfiltered tree
let customExclusionPatterns = []; // Store user-added exclusion patterns
let customIncludePatterns = []; // Store user-added inclusion patterns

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

// --- Config & Presets Elements ---
const presetsSection = document.getElementById('presetsSection');
const presetsContent = document.getElementById('presetsContent');
const togglePresetsBtn = document.getElementById('togglePresets');
const filterPresetsSelect = document.getElementById('filterPresets');
const saveConfigBtn = document.getElementById('saveConfigBtn');
const loadConfigBtn = document.getElementById('loadConfigBtn');
const loadConfigFileInput = document.getElementById('loadConfigFileInput');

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
const commonExclusionCheckboxes = Array.from(document.querySelectorAll('.common-exclusion-checkbox')); // Get all checkboxes with this class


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


// --- Filter Presets Definition ---
const filterPresets = {
    python_backend: {
        exclusions: [".venv/", "__pycache__/", "*.pyc", ".pytest_cache/", "instance/", ".git/", ".vscode/", ".idea/"],
        inclusions: ["*.py", "*.json", "*.yaml", "*.yml", "*.toml", "requirements*.txt", "Dockerfile", ".dockerignore", "README*"],
        commonExclusions: { Idea: true, Vscode: true, NodeModules: false, Vendor: false, Pycache: true, Target: false, Build: false, Dist: false }
    },
    react_frontend: {
        exclusions: ["node_modules/", "build/", "dist/", "coverage/", "*.log", ".git/", ".vscode/", ".idea/"],
        inclusions: ["src/**/*.js", "src/**/*.jsx", "src/**/*.ts", "src/**/*.tsx", "src/**/*.css", "src/**/*.scss", "*.json", "*.html", "public/", "README*"],
        commonExclusions: { Idea: true, Vscode: true, NodeModules: true, Vendor: false, Pycache: false, Target: false, Build: true, Dist: true }
    },
    node_api: {
        exclusions: ["node_modules/", "dist/", "coverage/", "*.log", ".git/", ".vscode/", ".idea/"],
        inclusions: ["src/**/*.js", "src/**/*.ts", "*.json", "*.yaml", "*.yml", "Dockerfile", ".dockerignore", "README*"],
        commonExclusions: { Idea: true, Vscode: true, NodeModules: true, Vendor: false, Pycache: false, Target: false, Build: false, Dist: true }
    },
    docs_only: {
        exclusions: [".*", "node_modules/", "vendor/", "build/", "dist/", "target/", "__pycache__/"],
        inclusions: ["*.md", "*.rst", "*.txt", "docs/", "README*"],
        commonExclusions: { Idea: true, Vscode: true, NodeModules: true, Vendor: true, Pycache: true, Target: true, Build: true, Dist: true }
    }
};


// --- Event Listeners ---
document.addEventListener('DOMContentLoaded', function () {
    if (typeof lucide !== 'undefined') { lucide.createIcons(); } else { console.warn("'lucide' library not found."); }
    setupEventListeners();
    setupDragDropListeners();
    setupCollapsibleSections();
    renderCustomPatterns(); // Render both include/exclude lists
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

    // Config & Presets
    filterPresetsSelect.addEventListener('change', handlePresetChange);
    saveConfigBtn.addEventListener('click', handleSaveConfig);
    loadConfigBtn.addEventListener('click', handleLoadConfigClick);
    loadConfigFileInput.addEventListener('change', handleLoadConfigFile);

    // Common folder exclusion checkboxes
    commonExclusionCheckboxes.forEach(checkbox => {
        checkbox.addEventListener('change', reFilterCurrentTree);
    });

    // Custom Exclusions
    addCustomExclusionBtn.addEventListener('click', handleAddCustomExclusion);
    customExclusionInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); handleAddCustomExclusion(); }
    });

    // Custom Inclusions
    addCustomIncludeBtn.addEventListener('click', handleAddCustomInclude);
    customIncludeInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); handleAddCustomInclude(); }
    });
}

function setupCollapsibleSections() {
    togglePresetsBtn.addEventListener('click', () => toggleSection(presetsContent, togglePresetsBtn));
    toggleFilterPatternsBtn.addEventListener('click', () => toggleSection(filterPatternsContent, toggleFilterPatternsBtn));
    toggleCommonExclusionsBtn.addEventListener('click', () => toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn));
    toggleExtensionFiltersBtn.addEventListener('click', () => toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn));
    toggleOutputOptionsBtn.addEventListener('click', () => toggleSection(outputOptionsContent, toggleOutputOptionsBtn));

    // Initial states
    toggleSection(presetsContent, togglePresetsBtn, false); // Start expanded
    toggleSection(filterPatternsContent, toggleFilterPatternsBtn, false); // Start expanded
    toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, false); // Start expanded
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true); // Start collapsed
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false); // Start expanded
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
        console.log("Re-filtering tree based on patterns...");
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
        list.push(pattern);
        list.sort();
        renderCustomPatterns();
        reFilterCurrentTree();
    }
}

function removeCustomPattern(patternToRemove, type) {
    if (type === 'include') {
        customIncludePatterns = customIncludePatterns.filter(p => p !== patternToRemove);
    } else {
        customExclusionPatterns = customExclusionPatterns.filter(p => p !== patternToRemove);
    }
    renderCustomPatterns();
    reFilterCurrentTree();
}

function renderCustomPatterns() {
    renderPatternList(customExclusionsListDiv, customExclusionPatterns, 'exclude');
    renderPatternList(customInclusionsListDiv, customIncludePatterns, 'include');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderPatternList(listDiv, patterns, type) {
    listDiv.innerHTML = '';
    patterns.forEach(pattern => {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'custom-pattern-item';

        const patternCode = document.createElement('code');
        patternCode.textContent = pattern;
        itemDiv.appendChild(patternCode);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.title = `Remove ${type}: ${pattern}`;
        removeBtn.className = `remove-pattern-btn ${type}`; // Add type class for styling
        removeBtn.innerHTML = '<i data-lucide="x-circle" class="w-4 h-4"></i>';
        removeBtn.onclick = () => removeCustomPattern(pattern, type);
        itemDiv.appendChild(removeBtn);

        listDiv.appendChild(itemDiv);
    });
}
// --- End Custom Patterns ---


// --- Presets & Config ---
function handlePresetChange(event) {
    const presetName = event.target.value;
    if (presetName && filterPresets[presetName]) {
        applyPreset(filterPresets[presetName]);
    }
}

function applyPreset(preset) {
    console.log("Applying preset:", preset);
    // Reset custom lists
    customExclusionPatterns = Array.isArray(preset.exclusions) ? [...preset.exclusions] : [];
    customIncludePatterns = Array.isArray(preset.inclusions) ? [...preset.inclusions] : [];
    customExclusionPatterns.sort();
    customIncludePatterns.sort();

    // Set common exclusion checkboxes
    commonExclusionCheckboxes.forEach(cb => {
        const cbId = cb.id.replace('exclude', ''); // e.g., "Idea" from "excludeIdea"
        const shouldCheck = preset.commonExclusions?.[cbId] ?? false; // Default to false if not specified
        cb.checked = shouldCheck;
    });

    // Re-render custom lists and re-filter
    renderCustomPatterns();
    reFilterCurrentTree();
    // Maybe show feedback?
    showTemporaryFeedback(filterPresetsSelect, 'Preset Applied!', 1500);
}

function handleSaveConfig() {
    const config = {
        version: 1,
        commonExclusions: {},
        customExclusions: [...customExclusionPatterns],
        customInclusions: [...customIncludePatterns],
        outputOptions: {
            includeIndex: includeIndexCheckbox.checked,
            addLineNumbers: addLineNumbersCheckbox.checked,
            wrapCodeBlocks: wrapCodeBlocksCheckbox.checked,
            skipBinaryContent: skipBinaryContentCheckbox.checked,
            fileSeparator: fileSeparatorInput.value,
            indexBranch: indexBranchInput.value,
            indexEnd: indexEndInput.value,
            indexPipe: indexPipeInput.value,
            indexSpace: indexSpaceInput.value,
        }
    };

    commonExclusionCheckboxes.forEach(cb => {
        config.commonExclusions[cb.id] = cb.checked;
    });

    try {
        const configString = JSON.stringify(config, null, 2);
        const blob = new Blob([configString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'repo2txt_config.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showTemporaryFeedback(saveConfigBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Saved!', 1500);
    } catch (error) {
        console.error("Error saving config:", error);
        displayError("Could not save configuration.", error);
    } finally {
        if (typeof lucide !== 'undefined') lucide.createIcons(); // Refresh icon if changed by feedback
    }
}

function handleLoadConfigClick() {
    loadConfigFileInput.click(); // Open file dialog
}

function handleLoadConfigFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const config = JSON.parse(e.target.result);
            if (config && typeof config === 'object' && config.version === 1) {
                applyLoadedConfig(config);
                showTemporaryFeedback(loadConfigBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Loaded!', 1500);
            } else {
                throw new Error("Invalid or unsupported configuration file format.");
            }
        } catch (error) {
            console.error("Error loading config:", error);
            displayError(`Failed to load configuration: ${error.message}`, error);
        } finally {
            if (typeof lucide !== 'undefined') lucide.createIcons(); // Refresh icon if changed by feedback
            loadConfigFileInput.value = ''; // Reset file input
        }
    };
    reader.onerror = (e) => {
        displayError("Error reading configuration file.", e.target.error);
        loadConfigFileInput.value = ''; // Reset file input
    };
    reader.readAsText(file);
}

function applyLoadedConfig(config) {
    // Apply common exclusions
    commonExclusionCheckboxes.forEach(cb => {
        cb.checked = config.commonExclusions?.[cb.id] ?? false; // Use saved state or default to false
    });

    // Apply custom patterns
    customExclusionPatterns = Array.isArray(config.customExclusions) ? [...config.customExclusions] : [];
    customIncludePatterns = Array.isArray(config.customInclusions) ? [...config.customInclusions] : [];
    customExclusionPatterns.sort();
    customIncludePatterns.sort();
    renderCustomPatterns();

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

    filterPresetsSelect.value = ""; // Reset preset dropdown as config is custom now

    // Re-filter the tree with new settings
    reFilterCurrentTree();
}
// --- End Presets & Config ---


// --- Filtering Logic ---

// Simple glob-like matching (supports * and basic directory matching)
function matchesPattern(path, pattern) {
    // Normalize pattern: remove leading/trailing slashes unless it's just "/"
    const isRootPattern = pattern === '/';
    const cleanPattern = isRootPattern ? '/' : pattern.replace(/^\/+|\/+$/g, '');
    if (!cleanPattern) return false;

    // Handle wildcard (*) matching - very basic for now
    if (cleanPattern.includes('*')) {
        const regexPattern = cleanPattern
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // Escape regex chars
            .replace(/\*/g, '.*'); // Replace * with .*
        try {
            const regex = new RegExp(`^${regexPattern}$`);
            return regex.test(path) || regex.test(path.substring(path.lastIndexOf('/') + 1)); // Match full path or just filename
        } catch (e) {
            console.warn(`Invalid regex pattern derived from glob: ${pattern}`, e);
            return false; // Treat invalid patterns as non-matching
        }
    }

    // Exact match
    if (path === cleanPattern) return true;
    // Starts with directory pattern
    if (path.startsWith(`${cleanPattern}/`)) return true;
    // Contains directory pattern (check segments)
    if (path.includes(`/${cleanPattern}/`)) return true;
    // Ends with pattern (likely a file or specific folder)
    if (path.endsWith(`/${cleanPattern}`)) return true;

    return false;
}


function getExclusionRules() {
    const rules = [];
    // Common exclusions
    commonExclusionCheckboxes.forEach(checkbox => {
        if (checkbox.checked && checkbox.dataset.pattern) {
            const pattern = checkbox.dataset.pattern;
            rules.push(path => matchesPattern(path, pattern));
        }
    });

    // Custom exclusions
    customExclusionPatterns.forEach(pattern => {
        rules.push(path => matchesPattern(path, pattern));
    });

    // Always exclude .git
    rules.push(path => matchesPattern(path, '.git/'));
    return rules;
}

function getInclusionRules() {
    const rules = [];
    customIncludePatterns.forEach(pattern => {
        rules.push(path => matchesPattern(path, pattern));
    });
    return rules;
}


function filterAndDisplayTree(rawTree) {
    resetOutputArea();
    directoryStructureDiv.innerHTML = '';
    let finalFilteredTree = [];

    const exclusionTests = getExclusionRules();
    const inclusionTests = getInclusionRules();

    try {
        // 1. Apply exclusions
        let afterExclusions = rawTree.filter(file => {
            const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
            if (file.type !== 'blob') return false; // Ensure it's a file

            for (const test of exclusionTests) {
                if (test(normalizedPath)) {
                    // console.log(`Excluding '${normalizedPath}'`);
                    return false; // Exclude if any rule matches
                }
            }
            return true; // Keep if no exclusion rules match
        });

        // 2. Apply inclusions (only if inclusion rules exist)
        if (inclusionTests.length > 0) {
            finalFilteredTree = afterExclusions.filter(file => {
                const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
                for (const test of inclusionTests) {
                    if (test(normalizedPath)) {
                        // console.log(`Including '${normalizedPath}'`);
                        return true; // Keep if at least one include rule matches
                    }
                }
                // console.log(`Dropping '${normalizedPath}' (failed include check)`);
                return false; // Drop if no include rules match (and include rules exist)
            });
        } else {
            // If no inclusion rules, keep everything that passed exclusions
            finalFilteredTree = afterExclusions;
        }

    } catch (filterError) {
        console.error("Error applying filters:", filterError);
        displayError("Error applying filters.", filterError);
        finalFilteredTree = rawTree.filter(f => f.type === 'blob'); // Fallback
    }


    if (finalFilteredTree.length === 0) {
        directoryStructureDiv.innerHTML = '<p class="text-gray-500 p-4">No files remaining after filtering.</p>';
        extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        hideElement(generateTextButton); hideElement(treeControlsDiv); hideElement(directoryStructureDiv);
        // Hide sections that control filtering/display if nothing is shown
        hideElement(presetsSection);
        hideElement(filterPatternsSection);
        hideElement(commonExclusionsSection);
        hideElement(extensionFiltersSection); hideElement(outputOptionsSection);
        return;
    }

    // Show relevant sections only if there's a tree to display
    showElement(presetsSection);
    showElement(filterPatternsSection);
    showElement(commonExclusionsSection);
    showElement(extensionFiltersSection);
    showElement(outputOptionsSection);

    finalFilteredTree.sort(sortContents);
    displayDirectoryStructure(finalFilteredTree, directoryStructureDiv, extensionFiltersContent);

    showElement(generateTextButton, 'flex'); showElement(treeControlsDiv, 'flex');
    showElement(directoryStructureDiv);

    // Restore section visibility based on current state
    toggleSection(presetsContent, togglePresetsBtn, presetsContent.classList.contains('hidden'));
    toggleSection(filterPatternsContent, toggleFilterPatternsBtn, filterPatternsContent.classList.contains('hidden'));
    toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, commonExclusionsContent.classList.contains('hidden'));
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, extensionFiltersContent.classList.contains('hidden'));
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, outputOptionsContent.classList.contains('hidden'));


    if (typeof lucide !== 'undefined') lucide.createIcons();
}
// --- End Filtering Logic ---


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
    hideElement(presetsSection);
    hideElement(filterPatternsSection);
    hideElement(commonExclusionsSection);
    hideElement(extensionFiltersSection); hideElement(outputOptionsSection);
    hideElement(loadingIndicator);

    cleanupObjectUrls(); cleanupDroppedFileObjects();
    pathZipMap = {}; currentRawTree = [];
    setGenerateButtonState(false);

    // Reset settings to default (which includes clearing custom patterns etc.)
    handleResetSettings();

    // Ensure sections are reset to their default visibility states AFTER reset
    toggleSection(presetsContent, togglePresetsBtn, false); // Expanded
    toggleSection(filterPatternsContent, toggleFilterPatternsBtn, false); // Expanded
    toggleSection(commonExclusionsContent, toggleCommonExclusionsBtn, false); // Expanded
    toggleSection(extensionFiltersContent, toggleExtensionFiltersBtn, true); // Collapsed
    toggleSection(outputOptionsContent, toggleOutputOptionsBtn, false); // Expanded


    showElement(copyButton, 'flex'); showElement(downloadButton, 'flex');
    setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
}

function resetOutputArea() {
    outputText.value = ''; tokenCountDiv.innerHTML = '';
    setButtonDisabledState(copyButton, true); setButtonDisabledState(downloadButton, true);
}

function handleResetSettings() {
    console.log('Resetting settings to default...');

    // --- Reset Common Exclusions ---
    commonExclusionCheckboxes.forEach(cb => {
        cb.checked = true; // Reset all common ones to checked
    });

    // --- Reset Custom Patterns ---
    customExclusionPatterns = [];
    customIncludePatterns = [];
    renderCustomPatterns(); // Clear the UI lists

    // --- Reset Preset Dropdown ---
    filterPresetsSelect.value = "";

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
    // For select elements, we might just add a temporary class or message nearby
    if (buttonElement.tagName.toLowerCase() === 'select') {
        // Simple approach: disable and maybe add a sibling message
        buttonElement.disabled = true;
        // Could add a temporary adjacent message here if needed
        console.log("Feedback for select:", messageHtml.replace(/<[^>]*>/g, '')); // Log feedback
        setTimeout(() => {
            if (document.body.contains(buttonElement)) {
                buttonElement.disabled = false;
            }
        }, duration);
        return;
    }

    // Original button feedback logic
    const originalHtml = buttonElement.innerHTML;
    const originalDisabled = buttonElement.disabled;
    buttonElement.innerHTML = messageHtml;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    buttonElement.disabled = true;

    setTimeout(() => {
        if (document.body.contains(buttonElement)) {
            buttonElement.innerHTML = originalHtml;
            if (typeof lucide !== 'undefined') lucide.createIcons();
            buttonElement.disabled = originalDisabled;
        }
    }, duration);
}