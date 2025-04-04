// File: code_llm/js/core/filtering.js
import { getCurrentRawTree, getCustomExclusionPatterns, getCustomIncludePatterns, getState } from '../state.js';
import * as ui from '../uiElements.js';
import { displayFilteredTree } from '../ui/treeView.js';
import { resetOutputArea, displayError } from '../ui/helpers.js';

function matchesPattern(path, pattern) {
    // Normalize pattern: remove leading/trailing slashes
    const cleanPattern = pattern.replace(/^\/+|\/+$/g, '');
    if (!cleanPattern) return false;

    if (cleanPattern.includes('*')) {
        const regexPattern = cleanPattern
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '.*');
        try {
            const regex = new RegExp(`(^${regexPattern}$)|(^${regexPattern}/)|(/${regexPattern}/)|(/${regexPattern}$)`);
            return regex.test(path);
        } catch (e) {
            console.warn(`Invalid regex pattern created from wildcard: ${pattern}`, e);
            return false;
        }
    }

    if (path === cleanPattern) return true;
    if (path.startsWith(`${cleanPattern}/`)) return true;
    if (path.includes(`/${cleanPattern}/`)) return true;
    if (path.endsWith(`/${cleanPattern}`)) return true;
    if (!path.includes('/') && path === cleanPattern) return true;

    return false;
}


export function reFilterCurrentTree() {
    const rawTree = getCurrentRawTree();
    if (rawTree.length > 0) {
        filterAndDisplayTree();
    }
}

function getExclusionRules() {
    const rules = [];
    ui.commonExclusionCheckboxes.forEach(checkbox => {
        if (checkbox.checked && checkbox.dataset.pattern) {
            const pattern = checkbox.dataset.pattern;
            rules.push(path => matchesPattern(path, pattern));
        }
    });
    getCustomExclusionPatterns().forEach(pattern => {
        rules.push(path => matchesPattern(path, pattern));
    });
    // Always exclude .git
    rules.push(path => matchesPattern(path, '.git/'));
    return rules;
}

function getInclusionRules() {
    const rules = [];
    getCustomIncludePatterns().forEach(pattern => {
        rules.push(path => matchesPattern(path, pattern));
    });
    return rules;
}

export function filterAndDisplayTree() {
    console.log("[Filtering] Starting filterAndDisplayTree...");
    resetOutputArea();
    ui.directoryStructureDiv.innerHTML = '';

    const rawTree = getCurrentRawTree();
    console.log(`[Filtering] Received rawTree with ${rawTree.length} items.`);
    if (rawTree.length === 0) {
        console.log("[Filtering] Raw tree is empty, cannot filter or display.");
        // Display appropriate message in UI if needed
        if (ui.directoryStructureDiv) ui.directoryStructureDiv.innerHTML = '<p class="text-sm text-center text-gray-500 p-4">No files loaded or processed.</p>';
        return; // Exit if no raw tree
    }
    const exclusionTests = getExclusionRules();
    const inclusionTests = getInclusionRules();
    const { showExcludedFiles } = getState();

    const minSizeBytes = ui.minSizeInput.value ? parseInt(ui.minSizeInput.value, 10) * 1024 : null;
    const maxSizeBytes = ui.maxSizeInput.value ? parseInt(ui.maxSizeInput.value, 10) * 1024 : null;

    let processedTree = [];

    try {
        processedTree = rawTree.map(file => {
            // Basic type check - skip non-files early if not showing excluded
            // We need to process all for the "show excluded" option
            // if (file.type !== 'blob' && !showExcludedFiles) return null; // Keep folders if showing excluded

            const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
            let isExcluded = false;

            // Apply exclusion patterns first
            for (const test of exclusionTests) {
                if (test(normalizedPath)) {
                    isExcluded = true;
                    break;
                }
            }

            // Apply size filters (only to files)
            if (!isExcluded && file.type === 'blob') {
                const fileSize = file.size ?? 0;
                if (minSizeBytes !== null && fileSize < minSizeBytes) {
                    isExcluded = true;
                }
                if (maxSizeBytes !== null && fileSize > maxSizeBytes) {
                    isExcluded = true;
                }
            }

            // Apply inclusion patterns (only if inclusions are defined)
            if (!isExcluded && inclusionTests.length > 0 && file.type === 'blob') {
                let includedByRule = false;
                for (const test of inclusionTests) {
                    if (test(normalizedPath)) {
                        includedByRule = true;
                        break;
                    }
                }
                if (!includedByRule) {
                    isExcluded = true;
                }
            }

            if (isExcluded && !showExcludedFiles) {
                return null; // Remove from tree
            }

            return { ...file, isExcluded };

        }).filter(Boolean);
        console.log(`[Filtering] Processed tree generated with ${processedTree.length} items (before potential showExcluded filter).`);

    } catch (filterError) {
        console.error("[Filtering] Error applying filters:", filterError);
        displayError("Error applying filters.", filterError);
        processedTree = rawTree.map(f => ({ ...f, isExcluded: false })); // Fallback
    }

    // Now call displayFilteredTree with the result
    console.log(`[Filtering] Calling displayFilteredTree with ${processedTree.length} items.`);
    displayFilteredTree(processedTree); // Pass the potentially filtered tree

    // Pass the potentially mixed tree (included + excluded)
    displayFilteredTree(processedTree);
}