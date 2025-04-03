// File: code_llm/js/core/filtering.js
import { getCurrentRawTree, getCustomExclusionPatterns, getCustomIncludePatterns, getState } from '../state.js';
import * as ui from '../uiElements.js';
import { displayFilteredTree } from '../ui/treeView.js';
import { resetOutputArea, displayError } from '../ui/helpers.js';

// Moved matchesPattern outside for broader use if needed
function matchesPattern(path, pattern) {
    // Normalize pattern: remove leading/trailing slashes
    const cleanPattern = pattern.replace(/^\/+|\/+$/g, '');
    if (!cleanPattern) return false; // Empty pattern matches nothing

    // Handle wildcard matching
    if (cleanPattern.includes('*')) {
        // Escape regex special characters, then replace * with .*
        const regexPattern = cleanPattern
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // Escape standard regex chars
            .replace(/\*/g, '.*'); // Replace * with .* (match zero or more chars)
        try {
            // Match against the whole path or path segments
            const regex = new RegExp(`(^${regexPattern}$)|(^${regexPattern}/)|(/${regexPattern}/)|(/${regexPattern}$)`);
            return regex.test(path);
        } catch (e) {
            console.warn(`Invalid regex pattern created from wildcard: ${pattern}`, e);
            return false; // Treat invalid patterns as non-matching
        }
    }

    // Exact match
    if (path === cleanPattern) return true;
    // Starts with directory pattern (e.g., "src/" matches "src/file.js")
    if (path.startsWith(`${cleanPattern}/`)) return true;
    // Contains directory pattern (e.g., "/vendor/" matches "path/vendor/file")
    if (path.includes(`/${cleanPattern}/`)) return true;
    // Ends with file/directory name (e.g., "file.log" matches "path/file.log")
    if (path.endsWith(`/${cleanPattern}`)) return true;
    // Matches exactly if it's a filename at the root level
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
    // Common exclusions from checkboxes
    ui.commonExclusionCheckboxes.forEach(checkbox => {
        if (checkbox.checked && checkbox.dataset.pattern) {
            const pattern = checkbox.dataset.pattern;
            rules.push(path => matchesPattern(path, pattern));
        }
    });
    // Custom exclusion patterns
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
    resetOutputArea();
    ui.directoryStructureDiv.innerHTML = '';

    const rawTree = getCurrentRawTree();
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
                    isExcluded = true; // Exclude if not matched by any inclusion rule
                }
            }

            // Skip the file entirely if we're not showing excluded files
            if (isExcluded && !showExcludedFiles) {
                return null; // Remove from tree
            }

            // Otherwise, return the file with its exclusion status
            return { ...file, isExcluded };

        }).filter(Boolean); // Remove null entries

    } catch (filterError) {
        console.error("Error applying filters:", filterError);
        displayError("Error applying filters.", filterError);
        // Fallback: show all original items without exclusion flags on error
        processedTree = rawTree.map(f => ({ ...f, isExcluded: false }));
    }

    // Pass the potentially mixed tree (included + excluded)
    displayFilteredTree(processedTree);
}