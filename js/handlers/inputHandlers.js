/* eslint-disable no-undef */
// File: code_llm/js/handlers/inputHandlers.js

import { setState, getState, cleanupObjectUrls, addObjectUrl, cleanupDroppedFileObjects, addDroppedFileObject, cleanStaleBookmarks } from '../state.js';
import * as ui from '../uiElements.js';
import { showLoading, updateLoadingMessage, hideLoading, showAppUI } from '../ui/loading.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { showStaleBookmarkNotification } from './eventListeners.js';
import { extractZipContents } from '../zip-utils.js';
import { displayError, resetUI, resetOutputArea } from '../ui/helpers.js';
import { readFileAsText } from '../core/fileProcessing.js';
import { playSound } from '../core/audioManager.js';

/**
 * Parses the content of a .gitignore file.
 * @param {string} content - The raw content of the .gitignore file.
 * @returns {string[]} An array of cleaned patterns.
 */
function parseGitIgnore(content) {
    if (!content) return [];
    return content.split('\n')
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'));
}

/**
 * Common setup when files (directory or zip) are selected.
 * Shows loading, resets UI elements, and cleans up previous data.
 */
function onFilesSelected() {
    showLoading("Processing input...");
    resetOutputArea();
    showAppUI();
    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    if (ui.directoryPicker) ui.directoryPicker.value = '';
    if (ui.zipPicker) ui.zipPicker.value = '';
    setState({ pathZipMap: {}, gitIgnoreRulesMap: new Map() }); // Reset gitignore rules map
}

/**
 * Handles the selection of a directory via the input element.
 * Processes the FileList, creates the raw tree structure, and triggers filtering.
 * @param {Event} event - The change event from the directory picker.
 */
export async function handleDirectorySelection(event) {
    console.log("[InputHandler] handleDirectorySelection triggered.");
    const fileList = event.target.files;

    const initialFileCount = fileList ? fileList.length : 0;
    console.log(`[InputHandler] Initial fileList.length: ${initialFileCount}`);

    if (!fileList || initialFileCount === 0) {
        console.warn("[InputHandler] No files found on event target. Aborting.");
        hideLoading();
        if (event.target) event.target.value = '';
        return;
    }

    playSound('drop_success', 0.8);
    const filesArray = [];
    const potentialGitIgnores = []; // Store potential .gitignore files
    console.log("[InputHandler] Converting FileList to standard Array...");
    try {
        for (let i = 0; i < initialFileCount; i++) {
            const file = fileList[i];
            filesArray.push(file);
            // Check if it could be a .gitignore based on path
            if (file.webkitRelativePath?.endsWith('/.gitignore') || file.name === '.gitignore') {
                potentialGitIgnores.push(file);
            }
        }
        console.log(`[InputHandler] Converted to filesArray with length: ${filesArray.length}`);
    } catch (e) {
        console.error("[InputHandler] Error converting FileList to Array:", e);
        displayError("Failed to read file list from directory input.");
        hideLoading();
        if (event.target) event.target.value = '';
        return;
    }

    onFilesSelected();

    let rawTree = [];
    const fileMap = new Map();
    const gitIgnoreRulesMap = new Map();

    try {
        // Process potential .gitignore files first
        updateLoadingMessage("Scanning for .gitignore files...");
        for (const gitIgnoreFile of potentialGitIgnores) {
            const normalizedPath = (gitIgnoreFile.webkitRelativePath || gitIgnoreFile.name).replace(/\\/g, '/');
            const dirPath = normalizedPath.substring(0, normalizedPath.lastIndexOf('/')); // Get directory path
            console.log(`[InputHandler] Found potential .gitignore in '${dirPath || '<root>'}': ${gitIgnoreFile.name}`);
            try {
                const gitIgnoreContent = await readFileAsText(gitIgnoreFile);
                const patterns = parseGitIgnore(gitIgnoreContent);
                if (patterns.length > 0) {
                    gitIgnoreRulesMap.set(dirPath, patterns);
                    console.log(`[InputHandler] Parsed ${patterns.length} patterns from ${normalizedPath}`);
                }
            } catch (gitIgnoreError) {
                console.error(`Error reading .gitignore file at ${normalizedPath}:`, gitIgnoreError);
            }
        }
        setState({ gitIgnoreRulesMap: gitIgnoreRulesMap });

        updateLoadingMessage("Scanning directory files...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log(`[InputHandler] Starting file processing loop for ${filesArray.length} files (from array)...`);
        for (let file of filesArray) {
            if (file.size === 0 && file.type === "") {
                continue;
            }
            // Skip the .gitignore files themselves from the tree structure
            const relativePath = file.webkitRelativePath || file.name;
            if (relativePath?.endsWith('/.gitignore') || file.name === '.gitignore') continue;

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

            const objectUrl = URL.createObjectURL(file);
            addObjectUrl(objectUrl);
            rawTree.push({ path: cleanPath, type: 'blob', urlType: 'directory', url: objectUrl, size: file.size });
        }

        console.log(`[InputHandler] POST-LOOP rawTree.length: ${rawTree.length}`);

        if (rawTree.length === 0 && initialFileCount > 0) {
            console.error("[InputHandler] CRITICAL: filesArray loop finished but rawTree is empty. Check loop logic/filtering.");
            displayError("Failed to process directory contents after reading file list.");
            hideLoading();
            return;
        }

        setState({ currentRawTree: rawTree }); // Update raw tree state
        const removedBookmarks = cleanStaleBookmarks();
        console.log("[InputHandler] State updated with rawTree. Current state items:", getState().currentRawTree.length);

        updateLoadingMessage("Applying filters and building tree...");
        await new Promise(resolve => setTimeout(resolve, 50));

        if (removedBookmarks.length > 0) { showStaleBookmarkNotification(removedBookmarks); }

        console.log("[InputHandler] Calling reFilterCurrentTree...");
        reFilterCurrentTree();

    } catch (error) {
        console.error("Failed to process directory:", error);
        displayError(`Error processing directory: ${error.message}`, error);
        playSound('ui_error');
    } finally {
        hideLoading();
        fileMap.clear();
        if (ui.directoryPicker) ui.directoryPicker.value = '';
    }
}

/**
 * Handles the selection of a zip file via the input element.
 * Extracts zip contents, creates the raw tree structure, and triggers filtering.
 * @param {File} file - The selected zip file object.
 */
export async function handleZipSelection(file) {
    if (!file) {
        hideLoading();
        return;
    }

    playSound('drop_success', 0.8);
    onFilesSelected();

    try {
        updateLoadingMessage("Extracting zip archive...");
        await new Promise(resolve => setTimeout(resolve, 50));

        // extractZipContents now returns the rules map
        const { tree, pathZipMap: extractedPathZipMap, gitIgnoreRulesMap: parsedGitIgnoreRulesMap } = await extractZipContents(file, updateLoadingMessage);

        if (!tree || tree.length === 0) {
            throw new Error("Zip file appears to be empty or contains no valid file entries.");
        }

        setState({
            pathZipMap: extractedPathZipMap,
            currentRawTree: tree,
            gitIgnoreRulesMap: parsedGitIgnoreRulesMap || new Map() // Store parsed patterns map
        });
        cleanStaleBookmarks();
        console.log("[InputHandler] State updated from Zip. Current state items:", getState().currentRawTree.length);
        console.log(`[InputHandler] Found ${getState().gitIgnoreRulesMap.size} .gitignore files in Zip.`);

        updateLoadingMessage("Applying filters and building tree...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log("[InputHandler] Calling reFilterCurrentTree for Zip...");
        reFilterCurrentTree();

    } catch (error) {
        console.error("Error processing zip file:", error);
        displayError(`Failed to process zip: ${error.message}`, error);
        playSound('ui_error');
    } finally {
        hideLoading();
        if (ui.zipPicker) ui.zipPicker.value = '';
    }
}

const PARTICLE_COUNT = 30;
const PARTICLE_CONTAINER_ID = 'particle-effect-container';

function createParticleEffect() {
    if (!ui.inputPortal) return;

    removeParticleEffect();

    const container = document.createElement('div');
    container.id = PARTICLE_CONTAINER_ID;
    container.className = 'particle-effect-container';

    const portalRect = ui.inputPortal.getBoundingClientRect();

    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';

        const startX = Math.random() * portalRect.width;
        const startY = Math.random() * portalRect.height;
        particle.style.left = `${startX}px`;
        particle.style.top = `${startY}px`;

        particle.style.animationDelay = `${Math.random() * 0.4}s`;
        container.appendChild(particle);
    }

    ui.inputPortal.appendChild(container);
}

function removeParticleEffect() {
    const existingContainer = document.getElementById(PARTICLE_CONTAINER_ID);
    if (existingContainer) {
        existingContainer.remove();
    }
}

/**
 * Sets up drag and drop event listeners on the input portal.
 */
export function setupDragDropListeners() {
    if (ui.inputPortal) {
        ui.inputPortal.addEventListener('dragenter', handleDragEnter, false);
        ui.inputPortal.addEventListener('dragover', handleDragOver, false);
        ui.inputPortal.addEventListener('dragleave', handleDragLeave, false);
        ui.inputPortal.addEventListener('drop', handleDrop, false);

        ui.inputPortal.addEventListener('click', (e) => {
            if (e.target !== ui.inputPortal && e.target.closest('button, a')) {
                return;
            }
            e.stopPropagation();
            playSound('click_subtle'); // Play sound for click
            if (ui.directoryPicker) {
                ui.directoryPicker.click();
            } else {
                console.error("Directory picker input not found for click trigger.");
            }
        });

        ui.inputPortal.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                playSound('click_subtle'); // Play sound for key interaction
                if (ui.directoryPicker) {
                    ui.directoryPicker.click();
                }
            }
        });

    } else {
        console.error("Input Portal element not found, cannot attach drag/drop listeners.");
    }

    window.addEventListener("dragover", function (e) { e.preventDefault(); }, false);
    window.addEventListener("drop", function (e) { e.preventDefault(); }, false);
}

/**
 * Handles the dragenter event.
 * @param {DragEvent} e - The event object.
 */
function handleDragEnter(e) {
    e.preventDefault(); e.stopPropagation();
    if (ui.inputPortal && !ui.inputPortal.classList.contains('dragging-over')) {
        ui.inputPortal.classList.add('dragging-over');
        createParticleEffect();
        playSound('drag_enter', 0.5); // Play sound on drag enter
    }
}

/**
 * Handles the dragover event.
 * @param {DragEvent} e - The event object.
 */
function handleDragOver(e) {
    e.preventDefault(); e.stopPropagation();
    if (ui.inputPortal) { ui.inputPortal.classList.add('dragging-over'); }
    e.dataTransfer.dropEffect = 'copy';
}

/**
 * Handles the dragleave event.
 * @param {DragEvent} e - The event object.
 */
function handleDragLeave(e) {
    e.preventDefault(); e.stopPropagation();
    const portal = ui.inputPortal;
    if (portal && (!e.relatedTarget || !portal.contains(e.relatedTarget))) {
        portal.classList.remove('dragging-over');
        removeParticleEffect();
        // Optional: Play a subtle drag_leave sound
        // playSound('drag_leave', 0.4);
    }
}

/**
 * Handles the drop event. Determines if the dropped item is a file or directory and processes accordingly.
 * @param {DragEvent} e - The event object.
 */
async function handleDrop(e) {
    e.preventDefault(); e.stopPropagation();
    if (ui.inputPortal) {
        ui.inputPortal.classList.remove('dragging-over');
        removeParticleEffect();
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
            handleZipSelection(file); // Plays sound inside
        } else {
            console.warn("[InputHandler] Dropped item is not a folder or zip file (via files fallback).");
            displayError('Invalid Drop: Please drop a single .zip file or a folder.');
            playSound('ui_error');
            hideLoading();
        }
        return;
    }

    if (!droppedEntry) {
        console.warn("[InputHandler] Could not determine dropped item type.");
        displayError('Could not process dropped item. Please drop a folder or a .zip file.');
        playSound('ui_error');
        hideLoading();
        return;
    }

    if (droppedEntry.isFile) {
        console.log("[InputHandler] Dropped item is a file (via entry).");
        droppedEntry.file(file => {
            if (file.name.toLowerCase().endsWith('.zip')) {
                console.log("[InputHandler] Dropped file is a zip file.");
                handleZipSelection(file); // Plays sound inside
            } else {
                console.warn("[InputHandler] Dropped file is not a zip file.");
                displayError('Invalid Drop: Please drop a single .zip file or a folder.');
                playSound('ui_error');
                hideLoading();
            }
        }, err => {
            console.error("[InputHandler] Error accessing dropped file entry:", err);
            displayError("Error accessing dropped file.", err);
            playSound('ui_error');
            hideLoading();
        });
    } else if (droppedEntry.isDirectory) {
        console.log("[InputHandler] Dropped item is a directory (via entry).");
        handleDroppedDirectory(droppedEntry); // Plays sound inside
    } else {
        console.warn("[InputHandler] Dropped item is neither file nor directory.");
        displayError('Dropped item is not a file or folder.');
        playSound('ui_error');
        hideLoading();
    }
}

/**
 * Handles processing a dropped directory entry.
 * Reads the directory structure recursively, looking for .gitignore files.
 * @param {FileSystemDirectoryEntry} directoryEntry - The dropped directory entry.
 */
async function handleDroppedDirectory(directoryEntry) {
    playSound('drop_success', 0.8);
    onFilesSelected();

    let rawTree = [];
    const gitIgnoreRulesMap = new Map();

    try {
        updateLoadingMessage("Scanning dropped folder...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log(`[InputHandler] Reading directory: ${directoryEntry.name}`);
        // Read recursively and populate gitIgnoreRulesMap directly
        await readDirectoryEntriesRecursive(directoryEntry, '', rawTree, gitIgnoreRulesMap, updateLoadingMessage);

        if (rawTree.length === 0) {
            console.warn("[InputHandler] Dropped folder processing resulted in an empty rawTree.");
            throw new Error("Dropped folder appears to be empty or contains no readable files.");
        }
        console.log(`[InputHandler] Dropped directory processed. Raw tree items: ${rawTree.length}`);

        setState({
            currentRawTree: rawTree,
            gitIgnoreRulesMap: gitIgnoreRulesMap // Store parsed patterns map
        });
        cleanStaleBookmarks();
        console.log("[InputHandler] State updated from Drop. Current state items:", getState().currentRawTree.length);
        console.log(`[InputHandler] Found ${getState().gitIgnoreRulesMap.size} .gitignore files in Drop.`);

        updateLoadingMessage("Applying filters and building tree...");
        await new Promise(resolve => setTimeout(resolve, 50));

        console.log("[InputHandler] Calling reFilterCurrentTree for Drop...");
        reFilterCurrentTree();

    } catch (error) {
        console.error("Error processing dropped directory:", error);
        displayError(`Failed to read dropped folder: ${error.message}`, error);
        playSound('ui_error');
    } finally {
        hideLoading();
    }
}

/**
 * Recursively reads entries from a directory using the FileSystem API.
 * Also searches for and parses a root .gitignore file.
 * @param {FileSystemDirectoryEntry} directoryEntry - The directory entry to read.
 * @param {string} currentPath - The path accumulated so far.
 * @param {Array} tree - The array to push file/folder objects into.
 * @param {Map<string, string[]>} rulesMap - Map to populate with gitignore rules.
 * @param {Function} updateLoadingCallback - Function to update loading messages.
 */
async function readDirectoryEntriesRecursive(directoryEntry, currentPath, tree, rulesMap, updateLoadingCallback) {
    return new Promise(async (resolve, reject) => {
        const directoryReader = directoryEntry.createReader();
        let allEntries = [];
        let attempts = 0;
        const MAX_ATTEMPTS = 1000;

        // Check for .gitignore at the current level
        try {
            const gitignoreEntry = await new Promise((res, rej) => directoryEntry.getFile('.gitignore', {}, res, rej));
            if (gitignoreEntry) {
                const file = await new Promise((res, rej) => gitignoreEntry.file(res, rej));
                const content = await readFileAsText(file);
                const patterns = parseGitIgnore(content);
                if (patterns.length > 0) {
                    rulesMap.set(currentPath || '', patterns); // Use empty string for root
                    console.log(`[InputHandler] Parsed ${patterns.length} patterns from ${currentPath || '<root>'}/.gitignore (Drop)`);
                }
            }
        } catch (e) {
            if (e.name !== 'NotFoundError') {
                console.warn(`Error checking for .gitignore in ${currentPath || '<root>'}:`, e);
            }
        }

        const readBatch = () => {
            attempts++;
            if (attempts > MAX_ATTEMPTS) {
                console.error(`[InputHandler] Exceeded read attempts for directory: ${directoryEntry.fullPath}. Aborting.`);
                reject(new Error(`Exceeded read attempts for directory ${directoryEntry.name}. Possible issue with directory structure or permissions.`));
                return;
            }

            directoryReader.readEntries(async (entries) => {
                if (!entries.length) {
                    try {
                        allEntries.sort((a, b) => {
                            if (a.isDirectory && !b.isDirectory) return -1;
                            if (!a.isDirectory && b.isDirectory) return 1;
                            return a.name.localeCompare(b.name);
                        });

                        for (const entry of allEntries) {
                            // Skip .gitignore file itself from tree
                            if (entry.name === '.gitignore') continue;

                            if (entry.isFile) {
                                await processDroppedFileEntry(entry, currentPath, tree);
                            } else if (entry.isDirectory) {
                                if (entry.name === '.' || entry.name === '..') continue;
                                // Recurse, passing the same rulesMap
                                await readDirectoryEntriesRecursive(entry, `${currentPath}${entry.name}/`, tree, rulesMap, updateLoadingCallback);
                            }
                        }
                        resolve(); // Resolve when this directory is done
                    } catch (error) {
                        console.error(`[InputHandler] Error processing entries for ${directoryEntry.fullPath}:`, error);
                        reject(error);
                    }
                } else {
                    allEntries = allEntries.concat(entries);
                    readBatch();
                }
            }, (err) => {
                console.error(`[InputHandler] Error calling readEntries for ${directoryEntry.fullPath}:`, err);
                reject(new Error(`Error reading directory ${directoryEntry.name}. Permissions? ${err.message}`));
            });
        };
        readBatch();
    });
}


/**
 * Processes a single dropped file entry to get its File object and add it to the tree.
 * @param {FileSystemFileEntry} fileEntry - The file entry to process.
 * @param {string} currentPath - The path accumulated so far.
 * @param {Array} tree - The array to push file objects into.
 */
async function processDroppedFileEntry(fileEntry, currentPath, tree) {
    return new Promise((resolve, reject) => {
        fileEntry.file(file => {
            if (file.size === 0 && file.type === "") {
                resolve();
                return;
            }
            const cleanPath = `${currentPath}${file.name}`;
            addDroppedFileObject(cleanPath, file);
            tree.push({ path: cleanPath, type: 'blob', urlType: 'dropped', url: null, size: file.size });
            resolve();
        }, (err) => {
            console.error(`[InputHandler] Error accessing file ${fileEntry.fullPath} via drop:`, err);
            console.warn(`[InputHandler] Skipping dropped file due to error: ${currentPath}${fileEntry.name}`);
            // WARNING: This allows processing to continue, skipping the problematic file.
            resolve();
        });
    });
}