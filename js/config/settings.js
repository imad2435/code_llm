// File: code_llm/js/config/settings.js - FINAL with Metadata Options

import { setState, getState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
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
            // General
            includeIndex: ui.includeIndexCheckbox?.checked ?? true,
            addLineNumbers: ui.addLineNumbersCheckbox?.checked ?? false,
            wrapCodeBlocks: ui.wrapCodeBlocksCheckbox?.checked ?? true,
            skipBinaryContent: ui.skipBinaryContentCheckbox?.checked ?? false,
            // Metadata Injection
            injectLineCount: ui.injectLineCountCheckbox?.checked ?? false,
            injectTokenCount: ui.injectTokenCountCheckbox?.checked ?? false,
            // Separator
            fileSeparator: ui.fileSeparatorInput?.value ?? "//--- File: {path} ---//",
            includeSizeMetadata: ui.includeSizeMetadataCheckbox?.checked ?? false, // Controls {size}
            // Index Chars
            indexBranch: ui.indexBranchInput?.value ?? "├── ",
            indexEnd: ui.indexEndInput?.value ?? "└── ",
            indexPipe: ui.indexPipeInput?.value ?? "│   ",
            indexSpace: ui.indexSpaceInput?.value ?? "    ",
            // Limit
            tokenLimit: ui.tokenLimitInput?.value ? parseInt(ui.tokenLimitInput.value, 10) : null,
        }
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
        console.warn("Could not find common exclusions panel, using fallback query.");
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
    const commonDefaults = { // Define defaults here or import if refactored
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
        injectLineCount: false, injectTokenCount: false, // NEW Metadata Defaults
        fileSeparator: "//--- File: {path} ---//", includeSizeMetadata: false,
        indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ",
        tokenLimit: null
    };
    const optionsToApply = config.outputOptions || {}; // Use empty object if missing
    Object.keys(outputDefaults).forEach(key => {
        // Construct potential element IDs dynamically
        const checkboxId = `${key}Checkbox`;
        const inputId = `${key}Input`;
        // Check if the element exists in the uiElements module
        const element = ui[checkboxId] || ui[inputId];

        if (element) {
            const value = optionsToApply[key] ?? outputDefaults[key]; // Use saved value or default
            if (element.type === 'checkbox') {
                element.checked = Boolean(value);
            } else {
                // Handle potential null value for tokenLimit input
                element.value = (value === null || value === undefined) ? "" : value;
            }
        } else {
            // Warn if a UI element defined in defaults isn't found - might indicate mismatch
            // console.warn(`UI element for output option '${key}' not found during apply.`);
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
        // Fallback query
        ui.commonExclusionCheckboxes.forEach(cb => cb.checked = defaultCommonChecked[cb.id] ?? false);
        console.warn("Could not find common exclusions panel during reset, using fallback.");
    }

    // Reset Custom Patterns State & Render
    setState({ customExclusionPatterns: [], customIncludePatterns: [] });
    renderCustomPatterns(); // Renders empty lists in the panel

    // Reset Presets Dropdown Visual State
    if (ui.filterPresetsSelect) ui.filterPresetsSelect.value = "";
    if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);

    // Reset Size Filters
    if (ui.minSizeInput) ui.minSizeInput.value = "";
    if (ui.maxSizeInput) ui.maxSizeInput.value = "";

    // Reset Output Options (including new metadata)
    if (ui.includeIndexCheckbox) ui.includeIndexCheckbox.checked = true;
    if (ui.addLineNumbersCheckbox) ui.addLineNumbersCheckbox.checked = false;
    if (ui.wrapCodeBlocksCheckbox) ui.wrapCodeBlocksCheckbox.checked = true;
    if (ui.skipBinaryContentCheckbox) ui.skipBinaryContentCheckbox.checked = false;
    if (ui.injectLineCountCheckbox) ui.injectLineCountCheckbox.checked = false; // Default OFF
    if (ui.injectTokenCountCheckbox) ui.injectTokenCountCheckbox.checked = false; // Default OFF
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

    // Apply Changes (Refilter tree based on now-default settings)
    reFilterCurrentTree();
    // Reset counts displayed in UI
    resetCountsAndWarning();

    // Feedback
    if (ui.resetSettingsBtn) showTemporaryFeedback(ui.resetSettingsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Reset!', 1500);

    // Close any open panel after reset
    closeCurrentlyOpenPanel();

    // Refresh icons if needed
    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); }
        catch (e) { console.error("Lucide error during reset:", e); }
    }
    console.log('Settings reset complete.');
}