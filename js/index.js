import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes } from './utils.js';
import { extractZipContents } from './zip-utils.js';

let pathZipMap = {}; // Map path -> JSZip File Object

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
    lucide.createIcons(); // Initial icon rendering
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

async function handleDirectorySelection(event) {
    const files = event.target.files;
    if (files.length === 0) {
        // Don't reset if input was just cleared, only if selection yielded no files
        // resetUI(); // Might be too aggressive
        return;
    }

    showLoading("Reading directory...");
    inputMessageDiv.textContent = 'Reading directory structure...';

    // Clear zip picker if directory is selected
    if (zipPicker.value) {
        zipPicker.value = '';
        pathZipMap = {}; // Clear zip map
        inputMessageDiv.textContent = 'Zip selection cleared. Reading directory...';
    }

    const gitignoreContent = ['.git/**']; // Default ignore rule
    const tree = [];
    const gitignorePromises = [];

    for (let file of files) {
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;

        if (!cleanPath) continue; // Skip potentially invalid entries

        tree.push({
            path: cleanPath,
            type: 'blob',
            urlType: 'directory',
            url: URL.createObjectURL(file), // Use object URL for local file access
            size: file.size // Get file size
        });

        if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
            const gitignoreReader = new FileReader();
            const promise = new Promise((resolve, reject) => {
                gitignoreReader.onload = function (e) {
                    try {
                        const content = e.target.result;
                        const lines = content.split('\n');
                        const gitignorePath = cleanPath.includes('/') ? cleanPath.split('/').slice(0, -1).join('/') : '';
                        lines.forEach(line => {
                            line = line.trim();
                            if (line && !line.startsWith('#')) {
                                gitignoreContent.push(gitignorePath ? `${gitignorePath}/${line}` : line);
                            }
                        });
                        resolve();
                    } catch (readError) { reject(readError); }
                };
                gitignoreReader.onerror = (e) => reject(e);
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
        console.error("Failed to process gitignore files:", error);
        displayError(`Error processing .gitignore files: ${error.message}. Displaying tree without full ignore rules.`);
        filterAndDisplayTree(tree, gitignoreContent); // Display anyway
        inputMessageDiv.textContent = 'Error processing .gitignore.';
    } finally {
        hideLoading();
    }
}

async function handleZipSelection(event) {
    const file = event.target.files[0];
    if (!file) {
        // resetUI(); // Might be too aggressive
        return;
    }

    showLoading("Extracting zip file...");
    inputMessageDiv.textContent = 'Processing zip file...';

    // Clear the directory picker if zip is selected
    if (directoryPicker.value) {
        directoryPicker.value = '';
        // Revoke old object URLs if necessary (complex to manage, skip for now)
        inputMessageDiv.textContent = 'Directory selection cleared. Processing zip...';
    }


    try {
        const { tree, gitignoreContent, pathZipMap: extractedPathZipMap } = await extractZipContents(file);
        pathZipMap = extractedPathZipMap;
        filterAndDisplayTree(tree, gitignoreContent);
        inputMessageDiv.textContent = ''; // Clear message
    } catch (error) {
        console.error("Error processing zip file:", error);
        resetUI();
        displayError(`Error processing zip file: ${error.message}\nPlease ensure it's a valid, non-corrupted .zip file.`);
        inputMessageDiv.textContent = 'Error processing zip.';
    } finally {
        hideLoading();
    }
}

// --- Core Logic ---

function filterAndDisplayTree(tree, gitignoreContent) {
    resetOutputArea(); // Clear previous results before displaying new tree

    const filteredTree = tree.filter(file => file.type === 'blob' && !isIgnored(file.path, gitignoreContent));

    if (filteredTree.length === 0) {
        directoryStructureDiv.innerHTML = '<p class="text-gray-500 p-4">No files found or all files were ignored.</p>';
        extensionCheckboxesDiv.innerHTML = '';
        hideElement(generateTextButton);
        hideElement(treeControlsDiv);
        hideElement(outputOptionsDiv);
        return;
    }

    filteredTree.sort(sortContents); // Sort for display function

    // Display the directory structure (utils.js handles DOM creation)
    displayDirectoryStructure(filteredTree, directoryStructureDiv, extensionCheckboxesDiv);

    // Show relevant UI elements
    showElement(generateTextButton, 'flex');
    showElement(treeControlsDiv, 'flex');
    showElement(outputOptionsDiv, 'block');

    // Ensure icons are rendered after structure changes
    lucide.createIcons();
}

async function handleGenerateText() {
    // Show immediate feedback
    outputText.value = 'Generating output...';
    tokenCountDiv.innerHTML = '';
    hideElement(copyButton);
    hideElement(downloadButton);
    setGenerateButtonState(true, 'Generating...'); // Show spinner

    try {
        const selectedFiles = getSelectedFiles(); // From utils.js
        if (selectedFiles.length === 0) {
            throw new Error('No files selected. Please check the boxes next to the files you want to include.');
        }

        // Get output options
        const options = {
            includeIndex: document.getElementById('includeIndex').checked,
            addLineNumbers: document.getElementById('addLineNumbers').checked,
            fileSeparator: document.getElementById('fileSeparator').value || '#--- File: {path} ---#' // Default fallback
        };

        // Add slight delay for UI update before potentially blocking fetch
        await new Promise(resolve => setTimeout(resolve, 20));

        // Fetch content (can take time)
        setGenerateButtonState(true, 'Fetching...');
        const fileContents = await fetchFileContents(selectedFiles);

        // Format content (can take time for tokenization)
        setGenerateButtonState(true, 'Formatting...');
        await new Promise(resolve => setTimeout(resolve, 20)); // Another delay for UI
        const formattedText = formatRepoContents(fileContents, options); // Pass options

        outputText.value = formattedText;

        // Show action buttons only if output is generated
        if (formattedText && !formattedText.startsWith("Error:")) {
            showElement(copyButton, 'flex');
            showElement(downloadButton, 'flex');
        }

    } catch (error) {
        console.error("Error generating text file:", error);
        displayError(`Error generating text file: ${error.message}\n\nPlease check selections and file accessibility.`);
    } finally {
        setGenerateButtonState(false); // Hide spinner, restore text/icon
    }
}

async function fetchFileContents(files) {
    const contents = await Promise.all(files.map(async file => {
        try {
            let text = '';
            let path = file.path; // Already cleaned in utils.js

            if (file.urlType === 'zip') {
                const zipEntry = pathZipMap[path];
                if (zipEntry) {
                    text = await zipEntry.async('text');
                } else {
                    throw new Error(`Internal error: Zip entry not found`);
                }
            } else if (file.urlType === 'directory' && file.url) {
                const response = await fetch(file.url);
                if (!response.ok) {
                    throw new Error(`Failed to fetch local file (Status: ${response.status})`);
                }
                text = await response.text();
                // Consider revoking URL later if memory becomes an issue: URL.revokeObjectURL(file.url);
            } else {
                throw new Error(`Invalid file data`);
            }
            return { path: path, text: text };
        } catch (err) {
            console.error(`Error fetching content for ${file.path}:`, err);
            // Return placeholder for display in final output
            return { path: file.path, text: `### ERROR reading file: ${err.message} ###` };
        }
    }));
    return contents.filter(content => content !== null);
}

// --- UI Helpers ---

function showLoading(message = "Processing...") {
    loadingMessage.textContent = message;
    showElement(loadingIndicator, 'flex');
    // Disable inputs during loading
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

function displayError(message) {
    // Display error in the output textarea for visibility
    outputText.value = `Error:\n------\n${message}`;
    tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred.</span>';
    hideElement(copyButton);
    hideElement(downloadButton);
}

function resetUI() {
    // Clear inputs
    directoryPicker.value = '';
    zipPicker.value = '';
    inputMessageDiv.textContent = '';

    // Clear dynamic content areas
    directoryStructureDiv.innerHTML = '';
    extensionCheckboxesDiv.innerHTML = '';
    resetOutputArea();

    // Hide conditional UI elements
    hideElement(generateTextButton);
    hideElement(treeControlsDiv);
    hideElement(outputOptionsDiv);
    hideElement(copyButton);
    hideElement(downloadButton);
    hideElement(loadingIndicator); // Ensure loading is hidden

    // Reset state
    pathZipMap = {};
    setGenerateButtonState(false); // Ensure button is reset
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
        element.classList.remove('hidden'); // Tailwind compatibility
    }
}

function hideElement(element) {
    if (element) {
        element.style.display = 'none';
        element.classList.add('hidden'); // Tailwind compatibility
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
    lucide.createIcons(); // Re-render icons
}

function toggleSelectAllFiles(select) {
    const checkboxes = directoryStructureDiv.querySelectorAll('input.file-checkbox');
    let changed = false;
    checkboxes.forEach(cb => {
        if (cb.checked !== select) {
            cb.checked = select;
            cb.indeterminate = false; // Clear indeterminate state if set by select/deselect all
            // IMPORTANT: Dispatch change event for hierarchy updates
            cb.dispatchEvent(new Event('change', { bubbles: true }));
            changed = true;
        }
    });
    if (changed) {
        // Update extension filters if any file state changed
        // This is handled by the 'change' event dispatched above now.
        // updateAllExtensionCheckboxesStates(); // Might still be needed if events don't bubble correctly in rare cases
    }
}


// --- Clipboard & Download ---

function handleCopyText() {
    const textToCopy = outputText.value;
    if (!textToCopy.trim()) return;

    copyToClipboard(textToCopy)
        .then(() => showTemporaryFeedback(copyButton, '<i data-lucide="check" class="w-5 h-5 mr-2"></i> Copied!'))
        .catch(err => {
            alert('Failed to copy text. You may need to copy it manually.\nSee console for details.');
            console.error('Failed to copy text to clipboard: ', err);
        });
}

function handleDownloadText() {
    const textToDownload = outputText.value;
    if (!textToDownload.trim()) {
        displayError('No content to download. Please generate the text file first.');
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
        displayError('Could not initiate download.');
    }
}

// Utility for clipboard copy (with fallback)
function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).catch(err => {
            console.error('Clipboard API failed:', err);
            return fallbackCopyToClipboard(text); // Try fallback
        });
    } else {
        return fallbackCopyToClipboard(text);
    }
}

function fallbackCopyToClipboard(text) {
    return new Promise((resolve, reject) => {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        textArea.style.pointerEvents = 'none';
        document.body.appendChild(textArea);
        textArea.select();
        try {
            const success = document.execCommand('copy');
            document.body.removeChild(textArea);
            if (success) resolve();
            else reject(new Error('execCommand failed'));
        } catch (err) {
            document.body.removeChild(textArea);
            reject(err);
        }
    });
}

// Utility for button feedback
function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) {
    const originalHtml = buttonElement.innerHTML;
    buttonElement.innerHTML = messageHtml;
    lucide.createIcons(); // Re-render icon if needed
    buttonElement.disabled = true;
    setTimeout(() => {
        buttonElement.innerHTML = originalHtml;
        lucide.createIcons();
        buttonElement.disabled = false;
    }, duration);
}

// --- Gitignore Logic (Simplified) ---
function isIgnored(filePath, gitignoreRules) {
    const normalizedFilePath = filePath.replace(/\\/g, '/').replace(/^\//, '');
    // Check rules in reverse for precedence (last matching rule wins)
    // This doesn't handle negation correctly yet, complex logic needed.
    for (let i = gitignoreRules.length - 1; i >= 0; i--) {
        const rule = gitignoreRules[i];
        try {
            let isNegated = rule.startsWith('!');
            let pattern = isNegated ? rule.substring(1) : rule;
            pattern = pattern.replace(/\\/g, '/').replace(/^\/|\/$/g, ''); // Normalize rule

            if (!pattern) continue; // Skip empty rules

            // Basic conversion (needs improvement for full gitignore spec)
            let regexString = pattern
                .replace(/([$.+?^=!:${}()|\[\]\/\\])/g, '\\$1') // Escape regex chars
                .replace(/\*\*/g, '.*')   // Handle ** (simplified)
                .replace(/\*/g, '[^/]*') // Handle *
                .replace(/\?/g, '[^/]');  // Handle ?

            if (!pattern.includes('/')) {
                // If no slash, match filename anywhere
                regexString = `(^|/)${regexString}$`;
            } else {
                // If it contains slash, match from start potentially
                regexString = `^${regexString}$`;
            }


            const regex = new RegExp(regexString);
            if (regex.test(normalizedFilePath)) {
                return !isNegated; // If rule matches, return true (ignored) unless negated
            }
        } catch (error) {
            console.warn('Skipping invalid ignore rule:', rule, 'Error:', error);
        }
    }
    return false; // Not ignored by any rule
}