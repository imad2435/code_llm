// File: code_llm/js/config/settings.js - FINAL

import { setState, getState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js'; // Added getState
import * as ui from '../uiElements.js';
import { renderCustomPatterns } from './patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { checkTokenLimit, resetCountsAndWarning } from '../core/textGeneration.js';
import { hideElement, showTemporaryFeedback } from '../ui/helpers.js';
import { populatePresetDropdown } from './presets.js';
import { closeCurrentlyOpenPanel } from '../ui/panels.js';
import { updateToggleShowExcludedButton } from '../handlers/eventListeners.js'; // Import button update function

/**
 * Gets the current configuration settings from the UI elements.
 * @returns {object} The current configuration object.
 */
export function getCurrentConfig() {
    const config = {
        version: 1,
        commonExclusions: {},
        customExclusions: [...getCustomExclusionPatterns()],
        customInclusions: [...getCustomIncludePatterns()],
        filterOptions: {
            minSizeKB: ui.minSizeInput?.value ? parseInt(ui.minSizeInput.value, 10) : null,
            maxSizeKB: ui.maxSizeInput?.value ? parseInt(ui.maxSizeInput.value, 10) : null,
        },
        outputOptions: {
            includeIndex: ui.includeIndexCheckbox?.checked ?? true,
            addLineNumbers: ui.addLineNumbersCheckbox?.checked ?? false,
            wrapCodeBlocks: ui.wrapCodeBlocksCheckbox?.checked ?? true,
            skipBinaryContent: ui.skipBinaryContentCheckbox?.checked ?? false,
            fileSeparator: ui.fileSeparatorInput?.value ?? "//--- File: {path} ---//",
            includeSizeMetadata: ui.includeSizeMetadataCheckbox?.checked ?? false,
            indexBranch: ui.indexBranchInput?.value ?? "├── ",
            indexEnd: ui.indexEndInput?.value ?? "└── ",
            indexPipe: ui.indexPipeInput?.value ?? "│   ",
            indexSpace: ui.indexSpaceInput?.value ?? "    ",
            tokenLimit: ui.tokenLimitInput?.value ? parseInt(ui.tokenLimitInput.value, 10) : null
        }
        // Note: Default Extensions are handled separately (global preference)
        // Note: Show Excluded state is handled separately (UI state)
    };

    // Query common exclusion checkboxes dynamically inside their panel context
    const commonExclusionPanel = ui.panelCommonExclusions;
    if (commonExclusionPanel) {
        commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox').forEach(cb => {
            if (cb.id) config.commonExclusions[cb.id] = cb.checked;
        });
    } else {
        // Fallback (less ideal)
        ui.commonExclusionCheckboxes.forEach(cb => {
            if (cb.id) config.commonExclusions[cb.id] = cb.checked;
        });
    }

    return config;
}

/**
 * Applies a loaded configuration (from preset or file) to the UI.
 * @param {object} config - The configuration object to apply.
 */
export function applyLoadedConfig(config) {
    console.log("Applying loaded config:", config);

    // Common Exclusions
    const commonExclusionPanel = ui.panelCommonExclusions;
    const commonDefaults = { // Use same defaults as in handleResetSettings
        commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true,
        commonExcludeVendor: true, commonExcludePycache: true, commonExcludeTarget: true,
        commonExcludeBuild: true, commonExcludeDist: true,
    };
    if (commonExclusionPanel) {
        commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox').forEach(cb => {
            if (cb.id) {
                // Use saved value, fallback to defined default, then false
                cb.checked = config.commonExclusions?.[cb.id] ?? (commonDefaults[cb.id] ?? false);
            }
        });
    } else {
        console.warn("Common exclusions panel not found during apply config.");
    }

    // Custom Patterns
    setState({
        customExclusionPatterns: Array.isArray(config.customExclusions) ? [...config.customExclusions].sort() : [],
        customIncludePatterns: Array.isArray(config.customInclusions) ? [...config.customInclusions].sort() : []
    });
    renderCustomPatterns(); // Renders patterns in their panel

    // Size Filters
    if (config.filterOptions) {
        if (ui.minSizeInput) ui.minSizeInput.value = config.filterOptions.minSizeKB ?? "";
        if (ui.maxSizeInput) ui.maxSizeInput.value = config.filterOptions.maxSizeKB ?? "";
    } else { // Reset if missing
        if (ui.minSizeInput) ui.minSizeInput.value = "";
        if (ui.maxSizeInput) ui.maxSizeInput.value = "";
    }

    // Output Options
    const outputDefaults = { // Define defaults for output options
        includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false,
        fileSeparator: "//--- File: {path} ---//", includeSizeMetadata: false,
        indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ",
        tokenLimit: null
    };
    const optionsToApply = config.outputOptions || {}; // Use empty object if missing
    Object.keys(outputDefaults).forEach(key => {
        const element = ui[`${key}Checkbox`] || ui[`${key}Input`]; // Find corresponding element (checkbox or input)
        if (element) {
            const value = optionsToApply[key] ?? outputDefaults[key]; // Use saved value or default
            if (element.type === 'checkbox') {
                element.checked = Boolean(value);
            } else {
                element.value = value ?? ""; // Use empty string for null/undefined values in inputs
            }
        }
    });

    reFilterCurrentTree(); // Apply the loaded filter settings to the tree
    checkTokenLimit();     // Update token limit warning based on loaded value
    closeCurrentlyOpenPanel(); // Close the panel after applying config
    console.log("Config applied successfully.");
}

/**
 * Invalidates the current preset selection in the dropdown.
 */
export function invalidatePresetSelection() {
    if (ui.filterPresetsSelect && ui.filterPresetsSelect.value !== "") {
        ui.filterPresetsSelect.value = "";
        if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn); // Hide delete button
    }
}

/**
 * Resets all configuration settings to their default values.
 */
export function handleResetSettings() {
    console.log('Resetting settings to default...');

    // Reset Common Exclusions
    const defaultCommonChecked = {
        commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true,
        commonExcludeVendor: true, commonExcludePycache: true, commonExcludeTarget: true,
        commonExcludeBuild: true, commonExcludeDist: true,
    };
    const commonExclusionPanel = ui.panelCommonExclusions;
    if (commonExclusionPanel) {
        commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox').forEach(cb => {
            cb.checked = defaultCommonChecked[cb.id] ?? false;
        });
    } else {
        ui.commonExclusionCheckboxes.forEach(cb => cb.checked = defaultCommonChecked[cb.id] ?? false);
    }

    // Reset Custom Patterns State & Render
    setState({ customExclusionPatterns: [], customIncludePatterns: [] });
    renderCustomPatterns();

    // Reset Presets Dropdown Visual State
    if (ui.filterPresetsSelect) ui.filterPresetsSelect.value = "";
    if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);
    // Note: Does not delete saved presets, just resets UI selection

    // Reset Size Filters
    if (ui.minSizeInput) ui.minSizeInput.value = "";
    if (ui.maxSizeInput) ui.maxSizeInput.value = "";

    // Reset Output Options
    if (ui.includeIndexCheckbox) ui.includeIndexCheckbox.checked = true;
    if (ui.addLineNumbersCheckbox) ui.addLineNumbersCheckbox.checked = false;
    if (ui.wrapCodeBlocksCheckbox) ui.wrapCodeBlocksCheckbox.checked = true;
    if (ui.skipBinaryContentCheckbox) ui.skipBinaryContentCheckbox.checked = false;
    if (ui.fileSeparatorInput) ui.fileSeparatorInput.value = "//--- File: {path} ---//";
    if (ui.includeSizeMetadataCheckbox) ui.includeSizeMetadataCheckbox.checked = false;
    if (ui.indexBranchInput) ui.indexBranchInput.value = "├── ";
    if (ui.indexEndInput) ui.indexEndInput.value = "└── ";
    if (ui.indexPipeInput) ui.indexPipeInput.value = "│   ";
    if (ui.indexSpaceInput) ui.indexSpaceInput.value = "    ";
    if (ui.tokenLimitInput) ui.tokenLimitInput.value = "";

    // Reset Show Excluded State and Button Appearance
    const defaultShowExcluded = false; // Default is usually to hide excluded
    setState({ showExcludedFiles: defaultShowExcluded });
    updateToggleShowExcludedButton(defaultShowExcluded); // Update button visual state

    // Apply Changes
    reFilterCurrentTree();
    resetCountsAndWarning();

    // Feedback
    if (ui.resetSettingsBtn) showTemporaryFeedback(ui.resetSettingsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Reset!', 1500);

    // Refresh icons if needed (might be handled by specific resets)
    if (typeof lucide !== 'undefined') lucide.createIcons({ attrs: { 'stroke-width': 1.5 } });
    console.log('Settings reset complete.');
}