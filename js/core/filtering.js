// File: code_llm/js/core/filtering.js

import { getCurrentRawTree, getCustomExclusionPatterns, getCustomIncludePatterns, getState } from '../state.js';
import * as ui from '../uiElements.js';
import { displayFilteredTree, captureTreeState } from '../ui/treeView.js';
import { resetOutputArea, displayError, hideElement } from '../ui/helpers.js';
import { matchesPattern as utilMatchesPattern, formatBytes } from '../utils.js';

/**
 * Checks if a path matches a given pattern (wildcard or literal).
 * *Note: This is a simplified matcher, not a full gitignore parser.*
 * @param {string} relativePath - The path relative to the directory of the .gitignore file.
 * @param {string} pattern - The pattern from the .gitignore file.
 * @returns {boolean} True if the path matches the pattern, false otherwise.
 */
function matchesGitIgnorePattern(relativePath, pattern) {
    // Trim leading/trailing whitespace
    pattern = pattern.trim();
    // If pattern ends with '/', it should only match directories
    const matchOnlyDirs = pattern.endsWith('/');
    if (matchOnlyDirs) {
        pattern = pattern.slice(0, -1);
    }

    // Handle leading '/' - match only from the root of the *current* context
    const matchFromRoot = pattern.startsWith('/');
    if (matchFromRoot) {
        pattern = pattern.slice(1);
    }

    // Basic wildcard matching using the existing utility
    // For root match, check if relativePath starts with the pattern
    // For non-root match, check if any segment matches
    if (matchFromRoot) {
        // Check if relativePath exactly matches or starts with pattern + '/'
        return utilMatchesPattern(relativePath, pattern) || utilMatchesPattern(relativePath, pattern + '/');
    } else {
        // Check if the full relative path matches, or if any part after a '/' matches
        return utilMatchesPattern(relativePath, pattern) || relativePath.split('/').some(part => utilMatchesPattern(part, pattern));
    }
    // NOTE: This doesn't handle '!' negation, directory-only matching perfectly ('/dir/'), or complex '**' cases.
}


/**
 * Checks if a file path is ignored by any relevant .gitignore rule.
 * @param {string} filePath - The full path of the file from the project root.
 * @param {Map<string, string[]>} gitIgnoreRulesMap - Map of directory paths to arrays of patterns.
 * @returns {{isIgnored: boolean, reason: string|null}} - Whether the file is ignored and the reason.
 */
function checkGitIgnore(filePath, gitIgnoreRulesMap) {
    if (!gitIgnoreRulesMap || gitIgnoreRulesMap.size === 0) {
        return { isIgnored: false, reason: null };
    }

    const pathSegments = filePath.split('/');
    let currentCheckPath = ''; // Represents the directory being checked

    for (let i = -1; i < pathSegments.length - 1; i++) {
        // For i = -1, check the root ('') rules map key
        const dirKey = i === -1 ? '' : pathSegments.slice(0, i + 1).join('/');
        const rules = gitIgnoreRulesMap.get(dirKey);

        if (rules && rules.length > 0) {
            const relativePath = i === -1 ? filePath : pathSegments.slice(i + 1).join('/');

            for (const pattern of rules) {
                if (matchesGitIgnorePattern(relativePath, pattern)) {
                    // Found a matching ignore rule
                    // TODO: Implement negation ('!') check here if needed.
                    // If a negation pattern matches AFTER an ignore pattern, return false.
                    return { isIgnored: true, reason: `GitIgnore Rule: '${pattern}' in '${dirKey || '<root>'}/.gitignore'` };
                }
            }
        }
    }

    return { isIgnored: false, reason: null };
}


/**
 * Retrieves all active exclusion patterns (common, custom, system).
 * *Note: This no longer includes gitignore patterns directly.*
 * @returns {Map<string, string>} A map where keys are patterns and values are reasons.
 */
function getActiveStaticExclusionPatterns() {
    const patterns = new Map();

    // 1. Common Exclusions (from UI toggles)
    const commonExclusionPanel = ui.panelCommonExclusions;
    const commonCheckboxes = commonExclusionPanel ? commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox') : [];
    commonCheckboxes.forEach(checkbox => {
        if (checkbox.checked && checkbox.id) {
            const labelElement = document.getElementById(`pattern-text-${checkbox.id.replace('commonExclude', '').toLowerCase()}`);
            const labelText = labelElement ? labelElement.textContent.trim() : checkbox.id;
            const reason = `Common Exclusion: ${labelText}`;
            let patternToAdd = checkbox.dataset.pattern;

            if (checkbox.id === 'commonExcludeVenv') {
                if (!patterns.has('.venv/')) patterns.set('.venv/', reason);
                if (!patterns.has('venv/')) patterns.set('venv/', reason);
                if (!patterns.has('env/')) patterns.set('env/', reason);
            } else if (patternToAdd && !patterns.has(patternToAdd)) {
                patterns.set(patternToAdd, reason);
            }
        }
    });

    // 2. Custom Exclusions (from UI input)
    getCustomExclusionPatterns().forEach(pattern => {
        if (!patterns.has(pattern)) {
            patterns.set(pattern, `Custom Exclusion: '${pattern}'`);
        }
    });

    // 3. System Rule (always exclude .git)
    if (!patterns.has('.git/')) {
        patterns.set('.git/', `System Rule: '.git/'`);
    }

    return patterns;
}

/**
 * Retrieves the list of custom inclusion patterns.
 * @returns {string[]} An array of inclusion patterns.
 */
function getActiveInclusionPatterns() {
    return getCustomIncludePatterns();
}

/**
 * Filters the raw file tree based on current settings and displays it.
 * Accepts optional preserved state to maintain UI state (e.g., folder expansion).
 * @param {object | null} [preservedState=null] - Optional state captured before filtering (expansionState, checkboxState).
 */
function filterAndDisplayTree(preservedState = null) {
    console.log("[Filtering] Starting filterAndDisplayTree...");
    resetOutputArea();
    if (ui.directoryStructureDiv) ui.directoryStructureDiv.innerHTML = '';

    const rawTree = getCurrentRawTree();
    if (rawTree.length === 0) {
        console.log("[Filtering] Raw tree is empty, cannot filter or display.");
        if (ui.directoryStructureDiv) ui.directoryStructureDiv.innerHTML = '<p class="text-sm text-center text-gray-500 p-4">No files loaded or processed.</p>';
        // Hide buttons as before...
        return;
    }

    const { gitIgnoreRulesMap } = getState(); // Get the rules map
    const staticExclusionPatterns = getActiveStaticExclusionPatterns();
    const inclusionPatterns = getActiveInclusionPatterns();
    const minSizeInputVal = ui.minSizeInput?.value;
    const maxSizeInputVal = ui.maxSizeInput?.value;
    const minSizeBytes = minSizeInputVal && !isNaN(parseInt(minSizeInputVal, 10)) ? parseInt(minSizeInputVal, 10) * 1024 : null;
    const maxSizeBytes = maxSizeInputVal && !isNaN(parseInt(maxSizeInputVal, 10)) ? parseInt(maxSizeInputVal, 10) * 1024 : null;

    let processedTree = [];

    try {
        processedTree = rawTree.map(file => {
            if (!file || typeof file.path !== 'string') {
                console.warn("[Filtering] Skipping invalid item in rawTree:", file);
                return null;
            }

            const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
            let isExcluded = false;
            let exclusionReason = null;

            // 1. Check GitIgnore Rules FIRST
            const gitIgnoreResult = checkGitIgnore(normalizedPath, gitIgnoreRulesMap);
            if (gitIgnoreResult.isIgnored) {
                isExcluded = true;
                exclusionReason = gitIgnoreResult.reason;
            }

            // 2. Check Static (Common, Custom, System) Exclusions
            if (!isExcluded) {
                for (const [pattern, reason] of staticExclusionPatterns.entries()) {
                    // Use the original utilMatchesPattern here as these are global/simpler
                    if (utilMatchesPattern(normalizedPath, pattern)) {
                        isExcluded = true;
                        exclusionReason = reason;
                        break;
                    }
                }
            }

            // 3. Check Size Filters (only if not already excluded)
            if (!isExcluded && file.type === 'blob') {
                const fileSize = file.size ?? 0;
                if (minSizeBytes !== null && fileSize < minSizeBytes) {
                    isExcluded = true;
                    exclusionReason = `Size Filter: Below ${formatBytes(minSizeBytes)}`;
                }
                if (!isExcluded && maxSizeBytes !== null && fileSize > maxSizeBytes) {
                    isExcluded = true;
                    exclusionReason = `Size Filter: Above ${formatBytes(maxSizeBytes)}`;
                }
            }

            // 4. Check Inclusion Patterns (apply last, only if not excluded yet)
            if (!isExcluded && inclusionPatterns.length > 0 && file.type === 'blob') {
                let includedByRule = false;
                for (const pattern of inclusionPatterns) {
                    // Use the original utilMatchesPattern here as these are global
                    if (utilMatchesPattern(normalizedPath, pattern)) {
                        includedByRule = true;
                        break;
                    }
                }
                if (!includedByRule) {
                    isExcluded = true;
                    exclusionReason = `Inclusion Filter: Does not match any inclusion pattern.`;
                }
            }

            return { ...file, isExcluded, exclusionReason };

        }).filter(Boolean)

    } catch (filterError) {
        console.error("[Filtering] Error applying filters:", filterError);
        displayError("Error applying filters.", filterError);
        processedTree = rawTree.map(f => ({ ...(f || {}), isExcluded: false, exclusionReason: null }));
    }

    displayFilteredTree(processedTree, preservedState);
}

/**
 * Triggers a re-filtering and display update, preserving UI state (expansion, selection).
 */
export function reFilterCurrentTree() {
    const rawTree = getCurrentRawTree();
    if (rawTree && rawTree.length > 0) {
        const previousState = captureTreeState();
        filterAndDisplayTree(previousState);
    } else {
        console.log("[Filtering] reFilterCurrentTree called, but no raw tree exists. Skipping.");
        displayFilteredTree([]);
    }
}