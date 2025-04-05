// File: code_llm/js/core/filtering.js - FINAL with Centralized State Preservation

import { getCurrentRawTree, getCustomExclusionPatterns, getCustomIncludePatterns, getState } from '../state.js';
import * as ui from '../uiElements.js';
// Import captureTreeState and displayFilteredTree from treeView
import { displayFilteredTree, captureTreeState } from '../ui/treeView.js';
import { resetOutputArea, displayError, hideElement } from '../ui/helpers.js'; // Added hideElement
import { matchesPattern as utilMatchesPattern, formatBytes } from '../utils.js';

// Wrapper for pattern matching
function matchesPattern(path, pattern) {
    // Using the version from utils.js
    return utilMatchesPattern(path, pattern);
}

// Helper to get active exclusion patterns (common + custom)
function getActiveExclusionPatterns() {
    const patterns = new Map(); // Use Map to easily store pattern and source

    // Common Exclusions (Use current state of checkboxes)
    const commonDefaults = { // Define defaults here or import if refactored
        commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true,
        commonExcludeVendor: true, commonExcludePycache: true, commonExcludeTarget: true,
        commonExcludeBuild: true, commonExcludeDist: true,
    };
    const commonExclusionPanel = ui.panelCommonExclusions;
    let commonCheckboxes = [];
    if (commonExclusionPanel) {
        commonCheckboxes = commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox');
    } else {
        // Fallback to initial query if panel isn't found (less ideal)
        commonCheckboxes = ui.commonExclusionCheckboxes;
    }

    commonCheckboxes.forEach(checkbox => {
        // Check the current state, not the default attribute
        if (checkbox.checked && checkbox.dataset.pattern && checkbox.id) {
            const pattern = checkbox.dataset.pattern;
            const label = checkbox.closest('label')?.textContent?.trim() || pattern; // Get label text for better reason
            patterns.set(pattern, `Common Exclusion: ${label}`);
        }
    });

    // Custom Exclusions
    getCustomExclusionPatterns().forEach(pattern => {
        if (!patterns.has(pattern)) { // Avoid duplicates if also in common
            patterns.set(pattern, `Custom Exclusion: '${pattern}'`);
        }
    });

    // Always exclude .git
    if (!patterns.has('.git/')) {
        patterns.set('.git/', `System Rule: '.git/'`);
    }

    return patterns; // Returns Map<pattern, reasonString>
}

// Helper to get active inclusion patterns
function getActiveInclusionPatterns() {
    // Returns array of patterns, reason is implicitly "Inclusion Rule"
    return getCustomIncludePatterns();
}

/**
 * Filters the raw file tree based on current settings.
 * Accepts optional preserved state to pass to the display function.
 * @param {object | null} [preservedState=null] - Optional state captured before filtering.
 */
function filterAndDisplayTree(preservedState = null) { // Added preservedState parameter
    console.log("[Filtering] Starting filterAndDisplayTree...");
    resetOutputArea();
    if (ui.directoryStructureDiv) ui.directoryStructureDiv.innerHTML = ''; // Clear previous tree

    const rawTree = getCurrentRawTree();
    // console.log(`[Filtering] Received rawTree with ${rawTree.length} items.`); // Less verbose logging
    if (rawTree.length === 0) {
        console.log("[Filtering] Raw tree is empty, cannot filter or display.");
        if (ui.directoryStructureDiv) ui.directoryStructureDiv.innerHTML = '<p class="text-sm text-center text-gray-500 p-4">No files loaded or processed.</p>';
        // Ensure panel buttons are hidden if no files
        const panelButtons = [ui.commonExclusionsBtn, ui.customPatternsBtn, ui.sizeFiltersBtn, ui.outputOptionsBtn, ui.extensionFiltersBtn, ui.presetsConfigBtn, ui.defaultSelectionBtn];
        panelButtons.forEach(btn => { if (btn) hideElement(btn); }); // Use hideElement helper
        if (ui.resetSettingsBtn) hideElement(ui.resetSettingsBtn); // Also hide reset
        return; // Exit if no raw tree
    }

    // Get active rules ONCE per filter run
    const exclusionPatterns = getActiveExclusionPatterns(); // Map<pattern, reason>
    const inclusionPatterns = getActiveInclusionPatterns(); // string[]
    const minSizeInputVal = ui.minSizeInput?.value;
    const maxSizeInputVal = ui.maxSizeInput?.value;
    // Ensure parsing handles empty strings correctly (parseInt returns NaN)
    const minSizeBytes = minSizeInputVal && !isNaN(parseInt(minSizeInputVal, 10)) ? parseInt(minSizeInputVal, 10) * 1024 : null;
    const maxSizeBytes = maxSizeInputVal && !isNaN(parseInt(maxSizeInputVal, 10)) ? parseInt(maxSizeInputVal, 10) * 1024 : null;

    let processedTree = [];

    try {
        processedTree = rawTree.map(file => {
            // Ensure file and path exist
            if (!file || typeof file.path !== 'string') {
                console.warn("[Filtering] Skipping invalid item in rawTree:", file);
                return null; // Skip invalid items
            }

            const normalizedPath = file.path.startsWith('/') ? file.path.slice(1) : file.path;
            let isExcluded = false;
            let exclusionReason = null; // Initialize reason

            // 1. Check Exclusion Patterns (Common + Custom + .git)
            for (const [pattern, reason] of exclusionPatterns.entries()) {
                if (matchesPattern(normalizedPath, pattern)) {
                    isExcluded = true;
                    exclusionReason = reason;
                    break; // Stop on first exclusion match
                }
            }

            // 2. Check Size Filters (only if not already excluded and is a file)
            if (!isExcluded && file.type === 'blob') {
                const fileSize = file.size ?? 0;
                if (minSizeBytes !== null && fileSize < minSizeBytes) {
                    isExcluded = true;
                    // Use formatBytes for user-friendly reason
                    exclusionReason = `Size Filter: Below ${formatBytes(minSizeBytes)}`;
                }
                // Check max size only if min size didn't exclude it
                if (!isExcluded && maxSizeBytes !== null && fileSize > maxSizeBytes) {
                    isExcluded = true;
                    exclusionReason = `Size Filter: Above ${formatBytes(maxSizeBytes)}`;
                }
            }

            // 3. Check Inclusion Patterns (only if not already excluded AND inclusions are defined AND is a file)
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
                    // Give a generic reason
                    exclusionReason = `Inclusion Filter: Does not match any inclusion pattern.`;
                }
            }

            // Return the file object with added exclusionReason, filter out nulls later
            return { ...file, isExcluded, exclusionReason };

        }).filter(Boolean); // Filter out any null items skipped earlier

        // console.log(`[Filtering] Processed tree generated with ${processedTree.length} items.`); // Less verbose logging

    } catch (filterError) {
        console.error("[Filtering] Error applying filters:", filterError);
        displayError("Error applying filters.", filterError);
        // Fallback: show all original items without exclusion flags on error
        processedTree = rawTree.map(f => ({ ...(f || {}), isExcluded: false, exclusionReason: null }));
    }

    // console.log(`[Filtering] Calling displayFilteredTree with ${processedTree.length} items and preservedState.`); // Less verbose logging
    // --- Pass preservedState down to displayFilteredTree ---
    displayFilteredTree(processedTree, preservedState); // Pass it here
}

/**
 * Triggers a re-filtering and display update, preserving UI state.
 */
export function reFilterCurrentTree() {
    const rawTree = getCurrentRawTree();
    if (rawTree && rawTree.length > 0) {
        // console.log("[Filtering] reFilterCurrentTree triggered. Capturing state..."); // Less verbose logging
        // --- Capture state BEFORE filtering ---
        const previousState = captureTreeState(); // captureTreeState is imported from treeView.js
        // --- Call filter function, passing the captured state ---
        filterAndDisplayTree(previousState);
    } else {
        console.log("[Filtering] reFilterCurrentTree called, but no raw tree exists. Skipping.");
        // If no tree, ensure filter UI reflects this (hide buttons etc)
        displayFilteredTree([]); // Call display with empty array to hide buttons etc.
    }
}