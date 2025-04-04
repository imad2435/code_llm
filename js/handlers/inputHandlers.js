/* eslint-disable no-undef */
// File: code_llm/js/handlers/inputHandlers.js - UPDATED with full code & debugging logs

import { setState, getState, cleanupObjectUrls, addObjectUrl, cleanupDroppedFileObjects, addDroppedFileObject } from '../state.js';
import * as ui from '../uiElements.js';
import { showLoading, updateLoadingMessage, hideLoading, showAppUI } from '../ui/loading.js';
import { filterAndDisplayTree } from '../core/filtering.js';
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

export async function handleDirectorySelection(event) {
    console.log("[InputHandler] handleDirectorySelection triggered.");
    console.log("[InputHandler] Event target:", event.target);
    const fileList = event.target.files; // Get the FileList
    console.log("[InputHandler] Target files object:", fileList);

    const initialFileCount = fileList ? fileList.length : 0;
    console.log(`[InputHandler] Initial fileList.length: ${initialFileCount}`);

    if (!fileList || initialFileCount === 0) {
        console.warn("[InputHandler] No files found on event target. Aborting.");
        hideLoading();
        if (event.target) event.target.value = '';
        return;
    }

    // --- !!! KEY CHANGE: Convert FileList to a standard Array immediately !!! ---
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
    // --- End Key Change ---

    // --- Call onFilesSelected AFTER file list is secured ---
    onFilesSelected();

    let rawTree = [];
    const fileMap = new Map();

    try {
        updateLoadingMessage("Scanning directory files...");
        await new Promise(resolve => setTimeout(resolve, 50));

        // --- Now iterate over the standard 'filesArray' ---
        console.log(`[InputHandler] Starting file processing loop for ${filesArray.length} files (from array)...`);

        for (let file of filesArray) { // Iterate the standard array
            // --- Detailed logging inside the loop (should work now) ---
            console.log(`[InputHandler] Processing File from Array: ${file.name}, Size: ${file.size}, Type: ${file.type}, Path: ${file.webkitRelativePath}`);
            if (file.size === 0 && file.type === "") {
                console.log(`[InputHandler] Skipping zero-byte file: ${file.webkitRelativePath}`);
                continue;
            }
            // ... (rest of loop logic using 'file.webkitRelativePath' etc.) ...
            const relativePath = file.webkitRelativePath;
            if (!relativePath) { /* ... skip ... */ continue; }
            const normalizedPath = relativePath.replace(/\\/g, '/');
            const cleanPath = normalizedPath.startsWith('/') ? normalizedPath.slice(1) : normalizedPath;
            if (!cleanPath) { /* ... skip ... */ continue; }
            console.log(`[InputHandler] Adding clean path: ${cleanPath}`);

            const objectUrl = URL.createObjectURL(file);
            addObjectUrl(objectUrl);
            rawTree.push({ path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size });
        }
        // --- End file processing loop ---

        console.log(`[InputHandler] POST-LOOP rawTree.length: ${rawTree.length}`);

        console.log(`[InputHandler] Raw tree generated with ${rawTree.length} items.`);
        console.log('[InputHandler] First 5 items:', JSON.stringify(rawTree.slice(0, 5), null, 2));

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

        console.log("[InputHandler] Calling filterAndDisplayTree...");
        filterAndDisplayTree();

    } catch (error) {
        console.error("Failed to process directory:", error);
        displayError(`Error processing directory: ${error.message}`, error);
    } finally {
        hideLoading();
        fileMap.clear();
        if (ui.directoryPicker) ui.directoryPicker.value = ''; // Clear input value
    }
}


export async function handleZipSelection(file) {
    if (!file) {
        hideLoading();
        return;
    }

    onFilesSelected();

    try {
        updateLoadingMessage("Extracting zip archive...");
        await new Promise(resolve => setTimeout(resolve, 50));

        const { tree, pathZipMap: extractedPathZipMap } = await extractZipContents(file, updateLoadingMessage);

        if (!tree || tree.length === 0) { // Added !tree check
            throw new Error("Zip file appears to be empty or contains no valid file entries.");
        }

        setState({ pathZipMap: extractedPathZipMap, currentRawTree: tree });
        console.log("[InputHandler] State updated from Zip. Current state items:", getState().currentRawTree.length);


        updateLoadingMessage("Applying filters and building tree...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log("[InputHandler] Calling filterAndDisplayTree for Zip...");
        filterAndDisplayTree();

    } catch (error) {
        console.error("Error processing zip file:", error);
        // Reset the whole UI on zip processing failure might be too drastic,
        // maybe just show error in output? User decision.
        // resetUI();
        displayError(`Failed to process zip: ${error.message}`, error);
    } finally {
        hideLoading();
        // Clear the file input value
        if (ui.zipPicker) ui.zipPicker.value = '';
    }
}

// --- Drag and Drop ---

export function setupDragDropListeners() {
    // Attach listeners to the Input Portal now
    if (ui.inputPortal) {
        ui.inputPortal.addEventListener('dragenter', handleDragEnter, false);
        ui.inputPortal.addEventListener('dragover', handleDragOver, false);
        ui.inputPortal.addEventListener('dragleave', handleDragLeave, false);
        ui.inputPortal.addEventListener('drop', handleDrop, false);

        // Also handle clicks on the portal text/icon
        const clickTarget = ui.inputPortal.querySelector('#clickToSelect') || ui.inputPortal;
        clickTarget.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent triggering dropzone click if text is clicked
            if (ui.directoryPicker) {
                ui.directoryPicker.click(); // Default to directory picker on click
            } else {
                console.error("Directory picker input not found for click trigger.");
            }
        });
        // Optional: Add specific trigger for Zip maybe? For now, click = directory.

    } else {
        console.error("Input Portal element not found, cannot attach drag/drop listeners.");
    }
    // Prevent default browser drag behavior for the whole window
    window.addEventListener("dragover", function (e) { e.preventDefault(); }, false);
    window.addEventListener("drop", function (e) { e.preventDefault(); }, false);
}

function handleDragEnter(e) {
    e.preventDefault();
    e.stopPropagation();
    if (ui.inputPortal) {
        ui.inputPortal.classList.add('dragging-over'); // Add visual cue if needed
        // Example: ui.inputPortal.style.transform = 'scale(1.05)';
        ui.inputPortal.style.boxShadow = '0 0 35px rgba(0,0,0,0.4), 0 0 70px var(--accent-glow)';
    }
}

function handleDragOver(e) {
    e.preventDefault(); // Necessary to allow drop
    e.stopPropagation();
    if (ui.inputPortal) {
        ui.inputPortal.classList.add('dragging-over');
    }
    e.dataTransfer.dropEffect = 'copy'; // Indicate copying files
}

function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    // Check if the leave event is not triggered by entering a child element (like the text)
    const portal = ui.inputPortal;
    if (portal && ((e.relatedTarget && !portal.contains(e.relatedTarget)) || !e.relatedTarget)) {
        portal.classList.remove('dragging-over');
        // Example: portal.style.transform = 'scale(1)';
        portal.style.boxShadow = '0 0 20px rgba(0,0,0,0.2), 0 0 40px var(--accent-glow)'; // Reset shadow
    }
}

async function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    if (ui.inputPortal) {
        ui.inputPortal.classList.remove('dragging-over');
        // Example: ui.inputPortal.style.transform = 'scale(1)';
        ui.inputPortal.style.boxShadow = '0 0 20px rgba(0,0,0,0.2), 0 0 40px var(--accent-glow)';
    }


    const items = e.dataTransfer.items;
    let droppedEntry = null;

    // Prioritize webkitGetAsEntry for folder drops
    if (items?.length > 0 && items[0].webkitGetAsEntry) {
        console.log("[InputHandler] Drop detected: Using webkitGetAsEntry.");
        droppedEntry = items[0].webkitGetAsEntry();
    } else if (e.dataTransfer.files?.length > 0) {
        // Fallback for files or if webkitGetAsEntry is not available
        console.log("[InputHandler] Drop detected: Using dataTransfer.files fallback.");
        const file = e.dataTransfer.files[0];
        if (file && file.name.toLowerCase().endsWith('.zip')) {
            console.log("[InputHandler] Dropped item is a zip file.");
            handleZipSelection(file);
        } else {
            console.warn("[InputHandler] Dropped item is not a folder or zip file (via files fallback).");
            displayError('Invalid Drop: Please drop a single .zip file or a folder.');
            hideLoading(); // Ensure loading is hidden
        }
        return; // Exit after handling file drop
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
                handleZipSelection(file);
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
        handleDroppedDirectory(droppedEntry);
    } else {
        console.warn("[InputHandler] Dropped item is neither file nor directory.");
        displayError('Dropped item is not a file or folder.');
        hideLoading();
    }
}


async function handleDroppedDirectory(directoryEntry) {
    onFilesSelected(); // Show app UI and loading

    let rawTree = [];
    try {
        updateLoadingMessage("Scanning dropped folder...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log(`[InputHandler] Reading directory: ${directoryEntry.name}`);
        await readDirectoryEntriesRecursive(directoryEntry, '', rawTree, updateLoadingMessage);

        if (rawTree.length === 0) {
            // Check if the root directory itself might have been empty
            console.warn("[InputHandler] Dropped folder processing resulted in an empty rawTree.");
            throw new Error("Dropped folder appears to be empty or contains no readable files.");
        }
        console.log(`[InputHandler] Dropped directory processed. Raw tree items: ${rawTree.length}`);

        // Ensure setState is available (imported at top)
        setState({ currentRawTree: rawTree });
        console.log("[InputHandler] State updated from Drop. Current state items:", getState().currentRawTree.length);


        updateLoadingMessage("Applying filters and building tree...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log("[InputHandler] Calling filterAndDisplayTree for Drop...");
        filterAndDisplayTree();

    } catch (error) {
        console.error("Error processing dropped directory:", error);
        displayError(`Failed to read dropped folder: ${error.message}`, error);
        // Optionally reset UI on major drop error
        // resetUI();
    } finally {
        hideLoading();
    }
}

// Modified to include updateLoadingMessage callback
async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree, updateLoadingCallback) {
    console.log(`[InputHandler] Reading entries for: ${currentPath}${directoryEntry.name}`);
    return new Promise(async (resolve, reject) => {
        const directoryReader = directoryEntry.createReader();
        let allEntries = [];
        let attempts = 0; // Add attempt counter for safety

        const readBatch = () => {
            attempts++;
            if (attempts > 1000) { // Safety break for potential infinite loops
                console.error(`[InputHandler] Exceeded read attempts for directory: ${directoryEntry.fullPath}. Aborting.`);
                reject(new Error(`Exceeded read attempts for directory ${directoryEntry.name}. Possible issue with directory structure or permissions.`));
                return;
            }

            directoryReader.readEntries(async (entries) => {
                console.log(`[InputHandler] Read ${entries.length} entries in batch for: ${currentPath}${directoryEntry.name}`);
                if (!entries.length) {
                    // Done reading this directory
                    console.log(`[InputHandler] Finished reading directory: ${currentPath}${directoryEntry.name}. Processing ${allEntries.length} found entries.`);
                    try {
                        // Sort entries - directories first, then alphabetically
                        allEntries.sort((a, b) => {
                            if (a.isDirectory && !b.isDirectory) return -1;
                            if (!a.isDirectory && b.isDirectory) return 1;
                            return a.name.localeCompare(b.name);
                        });

                        for (const entry of allEntries) {
                            // Use a more concise loading message for deeper scans
                            const displayPath = `${currentPath}${entry.name}`;
                            // Limit frequency of message updates for performance
                            // if (tree.length % 50 === 0) { // Example: Update every 50 files/folders processed
                            //     updateLoadingCallback(`Scanning: ${displayPath.length > 50 ? '...' + displayPath.slice(-47) : displayPath}`);
                            //     await new Promise(res => setTimeout(res, 1)); // Tiny delay
                            // }


                            if (entry.isFile) {
                                await processDroppedFileEntry(entry, currentPath, tree);
                            } else if (entry.isDirectory) {
                                // Check for potentially problematic names (though OS usually handles this)
                                if (entry.name === '.' || entry.name === '..') continue;
                                await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree, updateLoadingCallback);
                            }
                        }
                        resolve(); // Successfully processed this directory level
                    } catch (error) {
                        console.error(`[InputHandler] Error processing entries for ${directoryEntry.fullPath}:`, error);
                        reject(error); // Propagate error up
                    }
                } else {
                    // Add entries to list and read the next batch
                    allEntries = allEntries.concat(entries);
                    readBatch(); // Recursive call to read next batch
                }
            }, (err) => {
                console.error(`[InputHandler] Error calling readEntries for ${directoryEntry.fullPath}:`, err);
                // Attempt to continue with entries read so far, or reject based on severity?
                // For now, reject as it indicates a potentially bigger issue.
                reject(new Error(`Error reading directory ${directoryEntry.name}. Permissions? ${err.message}`));
            });
        };

        readBatch(); // Start the reading process
    });
}

async function processDroppedFileEntry(fileEntry, currentPath, tree) {
    // Ensure addDroppedFileObject is available (imported at top)
    return new Promise((resolve, reject) => {
        fileEntry.file(file => {
            // Skip zero-byte files that might be placeholders
            if (file.size === 0 && file.type === "") {
                console.log(`[InputHandler] Skipping zero-byte placeholder file via drop: ${currentPath}${file.name}`);
                resolve(); // Resolve successfully, just skip the file
                return;
            }

            const cleanPath = `${currentPath}${file.name}`;
            console.log(`[InputHandler] Adding dropped file: ${cleanPath} (Size: ${file.size})`);
            addDroppedFileObject(cleanPath, file); // Store the File object for later reading
            tree.push({ path: cleanPath, type: 'blob', urlType: 'dropped', url: null, size: file.size });
            resolve();
        }, (err) => {
            console.error(`[InputHandler] Error accessing file ${fileEntry.fullPath} via drop:`, err);
            // Decide whether to skip the file or reject the whole process
            console.warn(`[InputHandler] Skipping dropped file due to error: ${currentPath}${fileEntry.name}`);
            resolve(); // Resolve to continue processing other files
            // reject(new Error(`Could not read file: ${fileEntry.name}`)); // Reject to stop entire process
        });
    });
}