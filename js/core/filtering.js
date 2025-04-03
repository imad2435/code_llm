// File: code_llm/js/core/filtering.js
import { getCurrentRawTree, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
import * as ui from '../uiElements.js';
import { displayFilteredTree } from '../ui/treeView.js';
import { resetOutputArea, displayError } from '../ui/helpers.js';

export function reFilterCurrentTree() {
    const rawTree = getCurrentRawTree();
    if (rawTree.length > 0) {
        filterAndDisplayTree();
    }
}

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
            const regex = new RegExp(`^${regexPattern}`); // Anchor at the beginning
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
    // Contains directory pattern (e.g., "/vendor/" matches "path/vendor/file") - less common but possible
    if (path.includes(`/${cleanPattern}/`)) return true;
    // Ends with file/directory name (e.g., "file.log" matches "path/file.log")
    if (path.endsWith(`/${cleanPattern}`)) return true;

    return false;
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
    let finalFilteredTree = [];
    const exclusionTests = getExclusionRules();
    const inclusionTests = getInclusionRules();

    const minSizeBytes = ui.minSizeInput.value ? parseInt(ui.minSizeInput.value, 10) * 1024 : null;
    const maxSizeBytes = ui.maxSizeInput.value ? parseInt(ui.maxSizeInput.value, 10) * 1024 : null;

    try {
        let afterExclusions = rawTree.filter(file => {
            // Normalize path: remove leading slash if present
            const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;

            // Basic type check
            if (file.type !== 'blob') return false;

            // Apply exclusion patterns
            for (const test of exclusionTests) {
                if (test(normalizedPath)) return false;
            }

            // Apply size filters
            const fileSize = file.size ?? 0; // Default to 0 if size is missing
            if (minSizeBytes !== null && fileSize < minSizeBytes) {
                // console.log(`Excluding ${normalizedPath} (size ${fileSize} < ${minSizeBytes})`);
                return false;
            }
            if (maxSizeBytes !== null && fileSize > maxSizeBytes) {
                // console.log(`Excluding ${normalizedPath} (size ${fileSize} > ${maxSizeBytes})`);
                return false;
            }

            return true; // Keep if not excluded by pattern or size
        });

        // Apply inclusion patterns (only if inclusion patterns are defined)
        if (inclusionTests.length > 0) {
            finalFilteredTree = afterExclusions.filter(file => {
                const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
                for (const test of inclusionTests) {
                    if (test(normalizedPath)) return true; // Keep if it matches any inclusion rule
                }
                return false; // Discard if it doesn't match any inclusion rule
            });
        } else {
            // If no inclusion patterns, keep all files that passed exclusion
            finalFilteredTree = afterExclusions;
        }
    } catch (filterError) {
        console.error("Error applying filters:", filterError);
        displayError("Error applying filters.", filterError);
        // Fallback: show all blobs from the original tree on filter error
        finalFilteredTree = rawTree.filter(f => f.type === 'blob');
    }

    displayFilteredTree(finalFilteredTree);
}