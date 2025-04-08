// File: js/core/selectionOptimizer.js

import * as ui from '../uiElements.js';
import { getSelectedFiles, updateFileSelectionState } from '../ui/treeView.js';
import { showTemporaryFeedback } from '../ui/helpers.js';

/**
 * Optimizes file selection based on a maximum size limit in KB.
 * It prioritizes smaller files and marks larger files as 'Index Only'.
 */
export function optimizeSelectionByKB() {
    const limitInput = ui.optimizeSizeLimitKBInput;
    const applyBtn = ui.applySizeLimitBtn;

    if (!limitInput || !applyBtn) {
        console.error("Size limit input or apply button not found.");
        return;
    }

    const limitKB = limitInput.value ? parseInt(limitInput.value, 10) : null;

    if (limitKB === null || isNaN(limitKB) || limitKB <= 0) {
        console.log("No valid size limit set. Skipping optimization.");
        showTemporaryFeedback(applyBtn, 'No Limit Set', 1500);
        return;
    }

    const limitBytes = limitKB * 1024;
    console.log(`Optimizing selection for limit: ${limitKB} KB (${limitBytes} Bytes)`);

    // Get files that are currently fully selected (checked=true, indexOnly=false)
    // We only optimize among these files. Excluded or already indexOnly files are ignored.
    const currentlySelectedFiles = getSelectedFiles().filter(file => !file.indexOnly);

    if (currentlySelectedFiles.length === 0) {
        console.log("No files selected for optimization.");
        showTemporaryFeedback(applyBtn, 'No Files Selected', 1500);
        return;
    }

    // Sort selected files by size, smallest first
    currentlySelectedFiles.sort((a, b) => (a.size ?? 0) - (b.size ?? 0));

    let currentTotalSize = 0;
    const filesToIncludePaths = new Set();
    const filesToIndexOnlyPaths = new Set();
    let optimizationApplied = false;

    for (const file of currentlySelectedFiles) {
        if (!file || typeof file.path !== 'string') continue; // Basic check

        const fileSize = file.size ?? 0;

        // Check if adding this file *exceeds* the limit
        if (currentTotalSize + fileSize <= limitBytes) {
            // Include this file fully
            filesToIncludePaths.add(file.path);
            currentTotalSize += fileSize;
        } else {
            // Mark this file (and subsequent larger ones) as Index Only
            filesToIndexOnlyPaths.add(file.path);
            optimizationApplied = true; // Mark that we actually changed something
        }
    }

    console.log(`Optimization complete: Including ${filesToIncludePaths.size} files, Indexing ${filesToIndexOnlyPaths.size} files. Total size: ${currentTotalSize} Bytes`);

    // Update the tree view based on the calculated sets
    updateFileSelectionState(filesToIncludePaths, filesToIndexOnlyPaths);

    if (optimizationApplied) {
        showTemporaryFeedback(applyBtn, '<i data-lucide="check"></i> Optimized!', 1500);
    } else {
        showTemporaryFeedback(applyBtn, 'Already within limit', 1500);
    }
}

// Placeholder for future token-based optimization
// export function optimizeSelectionByTokens() {
//     console.warn("Token-based optimization not yet implemented.");
//     const applyBtn = ui.applySizeLimitBtn; // Or a dedicated button
//     if (applyBtn) showTemporaryFeedback(applyBtn, 'Token Limit N/A', 1500);
// }