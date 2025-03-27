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
    // Check if the ignore library loaded
    if (typeof ignore === 'undefined') {
        console.error("Error: 'ignore' library not loaded. Gitignore filtering will not work. Ensure ignore/index.min.js is included before this script.");
        displayError("Initialization Error: Could not load the file filtering library ('ignore'). Please check the browser console.");
    }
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
        // User might have cancelled selection, don't reset aggressively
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
    const fileMap = new Map(); // Used to access File objects for reading .gitignore

    for (let file of files) {
        // Normalize path, remove leading slash if present
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;

        if (!cleanPath) continue; // Skip potentially invalid entries (e.g., root folder itself)

        tree.push({
            path: cleanPath,
            type: 'blob',
            urlType: 'directory',
            url: URL.createObjectURL(file), // Use object URL for local file access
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
                        // Determine the base path for rules within this gitignore
                        const gitignorePath = cleanPath.includes('/') ? cleanPath.substring(0, cleanPath.lastIndexOf('/')) : '';
                        lines.forEach(line => {
                            line = line.trim();
                            // Add rule if it's not empty and not a comment
                            if (line && !line.startsWith('#')) {
                                // Prepend the directory path if the rule is relative within a subdirectory's .gitignore
                                gitignoreContent.push(gitignorePath ? `${gitignorePath}/${line}` : line);
                            }
                        });
                        resolve();
                    } catch (readError) {
                        // Reject if there's an error processing the content
                        reject(new Error(`Error processing content of ${cleanPath}: ${readError.message}`));
                    }
                };
                // Handle file reading errors
                gitignoreReader.onerror = (e) => reject(new Error(`Error reading file ${cleanPath}: ${e.target.error}`));
                // Read the file as text
                gitignoreReader.readAsText(file);
            });
            gitignorePromises.push(promise);
        }
    }

    try {
        // Wait for all gitignore files to be read and processed
        await Promise.all(gitignorePromises);
        filterAndDisplayTree(tree, gitignoreContent);
        inputMessageDiv.textContent = ''; // Clear message on success
    } catch (error) {
        console.error("Failed to process gitignore files:", error);
        // Display user-friendly message first, then pass the error for details
        displayError("Error processing one or more .gitignore files. Some ignore rules may not be applied correctly.", error);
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
        // User might have cancelled selection
        return;
    }

    showLoading("Extracting zip file...");
    inputMessageDiv.textContent = 'Processing zip file...';

    // Clear the directory picker if zip is selected
    if (directoryPicker.value) {
        directoryPicker.value = '';
        // TODO: Consider revoking old object URLs from directory selection if memory becomes an issue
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
        // Pass a user-friendly message and the specific error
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
    if (typeof ignore === 'undefined') {
        // Fallback: If library failed to load, skip filtering but warn
        console.warn("'ignore' library not available, skipping .gitignore filtering.");
        filteredTree = tree.filter(file => file.type === 'blob'); // Basic type filter only
        displayError("Warning: File filtering library failed to load. .gitignore rules were not applied.", null); // Show non-blocking warning
    } else {
        // Use the 'ignore' library for filtering
        try {
            const ig = ignore().add(gitignoreContent); // Create instance and add rules
            filteredTree = tree.filter(file => {
                // Normalize path for matching (remove leading '/')
                const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
                // Check if the path is ignored by the rules
                return file.type === 'blob' && !ig.ignores(normalizedPath);
            });
        } catch (libError) {
            console.error("Error using the 'ignore' library:", libError);
            displayError("An error occurred while applying .gitignore rules.", libError);
            filteredTree = tree.filter(file => file.type === 'blob'); // Fallback to basic filtering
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
            // Use displayError for consistent handling
            displayError('No files selected. Please check the boxes next to the files you want to include.');
            setGenerateButtonState(false); // Reset button state
            return; // Stop processing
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

        // Show action buttons only if output is generated successfully (not an error message)
        if (formattedText && !outputText.value.startsWith("Error:")) {
            showElement(copyButton, 'flex');
            showElement(downloadButton, 'flex');
        }

    } catch (error) {
        console.error("Error generating text file:", error);
        // Pass a general user message and the error object
        displayError("An error occurred while generating the text file. Please check file selections and accessibility.", error);
    } finally {
        setGenerateButtonState(false); // Hide spinner, restore text/icon
    }
}

async function fetchFileContents(files) {
    const contents = await Promise.all(files.map(async file => {
        try {
            let text = '';
            let path = file.path; // Assumed to be clean from previous steps

            if (file.urlType === 'zip') {
                const zipEntry = pathZipMap[path];
                if (zipEntry) {
                    text = await zipEntry.async('text');
                } else {
                    // This indicates an internal logic error
                    throw new Error(`Internal error: Zip entry not found for path "${path}"`);
                }
            } else if (file.urlType === 'directory' && file.url) {
                const response = await fetch(file.url);
                if (!response.ok) {
                    // Provide more context in the error
                    throw new Error(`HTTP error ${response.status} fetching local file "${path}"`);
                }
                text = await response.text();
                // Optimization: Revoke object URL after fetching to free memory,
                // but only if we are sure it won't be needed again without re-selection.
                // URL.revokeObjectURL(file.url); // Uncomment cautiously
            } else {
                throw new Error(`Invalid file data or configuration for path "${path}"`);
            }
            // Basic check for binary-like content (heuristic)
            // Allow some non-ASCII, but fail if too many control chars or null bytes
            if (/[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text) || text.includes('\uFFFD')) {
                console.warn(`File "${path}" appears to be binary or has encoding issues. Skipping content.`);
                return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###` };
            }

            return { path: path, text: text };
        } catch (err) {
            console.error(`Error fetching content for ${file.path}:`, err);
            // Return placeholder with error message for this specific file
            return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###` };
        }
    }));
    // Filter out nulls/undefined just in case, though the catch should prevent them
    return contents.filter(content => content != null);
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

/**
 * Displays an error message to the user in the output area.
 * @param {string} userMessage - A user-friendly message describing the error.
 * @param {Error|null} [error=null] - The original error object (optional) for technical details.
 */
function displayError(userMessage, error = null) {
    let fullMessage = `Error:\n------\n${userMessage}`;

    if (error && error.message) {
        // Append a concise version of the technical details
        fullMessage += `\n\nDetails: ${error.message}`;
        // Log the full error to the console for debugging
        console.error("An error occurred:", error);
    } else if (error) {
        // Log if error object exists but has no message
        console.error("An error occurred:", error);
    }

    // Display error in the output textarea for visibility
    outputText.value = fullMessage;
    tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred. See details above.</span>';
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
    // Consider revoking all existing object URLs if directory input was used previously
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
    // Event bubbling should handle extension updates if 'changed' is true
}


// --- Clipboard & Download ---

function handleCopyText() {
    const textToCopy = outputText.value;
    // Avoid copying if it's an error message or empty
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
    // Avoid downloading if it's an error message or empty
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

// Utility for clipboard copy (with fallback)
function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        // Use Clipboard API if available and secure
        return navigator.clipboard.writeText(text).catch(err => {
            console.warn('Clipboard API failed, attempting fallback:', err);
            return fallbackCopyToClipboard(text); // Try fallback
        });
    } else {
        // Use fallback for insecure contexts or older browsers
        console.warn('Clipboard API not available (context insecure or browser unsupported), using fallback.');
        return fallbackCopyToClipboard(text);
    }
}

function fallbackCopyToClipboard(text) {
    return new Promise((resolve, reject) => {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        // Styling to make it invisible and out of the way
        textArea.style.position = 'fixed';
        textArea.style.top = '-9999px';
        textArea.style.left = '-9999px';
        textArea.style.opacity = '0';
        textArea.style.pointerEvents = 'none';

        document.body.appendChild(textArea);
        textArea.focus(); // Focus element for execCommand
        textArea.select(); // Select text

        try {
            const success = document.execCommand('copy');
            document.body.removeChild(textArea); // Clean up element
            if (success) {
                resolve();
            } else {
                reject(new Error('document.execCommand("copy") failed'));
            }
        } catch (err) {
            document.body.removeChild(textArea); // Clean up element on error
            reject(err);
        }
    });
}

// Utility for button feedback
function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) {
    const originalHtml = buttonElement.innerHTML;
    const originalDisabled = buttonElement.disabled; // Store original disabled state
    buttonElement.innerHTML = messageHtml;
    lucide.createIcons(); // Re-render icon if needed
    buttonElement.disabled = true;
    setTimeout(() => {
        buttonElement.innerHTML = originalHtml;
        lucide.createIcons();
        buttonElement.disabled = originalDisabled; // Restore original disabled state
    }, duration);
}

// --- Gitignore Logic ---
// NO LONGER NEEDED - The custom isIgnored function has been removed.
// The 'ignore' library is now used in filterAndDisplayTree.