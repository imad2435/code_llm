/* eslint-disable no-undef */
// File: code_llm/js/handlers/inputHandlers.js
import { setState, cleanupObjectUrls, addObjectUrl, cleanupDroppedFileObjects, addDroppedFileObject } from '../state.js';
import * as ui from '../uiElements.js';
import { showLoading, updateLoadingMessage, hideLoading } from '../ui/loading.js';
import { filterAndDisplayTree } from '../core/filtering.js';
import { extractZipContents } from '../zip-utils.js';
import { displayError, resetUI } from '../ui/helpers.js';
import { readFileAsText } from '../core/fileProcessing.js';

export async function handleDirectorySelection(event) {
    const files = event.target.files;
    if (files.length === 0) return;

    showLoading("Reading directory structure...");
    ui.inputMessageDiv.textContent = 'Reading directory structure...';
    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    if (ui.zipPicker.value) {
        ui.zipPicker.value = ''; // Clear zip picker if directory is selected
        setState({ pathZipMap: {} });
    }

    let rawTree = [];
    const fileMap = new Map(); // Only used during processing, not stored in state
    updateLoadingMessage("Scanning directory files...");

    for (let file of files) {
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
        if (!cleanPath) continue; // Skip root folder entry if present

        const objectUrl = URL.createObjectURL(file);
        addObjectUrl(objectUrl); // Add to state for later cleanup
        rawTree.push({ path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size });
        fileMap.set(cleanPath, file); // Temporarily map path to file object
    }

    setState({ currentRawTree: rawTree });

    try {
        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree();
        ui.inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Failed to process directory:", error);
        displayError("Error processing directory.", error);
        filterAndDisplayTree(); // Still try to display whatever was processed
        ui.inputMessageDiv.textContent = 'Error processing directory.';
    } finally {
        hideLoading();
        fileMap.clear(); // Clean up temporary map
    }
}


export async function handleZipSelection(file) {
    if (!file) return;
    showLoading("Processing zip file...");
    ui.inputMessageDiv.textContent = 'Processing zip file...';

    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    if (ui.directoryPicker.value) ui.directoryPicker.value = ''; // Clear directory picker
    // Reset zip picker value only if the selected file is different from the current one
    if (ui.zipPicker.files.length > 0 && ui.zipPicker.files[0] !== file) {
        ui.zipPicker.value = '';
    }

    try {
        const { tree, pathZipMap: extractedPathZipMap } = await extractZipContents(file, updateLoadingMessage);
        setState({ pathZipMap: extractedPathZipMap, currentRawTree: tree });
        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree();
        ui.inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing zip file:", error);
        resetUI(); // Reset the whole UI on zip processing failure
        displayError(`Failed to process the zip file.`, error);
        ui.inputMessageDiv.textContent = 'Error processing zip.';
    } finally {
        hideLoading();
    }
}

// --- Drag and Drop ---

export function setupDragDropListeners() {
    ui.dropZone.addEventListener('dragenter', handleDragEnter, false);
    ui.dropZone.addEventListener('dragover', handleDragOver, false);
    ui.dropZone.addEventListener('dragleave', handleDragLeave, false);
    ui.dropZone.addEventListener('drop', handleDrop, false);
}

function handleDragEnter(e) {
    e.preventDefault();
    e.stopPropagation();
    ui.dropZone.classList.add('drag-over');
}

function handleDragOver(e) {
    e.preventDefault(); // Necessary to allow drop
    e.stopPropagation();
    ui.dropZone.classList.add('drag-over');
}

function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    // Check if the leave event is not triggered by entering a child element
    if ((e.relatedTarget && !ui.dropZone.contains(e.relatedTarget)) || !e.relatedTarget) {
        ui.dropZone.classList.remove('drag-over');
    }
}

async function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    ui.dropZone.classList.remove('drag-over');

    const items = e.dataTransfer.items;
    let droppedEntry = null;

    // Prefer webkitGetAsEntry for folder drops
    if (items?.length > 0 && items[0].webkitGetAsEntry) {
        droppedEntry = items[0].webkitGetAsEntry();
    }

    if (!droppedEntry) {
        // Fallback for files (especially zip) if webkitGetAsEntry isn't available or it's just a file drop
        const files = e.dataTransfer.files;
        if (files?.length > 0 && files[0].name.toLowerCase().endsWith('.zip')) {
            handleZipSelection(files[0]);
        } else {
            displayError('Invalid Drop: Please drop a single .zip file or a folder.');
        }
        return;
    }

    if (droppedEntry.isFile) {
        droppedEntry.file(file => {
            if (file.name.toLowerCase().endsWith('.zip')) {
                handleZipSelection(file);
            } else {
                displayError('Invalid Drop: Please drop a single .zip file or a folder.');
            }
        }, err => displayError("Error accessing dropped file.", err));
    } else if (droppedEntry.isDirectory) {
        handleDroppedDirectory(droppedEntry);
    } else {
        ui.inputMessageDiv.textContent = 'Dropped item is not a file or folder.';
    }
}


async function handleDroppedDirectory(directoryEntry) {
    showLoading("Scanning dropped folder...");
    ui.inputMessageDiv.textContent = 'Scanning folder...';

    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    if (ui.directoryPicker.value) ui.directoryPicker.value = '';
    if (ui.zipPicker.value) ui.zipPicker.value = '';
    setState({ pathZipMap: {}, currentRawTree: [] });

    let rawTree = [];
    try {
        await readDirectoryEntriesRecursive(directoryEntry, '', rawTree);
        setState({ currentRawTree: rawTree });
        updateLoadingMessage("Applying filters...");
        filterAndDisplayTree();
        ui.inputMessageDiv.textContent = '';
    } catch (error) {
        console.error("Error processing dropped directory:", error);
        displayError("Failed to read or process the dropped folder.", error);
        resetUI(); // Reset UI on major drop error
        ui.inputMessageDiv.textContent = 'Error processing folder.';
    } finally {
        hideLoading();
    }
}

async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree) {
    return new Promise(async (resolve, reject) => {
        const directoryReader = directoryEntry.createReader();
        let allEntries = [];

        const readBatch = () => {
            directoryReader.readEntries(async (entries) => {
                if (!entries.length) {
                    // Done reading this directory
                    try {
                        for (const entry of allEntries) {
                            updateLoadingMessage(`Scanning: ${entry.fullPath}`);
                            if (entry.isFile) {
                                await processDroppedFileEntry(entry, currentPath, tree);
                            } else if (entry.isDirectory) {
                                await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree);
                            }
                        }
                        resolve();
                    } catch (error) {
                        reject(error);
                    }
                } else {
                    // Read the next batch
                    allEntries = allEntries.concat(entries);
                    readBatch();
                }
            }, reject); // Handle readEntries error
        };

        readBatch(); // Start reading
    });
}

async function processDroppedFileEntry(fileEntry, currentPath, tree) {
    return new Promise((resolve, reject) => {
        fileEntry.file(file => {
            const cleanPath = `${currentPath}${file.name}`;
            addDroppedFileObject(cleanPath, file); // Store the File object
            tree.push({ path: cleanPath, type: 'blob', urlType: 'dropped', url: null, size: file.size });
            resolve();
        }, reject); // Handle file() error
    });
}