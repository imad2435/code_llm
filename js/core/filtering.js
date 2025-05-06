// File: code_llm/js/core/filtering.js

import { getCurrentRawTree, getCustomExclusionPatterns, getCustomIncludePatterns, getState } from '../state.js';
import * as ui from '../uiElements.js';
import { displayFilteredTree, captureTreeState } from '../ui/treeView.js';
import { resetOutputArea, displayError, hideElement } from '../ui/helpers.js';
import { matchesPattern as utilMatchesPattern, formatBytes } from '../utils.js';

/**
 * Checks if a path matches a given pattern (wildcard or literal).
 * @param {string} path - The file or directory path.
 * @param {string} pattern - The pattern to match against.
 * @returns {boolean} True if the path matches the pattern, false otherwise.
 */
function matchesPattern(path, pattern) {
    return utilMatchesPattern(path, pattern);
}

/**
 * Retrieves all active exclusion patterns (common, custom, and system).
 * @returns {Map<string, string>} A map where keys are patterns and values are reasons.
 */
function getActiveExclusionPatterns() {
    const patterns = new Map();

    // 1. GitIgnore Rules (loaded from state)
    const gitIgnoreRules = getState().gitIgnorePatterns || [];
    gitIgnoreRules.forEach(pattern => {
        // Basic handling: treat each line as a pattern.
        // More complex handling (negation '!', directory matching '/') could be added here.
        const trimmedPattern = pattern.trim();
        if (trimmedPattern && !patterns.has(trimmedPattern)) {
            patterns.set(trimmedPattern, `GitIgnore Rule: '${trimmedPattern}'`);
        }
    });

    // 2. Common Exclusions (from UI toggles)
    const commonDefaults = { /* ... same as before ... */ }; // Keep existing defaults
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

    // 3. Custom Exclusions (from UI input)
    getCustomExclusionPatterns().forEach(pattern => {
        if (!patterns.has(pattern)) {
            patterns.set(pattern, `Custom Exclusion: '${pattern}'`);
        }
    });

    // 4. System Rule (always exclude .git)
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
        const panelButtons = [ui.commonExclusionsBtn, ui.customPatternsBtn, ui.sizeFiltersBtn, ui.outputOptionsBtn, ui.extensionFiltersBtn, ui.presetsConfigBtn, ui.defaultSelectionBtn];
        panelButtons.forEach(btn => { if (btn) hideElement(btn); });
        if (ui.resetSettingsBtn) hideElement(ui.resetSettingsBtn);
        return;
    }

    const exclusionPatterns = getActiveExclusionPatterns();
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

            for (const [pattern, reason] of exclusionPatterns.entries()) {
                if (matchesPattern(normalizedPath, pattern)) {
                    isExcluded = true;
                    exclusionReason = reason;
                    break;
                }
            }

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

            if (!isExcluded && inclusionPatterns.length > 0 && file.type === 'blob') {
                let includedByRule = false;
                for (const pattern of inclusionPatterns) {
                    if (matchesPattern(normalizedPath, pattern)) {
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