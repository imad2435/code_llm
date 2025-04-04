// File: code_llm/js/config/settings.js - UPDATED

import { setState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
import * as ui from '../uiElements.js';
import { renderCustomPatterns } from './patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { checkTokenLimit, resetCountsAndWarning } from '../core/textGeneration.js';
import { hideElement, showTemporaryFeedback, setButtonDisabledState } from '../ui/helpers.js'; // Added setButtonDisabledState
import { populatePresetDropdown } from './presets.js';
import { closeCurrentlyOpenPanel } from '../ui/panels.js'; // Added

export function getCurrentConfig() {
    const config = {
        version: 1,
        // Common Exclusions: Query checkboxes within the panel when function is called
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
    };
    // Query common exclusion checkboxes dynamically inside their panel context
    const commonExclusionPanel = ui.panelCommonExclusions;
    if (commonExclusionPanel) {
        commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox').forEach(cb => {
            if (cb.id) config.commonExclusions[cb.id] = cb.checked;
        });
    } else {
        // Fallback to initial query if panel not found (less ideal)
        ui.commonExclusionCheckboxes.forEach(cb => {
            if (cb.id) config.commonExclusions[cb.id] = cb.checked;
        });
    }

    return config;
}

export function applyLoadedConfig(config) {
    // Common Exclusions
    const commonExclusionPanel = ui.panelCommonExclusions;
    if (commonExclusionPanel) {
        commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox').forEach(cb => {
            if (cb.id) {
                cb.checked = config.commonExclusions?.[cb.id] ?? false; // Use default false if not found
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
    renderCustomPatterns(); // Assumes renderCustomPatterns targets elements in its panel

    // Size Filters
    if (config.filterOptions) {
        if (ui.minSizeInput) ui.minSizeInput.value = config.filterOptions.minSizeKB ?? "";
        if (ui.maxSizeInput) ui.maxSizeInput.value = config.filterOptions.maxSizeKB ?? "";
    } else {
        if (ui.minSizeInput) ui.minSizeInput.value = "";
        if (ui.maxSizeInput) ui.maxSizeInput.value = "";
    }

    // Output Options
    if (config.outputOptions) {
        if (ui.includeIndexCheckbox) ui.includeIndexCheckbox.checked = config.outputOptions.includeIndex ?? true;
        if (ui.addLineNumbersCheckbox) ui.addLineNumbersCheckbox.checked = config.outputOptions.addLineNumbers ?? false;
        if (ui.wrapCodeBlocksCheckbox) ui.wrapCodeBlocksCheckbox.checked = config.outputOptions.wrapCodeBlocks ?? true;
        if (ui.skipBinaryContentCheckbox) ui.skipBinaryContentCheckbox.checked = config.outputOptions.skipBinaryContent ?? false;
        if (ui.fileSeparatorInput) ui.fileSeparatorInput.value = config.outputOptions.fileSeparator ?? "//--- File: {path} ---//";
        if (ui.includeSizeMetadataCheckbox) ui.includeSizeMetadataCheckbox.checked = config.outputOptions.includeSizeMetadata ?? false;
        if (ui.indexBranchInput) ui.indexBranchInput.value = config.outputOptions.indexBranch ?? "├── ";
        if (ui.indexEndInput) ui.indexEndInput.value = config.outputOptions.indexEnd ?? "└── ";
        if (ui.indexPipeInput) ui.indexPipeInput.value = config.outputOptions.indexPipe ?? "│   ";
        if (ui.indexSpaceInput) ui.indexSpaceInput.value = config.outputOptions.indexSpace ?? "    ";
        if (ui.tokenLimitInput) ui.tokenLimitInput.value = config.outputOptions.tokenLimit ?? "";
    } else {
        // Apply defaults if outputOptions section is missing in config
        if (ui.includeIndexCheckbox) ui.includeIndexCheckbox.checked = true;
        if (ui.addLineNumbersCheckbox) ui.addLineNumbersCheckbox.checked = false;
        // ... reset all output options to default ...
        if (ui.tokenLimitInput) ui.tokenLimitInput.value = "";
    }

    reFilterCurrentTree();
    checkTokenLimit();
    closeCurrentlyOpenPanel(); // Close panel after applying config
}

export function invalidatePresetSelection() {
    if (ui.filterPresetsSelect && ui.filterPresetsSelect.value !== "") {
        ui.filterPresetsSelect.value = "";
        // Hide delete button if it's visible (logic moved from preset change handler)
        if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);
    }
}

export function handleResetSettings() {
    console.log('Resetting settings to default...');

    // Reset Common Exclusions
    const defaultCommonChecked = {
        commonExcludeIdea: true,
        commonExcludeVscode: true,
        commonExcludeNodeModules: true,
        commonExcludeVendor: false,
        commonExcludePycache: true,
        commonExcludeTarget: true,
        commonExcludeBuild: true,
        commonExcludeDist: true,
    };
    const commonExclusionPanel = ui.panelCommonExclusions;
    if (commonExclusionPanel) {
        commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox').forEach(cb => {
            cb.checked = defaultCommonChecked[cb.id] ?? false; // Set based on defaults map
        });
    } else {
        // Fallback - Less reliable if panel structure changes
        ui.commonExclusionCheckboxes.forEach(cb => {
            cb.checked = defaultCommonChecked[cb.id] ?? false;
        });
    }


    // Reset Custom Patterns
    setState({ customExclusionPatterns: [], customIncludePatterns: [] });
    renderCustomPatterns(); // Renders empty lists in the panel

    // Reset Presets Dropdown
    if (ui.filterPresetsSelect) ui.filterPresetsSelect.value = "";
    if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn); // Ensure delete is hidden
    // populatePresetDropdown(); // Repopulate might be needed if custom presets were deleted conceptually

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

    reFilterCurrentTree(); // Apply default filters
    resetCountsAndWarning(); // Reset output counts

    // Feedback and close panel
    if (ui.resetSettingsBtn) showTemporaryFeedback(ui.resetSettingsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Reset!', 1500);
    // Close panel if open (optional, maybe keep it open after reset?)
    // closeCurrentlyOpenPanel();

    if (typeof lucide !== 'undefined') lucide.createIcons(); // Refresh icons if needed
    console.log('Settings reset complete.');
}