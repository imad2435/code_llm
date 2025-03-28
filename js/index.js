import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes } from './utils.js';
import { extractZipContents } from './zip-utils.js';

// Assume libraries loaded globally via <script> tags for now
// If using a build tool, these would be proper imports:
// import JSZip from 'jszip';
// import ignore from 'ignore';
// import * as lucide from 'lucide';
// import { encode } from '@dqbd/tiktoken/encoders/cl100k_base.js' // or similar path

let pathZipMap = {}; // Map path -> JSZip File Object
let currentObjectUrls = new Set(); // Track Object URLs for memory management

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

// Button state elements
const generateBtnSpinner = generateTextButton.querySelector('.spinner');
const generateBtnIcon = generateTextButton.querySelector('.icon');
const generateBtnText = generateTextButton.querySelector('.button-text');

// --- Event Listeners ---
document.addEventListener('DOMContentLoaded', function () {
    // Check if the global 'ignore' function exists (loaded by vendor/ignore.min.js)
    // This check remains useful even without the UMD shim.
    if (typeof ignore === 'undefined') {
        console.error("Error: 'ignore' library function not found. Gitignore filtering will not work. Ensure js/vendor/ignore.min.js is loaded correctly.");
        displayError("Initialization Error: Could not find the file filtering library ('ignore'). Please check the browser console.");
    }
    // Check for Lucide (loaded globally)
    if (typeof lucide === 'undefined') {
        console.error("Error: 'lucide' library not found. Icons will not be rendered.");
        // Optionally display an error or just proceed without icons
    } else {
        lucide.createIcons(); // Initial icon rendering
    }
    setupEventListeners();
});

function setupEventListeners() {
    directoryPicker.addEventListener('change', handleDirectorySelection);
    zipPicker.addEventListener('change', handleZipSelection);
    generateTextButton.addEventListener('click', handleGenerateText);
    copyButton.addEventListener('click', handleCopyText);
    downloadButton.addEventListener('click', handleDownloadText);

    // Tree Controls
    expandAllBtn.addEventListener('click', () => toggleAllFolders(true));
    collapseAllBtn.addEventListener('click', () => toggleAllFolders(false));
    selectAllBtn.addEventListener('click', () => toggleSelectAllFiles(true));
    deselectAllBtn.addEventListener('click', () => toggleSelectAllFiles(false));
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

async function handleDirectorySelection(event) {
    const files = event.target.files;
    if (files.length === 0) {
        // User might have cancelled selection, don't reset aggressively
        return;
    }

    showLoading("Reading directory...");
    inputMessageDiv.textContent = 'Reading directory structure...';

    // --- Memory Management: Clean up previous Object URLs ---
    cleanupObjectUrls();
    // ---

    // Clear zip picker if directory is selected
    if (zipPicker.value) {
        zipPicker.value = '';
        pathZipMap = {}; // Clear zip map
        inputMessageDiv.textContent = 'Zip selection cleared. Reading directory...';
    }

    const gitignoreContent = ['.git/**']; // Default ignore rule
    const tree = [];
    const gitignorePromises = [];
    const fileMap = new Map(); // Used to access File objects for reading .gitignore

    for (let file of files) {
        // Normalize path, remove leading slash if present
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;

        if (!cleanPath) continue; // Skip potentially invalid entries (e.g., root folder itself)

        const objectUrl = URL.createObjectURL(file);
        currentObjectUrls.add(objectUrl); // Track the created URL

        tree.push({
            path: cleanPath,
            type: 'blob',
            urlType: 'directory',
            url: objectUrl, // Use object URL for local file access
            size: file.size // Get file size
        });
        fileMap.set(cleanPath, file); // Store file object for potential gitignore reading

        // Check if the file is a .gitignore file
        if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
            const gitignoreReader = new FileReader();
            const promise = new Promise((resolve, reject) => {
                gitignoreReader.onload = function (e) {
                    try {
                        const content = e.target.result;
                        const lines = content.split('\n');
                        const gitignorePath = cleanPath.includes('/') ? cleanPath.substring(0, cleanPath.lastIndexOf('/')) : '';
                        lines.forEach(line => {
                            line = line.trim();
                            if (line && !line.startsWith('#')) {
                                gitignoreContent.push(gitignorePath ? `${gitignorePath}/${line}` : line);
                            }
                        });
                        resolve();
                    } catch (readError) {
                        reject(new Error(`Error processing content of ${cleanPath}: ${readError.message}`));
                    }
                };
                gitignoreReader.onerror = (e) => reject(new Error(`Error reading file ${cleanPath}: ${e.target.error}`));
                gitignoreReader.readAsText(file);
            });
            gitignorePromises.push(promise);
        }
    }

    try {
        await Promise.all(gitignorePromises);
        filterAndDisplayTree(tree, gitignoreContent);
        inputMessageDiv.textContent = ''; // Clear message on success
    } catch (error) {
        console.error("Failed to process local gitignore files:", error);
        // Display more specific user-friendly message for local gitignore errors
        displayError("Error processing one or more local .gitignore files. File filtering based on these rules may be incomplete.", error);
        // Still attempt to display the tree, but filtering might be incomplete
        filterAndDisplayTree(tree, gitignoreContent);
        inputMessageDiv.textContent = 'Error processing .gitignore.';
    } finally {
        hideLoading();
        fileMap.clear(); // Clean up map
    }
}

async function handleZipSelection(event) {
    const file = event.target.files[0];
    if (!file) {
        return;
    }

    showLoading("Extracting zip file...");
    inputMessageDiv.textContent = 'Processing zip file...';

    // --- Memory Management: Clean up Object URLs if switching from directory ---
    cleanupObjectUrls();
    // ---

    // Clear the directory picker if zip is selected
    if (directoryPicker.value) {
        directoryPicker.value = '';
        inputMessageDiv.textContent = 'Directory selection cleared. Processing zip...';
    }

    try {
        const { tree, gitignoreContent, pathZipMap: extractedPathZipMap } = await extractZipContents(file);
        pathZipMap = extractedPathZipMap; // Store the zip entry map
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

// --- Core Logic ---

function filterAndDisplayTree(tree, gitignoreContent) {
    resetOutputArea(); // Clear previous results before displaying new tree

    let filteredTree = [];
    // Check if the global 'ignore' function is available
    if (typeof ignore === 'undefined') {
        console.warn("'ignore' library function not available, skipping .gitignore filtering.");
        filteredTree = tree.filter(file => file.type === 'blob');
        displayError("Warning: File filtering library ('ignore') failed to load. .gitignore rules were not applied.", null);
    } else {
        // Use the 'ignore' library for filtering
        try {
            const ig = ignore().add(gitignoreContent); // Create instance and add rules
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
        lucide.createIcons(); // Ensure icons are rendered after structure changes
    }
}

async function handleGenerateText() {
    outputText.value = 'Generating output...';
    tokenCountDiv.innerHTML = '';
    hideElement(copyButton);
    hideElement(downloadButton);
    setGenerateButtonState(true, 'Generating...');

    try {
        const selectedFiles = getSelectedFiles();
        if (selectedFiles.length === 0) {
            displayError('No files selected. Please check the boxes next to the files you want to include.');
            setGenerateButtonState(false);
            return;
        }

        const options = {
            includeIndex: document.getElementById('includeIndex').checked,
            addLineNumbers: document.getElementById('addLineNumbers').checked,
            fileSeparator: document.getElementById('fileSeparator').value || '#--- File: {path} ---#'
        };

        await new Promise(resolve => setTimeout(resolve, 20)); // UI update chance

        setGenerateButtonState(true, 'Fetching...');
        const fileContents = await fetchFileContents(selectedFiles);

        setGenerateButtonState(true, 'Formatting...');
        await new Promise(resolve => setTimeout(resolve, 20)); // UI update chance
        const formattedText = formatRepoContents(fileContents, options);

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
            } else if (file.urlType === 'directory' && file.url) {
                const response = await fetch(file.url);
                if (!response.ok) {
                    throw new Error(`HTTP error ${response.status} fetching local file "${path}"`);
                }
                text = await response.text();
                // Object URL revocation is handled centrally in cleanupObjectUrls(), not here.
                // URL.revokeObjectURL(file.url); // DO NOT REVOKE HERE
            } else {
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

// --- UI Helpers ---

function showLoading(message = "Processing...") {
    loadingMessage.textContent = message;
    showElement(loadingIndicator, 'flex');
    directoryPicker.disabled = true;
    zipPicker.disabled = true;
}

function hideLoading() {
    hideElement(loadingIndicator);
    directoryPicker.disabled = false;
    zipPicker.disabled = false;
}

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

    // --- Memory Management: Clean up Object URLs on reset ---
    cleanupObjectUrls();
    // ---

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
        lucide.createIcons(); // Re-render icons
    }
}

function toggleSelectAllFiles(select) {
    const checkboxes = directoryStructureDiv.querySelectorAll('input.file-checkbox');
    let changed = false;
    checkboxes.forEach(cb => {
        if (cb.checked !== select) {
            cb.checked = select;
            cb.indeterminate = false;
            cb.dispatchEvent(new Event('change', { bubbles: true }));
            changed = true;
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
        textArea.style.position = 'fixed';
        textArea.style.top = '-9999px';
        textArea.style.left = '-9999px';
        textArea.style.opacity = '0';
        textArea.style.pointerEvents = 'none';

        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        try {
            const success = document.execCommand('copy');
            document.body.removeChild(textArea);
            if (success) {
                resolve();
            } else {
                reject(new Error('document.execCommand("copy") failed'));
            }
        } catch (err) {
            document.body.removeChild(textArea);
            reject(err);
        }
    });
}

function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) {
    const originalHtml = buttonElement.innerHTML;
    const originalDisabled = buttonElement.disabled;
    buttonElement.innerHTML = messageHtml;
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
    buttonElement.disabled = true;
    setTimeout(() => {
        buttonElement.innerHTML = originalHtml;
        if (typeof lucide !== 'undefined') {
            lucide.createIcons();
        }
        buttonElement.disabled = originalDisabled;
    }, duration);
}

// --- Gitignore Logic ---
// (Now handled entirely by the 'ignore' library via filterAndDisplayTree)