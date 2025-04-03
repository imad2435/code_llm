/* eslint-disable no-undef */
// File: code_llm/js/config/settings.js
import { setState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
import * as ui from '../uiElements.js';
import { renderCustomPatterns } from './patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { checkTokenLimit, resetCountsAndWarning } from '../core/textGeneration.js';
import { hideElement, showTemporaryFeedback } from '../ui/helpers.js';
import { populatePresetDropdown } from './presets.js';

export function getCurrentConfig() {
    const config = {
        version: 1,
        commonExclusions: {},
        customExclusions: [...getCustomExclusionPatterns()],
        customInclusions: [...getCustomIncludePatterns()],
        filterOptions: {
            minSizeKB: ui.minSizeInput.value ? parseInt(ui.minSizeInput.value, 10) : null,
            maxSizeKB: ui.maxSizeInput.value ? parseInt(ui.maxSizeInput.value, 10) : null,
        },
        outputOptions: {
            includeIndex: ui.includeIndexCheckbox.checked,
            addLineNumbers: ui.addLineNumbersCheckbox.checked,
            wrapCodeBlocks: ui.wrapCodeBlocksCheckbox.checked,
            skipBinaryContent: ui.skipBinaryContentCheckbox.checked,
            fileSeparator: ui.fileSeparatorInput.value,
            includeSizeMetadata: ui.includeSizeMetadataCheckbox.checked,
            indexBranch: ui.indexBranchInput.value,
            indexEnd: ui.indexEndInput.value,
            indexPipe: ui.indexPipeInput.value,
            indexSpace: ui.indexSpaceInput.value,
            tokenLimit: ui.tokenLimitInput.value ? parseInt(ui.tokenLimitInput.value, 10) : null
        }
    };
    ui.commonExclusionCheckboxes.forEach(cb => {
        config.commonExclusions[cb.id] = cb.checked;
    });
    return config;
}

export function applyLoadedConfig(config) {
    ui.commonExclusionCheckboxes.forEach(cb => {
        cb.checked = config.commonExclusions?.[cb.id] ?? false;
    });

    setState({
        customExclusionPatterns: Array.isArray(config.customExclusions) ? [...config.customExclusions].sort() : [],
        customIncludePatterns: Array.isArray(config.customInclusions) ? [...config.customInclusions].sort() : []
    });
    renderCustomPatterns();

    if (config.filterOptions) {
        ui.minSizeInput.value = config.filterOptions.minSizeKB ?? "";
        ui.maxSizeInput.value = config.filterOptions.maxSizeKB ?? "";
    } else {
        ui.minSizeInput.value = "";
        ui.maxSizeInput.value = "";
    }

    if (config.outputOptions) {
        ui.includeIndexCheckbox.checked = config.outputOptions.includeIndex ?? true;
        ui.addLineNumbersCheckbox.checked = config.outputOptions.addLineNumbers ?? false;
        ui.wrapCodeBlocksCheckbox.checked = config.outputOptions.wrapCodeBlocks ?? true;
        ui.skipBinaryContentCheckbox.checked = config.outputOptions.skipBinaryContent ?? false;
        ui.fileSeparatorInput.value = config.outputOptions.fileSeparator ?? "//--- File: {path} ---//";
        ui.includeSizeMetadataCheckbox.checked = config.outputOptions.includeSizeMetadata ?? false;
        ui.indexBranchInput.value = config.outputOptions.indexBranch ?? "├── ";
        ui.indexEndInput.value = config.outputOptions.indexEnd ?? "└── ";
        ui.indexPipeInput.value = config.outputOptions.indexPipe ?? "│   ";
        ui.indexSpaceInput.value = config.outputOptions.indexSpace ?? "    ";
        ui.tokenLimitInput.value = config.outputOptions.tokenLimit ?? "";
    } else {
        ui.includeIndexCheckbox.checked = true;
        ui.addLineNumbersCheckbox.checked = false;
        ui.wrapCodeBlocksCheckbox.checked = true;
        ui.skipBinaryContentCheckbox.checked = false;
        ui.fileSeparatorInput.value = "//--- File: {path} ---//";
        ui.includeSizeMetadataCheckbox.checked = false;
        ui.indexBranchInput.value = "├── ";
        ui.indexEndInput.value = "└── ";
        ui.indexPipeInput.value = "│   ";
        ui.indexSpaceInput.value = "    ";
        ui.tokenLimitInput.value = "";
    }

    reFilterCurrentTree();
    checkTokenLimit();
}

export function invalidatePresetSelection() {
    if (ui.filterPresetsSelect.value !== "") {
        ui.filterPresetsSelect.value = "";
        hideElement(ui.deletePresetContainer);
    }
}

export function handleResetSettings() {
    console.log('Resetting settings to default...');
    ui.commonExclusionCheckboxes.forEach(cb => { cb.checked = true; });
    setState({ customExclusionPatterns: [], customIncludePatterns: [] });
    renderCustomPatterns();

    ui.filterPresetsSelect.value = "";
    hideElement(ui.deletePresetContainer);
    populatePresetDropdown(); // Repopulate to remove potential user preset selection highlight

    ui.minSizeInput.value = "";
    ui.maxSizeInput.value = "";

    ui.includeIndexCheckbox.checked = true;
    ui.addLineNumbersCheckbox.checked = false;
    ui.wrapCodeBlocksCheckbox.checked = true;
    ui.skipBinaryContentCheckbox.checked = false;
    ui.fileSeparatorInput.value = "//--- File: {path} ---//";
    ui.includeSizeMetadataCheckbox.checked = false;
    ui.indexBranchInput.value = "├── ";
    ui.indexEndInput.value = "└── ";
    ui.indexPipeInput.value = "│   ";
    ui.indexSpaceInput.value = "    ";
    ui.tokenLimitInput.value = "";

    reFilterCurrentTree();
    resetCountsAndWarning();

    showTemporaryFeedback(ui.resetSettingsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Reset!', 1500);
    if (typeof lucide !== 'undefined') lucide.createIcons();
}