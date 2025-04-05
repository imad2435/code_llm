/* eslint-disable no-undef */
// File: code_llm/js/handlers/inputHandlers.js - FINAL using reFilterCurrentTree

import { setState, getState, cleanupObjectUrls, addObjectUrl, cleanupDroppedFileObjects, addDroppedFileObject } from '../state.js';
import * as ui from '../uiElements.js';
import { showLoading, updateLoadingMessage, hideLoading, showAppUI } from '../ui/loading.js';
import { reFilterCurrentTree } from '../core/filtering.js'; // Import the EXPORTED function
import { extractZipContents } from '../zip-utils.js';
import { displayError, resetUI, resetOutputArea } from '../ui/helpers.js';
import { readFileAsText } from '../core/fileProcessing.js';

// Function to be called after files are selected/dropped and initial processing begins
function onFilesSelected() {
    showLoading("Processing input..."); // Initial loading message
    resetOutputArea(); // Clear previous output
    showAppUI();       // Reveal the main application panes
    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    // Reset input elements visually if needed (though they are hidden)
    if (ui.directoryPicker) ui.directoryPicker.value = '';
    if (ui.zipPicker) ui.zipPicker.value = '';
    setState({ pathZipMap: {} }); // Clear zip map if new input occurs
}

/**
 * Handles the selection of a directory via the input element.
 * @param {Event} event - The change event from the directory picker.
 */
export async function handleDirectorySelection(event) {
    console.log("[InputHandler] handleDirectorySelection triggered.");
    console.log("[InputHandler] Event target:", event.target);
    const fileList = event.target.files; // Get the FileList
    // console.log("[InputHandler] Target files object:", fileList); // Can be very verbose

    const initialFileCount = fileList ? fileList.length : 0;
    console.log(`[InputHandler] Initial fileList.length: ${initialFileCount}`);

    if (!fileList || initialFileCount === 0) {
        console.warn("[InputHandler] No files found on event target. Aborting.");
        hideLoading();
        if (event.target) event.target.value = '';
        return;
    }

    // Convert FileList to a standard Array immediately to avoid potential issues
    const filesArray = [];
    console.log("[InputHandler] Converting FileList to standard Array...");
    try {
        for (let i = 0; i < initialFileCount; i++) {
            filesArray.push(fileList[i]); // Add each File object to the new array
        }
        console.log(`[InputHandler] Converted to filesArray with length: ${filesArray.length}`);
    } catch (e) {
        console.error("[InputHandler] Error converting FileList to Array:", e);
        displayError("Failed to read file list from directory input.");
        hideLoading();
        if (event.target) event.target.value = '';
        return;
    }

    // Show UI and loading indicator AFTER file list is secured
    onFilesSelected();

    let rawTree = [];
    const fileMap = new Map(); // Keep file map locally if needed

    try {
        updateLoadingMessage("Scanning directory files...");
        await new Promise(resolve => setTimeout(resolve, 50)); // Allow UI update

        console.log(`[InputHandler] Starting file processing loop for ${filesArray.length} files (from array)...`);
        for (let file of filesArray) { // Iterate the standard array
            // console.log(`[InputHandler] Processing File from Array: ${file.name}, Size: ${file.size}, Type: ${file.type}, Path: ${file.webkitRelativePath}`); // Verbose log
            if (file.size === 0 && file.type === "") {
                // console.log(`[InputHandler] Skipping zero-byte file: ${file.webkitRelativePath}`);
                continue;
            }
            const relativePath = file.webkitRelativePath;
            if (!relativePath) {
                console.warn(`[InputHandler] Skipping file with no relative path: ${file.name}`);
                continue;
            }
            const normalizedPath = relativePath.replace(/\\/g, '/');
            const cleanPath = normalizedPath.startsWith('/') ? normalizedPath.slice(1) : normalizedPath;
            if (!cleanPath) {
                console.warn(`[InputHandler] Skipping file with empty clean path: ${file.name}, Original Path: ${relativePath}`);
                continue;
            }
            // console.log(`[InputHandler] Adding clean path: ${cleanPath}`); // Verbose log

            const objectUrl = URL.createObjectURL(file);
            addObjectUrl(objectUrl);
            rawTree.push({ path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size });
        }

        console.log(`[InputHandler] POST-LOOP rawTree.length: ${rawTree.length}`);
        // console.log('[InputHandler] First 5 items:', JSON.stringify(rawTree.slice(0, 5), null, 2)); // Verbose log

        if (rawTree.length === 0 && initialFileCount > 0) {
            console.error("[InputHandler] CRITICAL: filesArray loop finished but rawTree is empty. Check loop logic/filtering.");
            displayError("Failed to process directory contents after reading file list.");
            hideLoading();
            return;
        }

        setState({ currentRawTree: rawTree });
        console.log("[InputHandler] State updated with rawTree. Current state items:", getState().currentRawTree.length);

        updateLoadingMessage("Applying filters and building tree...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log("[InputHandler] Calling reFilterCurrentTree..."); // Log the correct function call
        reFilterCurrentTree(); // Call the exported function that handles state preservation

    } catch (error) {
        console.error("Failed to process directory:", error);
        displayError(`Error processing directory: ${error.message}`, error);
    } finally {
        hideLoading();
        fileMap.clear(); // Clear local map if used
        if (ui.directoryPicker) ui.directoryPicker.value = ''; // Clear input value
    }
}

/**
 * Handles the selection of a zip file via the input element.
 * @param {File} file - The selected zip file object.
 */
export async function handleZipSelection(file) {
    if (!file) {
        hideLoading();
        return;
    }

    onFilesSelected(); // Show UI and loading indicator

    try {
        updateLoadingMessage("Extracting zip archive...");
        await new Promise(resolve => setTimeout(resolve, 50));

        const { tree, pathZipMap: extractedPathZipMap } = await extractZipContents(file, updateLoadingMessage);

        if (!tree || tree.length === 0) {
            throw new Error("Zip file appears to be empty or contains no valid file entries.");
        }

        setState({ pathZipMap: extractedPathZipMap, currentRawTree: tree });
        console.log("[InputHandler] State updated from Zip. Current state items:", getState().currentRawTree.length);

        updateLoadingMessage("Applying filters and building tree...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log("[InputHandler] Calling reFilterCurrentTree for Zip...");
        reFilterCurrentTree(); // Call the exported function

    } catch (error) {
        console.error("Error processing zip file:", error);
        displayError(`Failed to process zip: ${error.message}`, error);
    } finally {
        hideLoading();
        if (ui.zipPicker) ui.zipPicker.value = ''; // Clear input value
    }
}

// --- Drag and Drop ---

/**
 * Sets up drag and drop event listeners on the input portal.
 */
export function setupDragDropListeners() {
    if (ui.inputPortal) {
        ui.inputPortal.addEventListener('dragenter', handleDragEnter, false);
        ui.inputPortal.addEventListener('dragover', handleDragOver, false);
        ui.inputPortal.addEventListener('dragleave', handleDragLeave, false);
        ui.inputPortal.addEventListener('drop', handleDrop, false);

        const clickTarget = ui.inputPortal.querySelector('#clickToSelect') || ui.inputPortal;
        clickTarget.addEventListener('click', (e) => {
            e.stopPropagation();
            if (ui.directoryPicker) { ui.directoryPicker.click(); }
            else { console.error("Directory picker input not found for click trigger."); }
        });
    } else {
        console.error("Input Portal element not found, cannot attach drag/drop listeners.");
    }
    // Prevent default browser drag behavior for the whole window
    window.addEventListener("dragover", function (e) { e.preventDefault(); }, false);
    window.addEventListener("drop", function (e) { e.preventDefault(); }, false);
}

// Internal Drag/Drop Event Handlers
function handleDragEnter(e) {
    e.preventDefault(); e.stopPropagation();
    if (ui.inputPortal) { ui.inputPortal.classList.add('dragging-over'); ui.inputPortal.style.boxShadow = '0 0 35px rgba(0,0,0,0.4), 0 0 70px var(--accent-glow)'; }
}
function handleDragOver(e) {
    e.preventDefault(); e.stopPropagation();
    if (ui.inputPortal) { ui.inputPortal.classList.add('dragging-over'); }
    e.dataTransfer.dropEffect = 'copy';
}
function handleDragLeave(e) {
    e.preventDefault(); e.stopPropagation();
    const portal = ui.inputPortal;
    if (portal && ((e.relatedTarget && !portal.contains(e.relatedTarget)) || !e.relatedTarget)) {
        portal.classList.remove('dragging-over');
        portal.style.boxShadow = '0 0 20px rgba(0,0,0,0.2), 0 0 40px var(--accent-glow)';
    }
}
async function handleDrop(e) {
    e.preventDefault(); e.stopPropagation();
    if (ui.inputPortal) {
        ui.inputPortal.classList.remove('dragging-over');
        ui.inputPortal.style.boxShadow = '0 0 20px rgba(0,0,0,0.2), 0 0 40px var(--accent-glow)';
    }

    const items = e.dataTransfer.items;
    let droppedEntry = null;

    if (items?.length > 0 && items[0].webkitGetAsEntry) {
        console.log("[InputHandler] Drop detected: Using webkitGetAsEntry.");
        droppedEntry = items[0].webkitGetAsEntry();
    } else if (e.dataTransfer.files?.length > 0) {
        console.log("[InputHandler] Drop detected: Using dataTransfer.files fallback.");
        const file = e.dataTransfer.files[0];
        if (file && file.name.toLowerCase().endsWith('.zip')) {
            console.log("[InputHandler] Dropped item is a zip file.");
            handleZipSelection(file); // Delegate to zip handler
        } else {
            console.warn("[InputHandler] Dropped item is not a folder or zip file (via files fallback).");
            displayError('Invalid Drop: Please drop a single .zip file or a folder.');
            hideLoading();
        }
        return;
    }

    if (!droppedEntry) {
        console.warn("[InputHandler] Could not determine dropped item type.");
        displayError('Could not process dropped item. Please drop a folder or a .zip file.');
        hideLoading();
        return;
    }

    if (droppedEntry.isFile) {
        console.log("[InputHandler] Dropped item is a file (via entry).");
        droppedEntry.file(file => {
            if (file.name.toLowerCase().endsWith('.zip')) {
                console.log("[InputHandler] Dropped file is a zip file.");
                handleZipSelection(file); // Delegate to zip handler
            } else {
                console.warn("[InputHandler] Dropped file is not a zip file.");
                displayError('Invalid Drop: Please drop a single .zip file or a folder.');
                hideLoading();
            }
        }, err => {
            console.error("[InputHandler] Error accessing dropped file entry:", err);
            displayError("Error accessing dropped file.", err);
            hideLoading();
        });
    } else if (droppedEntry.isDirectory) {
        console.log("[InputHandler] Dropped item is a directory (via entry).");
        handleDroppedDirectory(droppedEntry); // Delegate to directory handler
    } else {
        console.warn("[InputHandler] Dropped item is neither file nor directory.");
        displayError('Dropped item is not a file or folder.');
        hideLoading();
    }
}

/**
 * Handles processing a dropped directory entry.
 * @param {FileSystemDirectoryEntry} directoryEntry - The dropped directory entry.
 */
async function handleDroppedDirectory(directoryEntry) {
    onFilesSelected(); // Show UI and loading indicator

    let rawTree = [];
    try {
        updateLoadingMessage("Scanning dropped folder...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log(`[InputHandler] Reading directory: ${directoryEntry.name}`);
        await readDirectoryEntriesRecursive(directoryEntry, '', rawTree, updateLoadingMessage);

        if (rawTree.length === 0) {
            console.warn("[InputHandler] Dropped folder processing resulted in an empty rawTree.");
            throw new Error("Dropped folder appears to be empty or contains no readable files.");
        }
        console.log(`[InputHandler] Dropped directory processed. Raw tree items: ${rawTree.length}`);

        setState({ currentRawTree: rawTree }); // Ensure state is set
        console.log("[InputHandler] State updated from Drop. Current state items:", getState().currentRawTree.length);

        updateLoadingMessage("Applying filters and building tree...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log("[InputHandler] Calling reFilterCurrentTree for Drop...");
        reFilterCurrentTree(); // Call the exported function

    } catch (error) {
        console.error("Error processing dropped directory:", error);
        displayError(`Failed to read dropped folder: ${error.message}`, error);
    } finally {
        hideLoading();
    }
}

/**
 * Recursively reads entries from a directory.
 * @param {FileSystemDirectoryEntry} directoryEntry - The directory entry to read.
 * @param {string} currentPath - The path accumulated so far.
 * @param {Array} tree - The array to push file/folder objects into.
 * @param {Function} updateLoadingCallback - Function to update loading messages.
 */
async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree, updateLoadingCallback) {
    // console.log(`[InputHandler] Reading entries for: ${currentPath}${directoryEntry.name}`); // Verbose log
    return new Promise(async (resolve, reject) => {
        const directoryReader = directoryEntry.createReader();
        let allEntries = [];
        let attempts = 0; // Safety counter

        const readBatch = () => {
            attempts++;
            if (attempts > 1000) { // Limit recursion depth/batches
                console.error(`[InputHandler] Exceeded read attempts for directory: ${directoryEntry.fullPath}. Aborting.`);
                reject(new Error(`Exceeded read attempts for directory ${directoryEntry.name}. Possible issue with directory structure or permissions.`));
                return;
            }

            directoryReader.readEntries(async (entries) => {
                // console.log(`[InputHandler] Read ${entries.length} entries in batch for: ${currentPath}${directoryEntry.name}`); // Verbose log
                if (!entries.length) {
                    // Done reading this directory
                    // console.log(`[InputHandler] Finished reading directory: ${currentPath}${directoryEntry.name}. Processing ${allEntries.length} found entries.`); // Verbose log
                    try {
                        allEntries.sort((a, b) => { // Sort entries consistently
                            if (a.isDirectory && !b.isDirectory) return -1;
                            if (!a.isDirectory && b.isDirectory) return 1;
                            return a.name.localeCompare(b.name);
                        });

                        for (const entry of allEntries) {
                            // Optional: Update loading message less frequently
                            // if (tree.length % 100 === 0) {
                            //     updateLoadingCallback(`Scanning: ${entry.name}`);
                            //     await new Promise(res => setTimeout(res, 1));
                            // }

                            if (entry.isFile) {
                                await processDroppedFileEntry(entry, currentPath, tree);
                            } else if (entry.isDirectory) {
                                if (entry.name === '.' || entry.name === '..') continue; // Skip system dirs
                                await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree, updateLoadingCallback);
                            }
                        }
                        resolve(); // Finished processing this level
                    } catch (error) {
                        console.error(`[InputHandler] Error processing entries for ${directoryEntry.fullPath}:`, error);
                        reject(error);
                    }
                } else {
                    // Read the next batch
                    allEntries = allEntries.concat(entries);
                    readBatch(); // Read more entries
                }
            }, (err) => {
                console.error(`[InputHandler] Error calling readEntries for ${directoryEntry.fullPath}:`, err);
                reject(new Error(`Error reading directory ${directoryEntry.name}. Permissions? ${err.message}`));
            });
        };
        readBatch(); // Start reading batches
    });
}

/**
 * Processes a single dropped file entry.
 * @param {FileSystemFileEntry} fileEntry - The file entry to process.
 * @param {string} currentPath - The path accumulated so far.
 * @param {Array} tree - The array to push file objects into.
 */
async function processDroppedFileEntry(fileEntry, currentPath, tree) {
    return new Promise((resolve, reject) => {
        fileEntry.file(file => {
            if (file.size === 0 && file.type === "") {
                // console.log(`[InputHandler] Skipping zero-byte placeholder file via drop: ${currentPath}${file.name}`); // Verbose log
                resolve();
                return;
            }
            const cleanPath = `${currentPath}${file.name}`;
            // console.log(`[InputHandler] Adding dropped file: ${cleanPath} (Size: ${file.size})`); // Verbose log
            addDroppedFileObject(cleanPath, file); // Store File object
            tree.push({ path: cleanPath, type: 'blob', urlType: 'dropped', url: null, size: file.size });
            resolve();
        }, (err) => {
            console.error(`[InputHandler] Error accessing file ${fileEntry.fullPath} via drop:`, err);
            console.warn(`[InputHandler] Skipping dropped file due to error: ${currentPath}${fileEntry.name}`);
            resolve(); // Resolve to continue processing other files
        });
    });
}