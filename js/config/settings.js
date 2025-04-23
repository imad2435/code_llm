// File: code_llm/js/config/settings.js

import { setState, getState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
import * as ui from '../uiElements.js';
import { renderCustomPatterns } from './patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { checkTokenLimit, resetCountsAndWarning } from '../core/textGeneration.js';
import { hideElement, showTemporaryFeedback } from '../ui/helpers.js';
import { populatePresetDropdown } from './presets.js';
import { closeCurrentlyOpenPanel } from '../ui/panels.js';
import { updateToggleShowExcludedButton, updateExclusionCardVisuals, updateToggleCardVisuals } from '../handlers/eventListeners.js';
import { SEPARATOR_PRESETS } from './separatorPresets.js';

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
            stripComments: ui.stripCommentsCheckbox?.checked ?? false,
            minifyCode: ui.minifyCodeCheckbox?.checked ?? false,
            injectLanguageHint: ui.injectLanguageHintCheckbox?.checked ?? false,
            injectLineCount: ui.injectLineCountCheckbox?.checked ?? false,
            injectCharCount: ui.injectCharCountCheckbox?.checked ?? false,
            injectTokenCount: ui.injectTokenCountCheckbox?.checked ?? false,
            metadataStyle: ui.metadataCommentStyleSelect?.value ?? 'code',
            fileSeparator: ui.fileSeparatorInput?.value ?? SEPARATOR_PRESETS.default,
            includeSizeMetadata: ui.includeSizeMetadataCheckbox?.checked ?? false,
            indexFormat: ui.indexFormatSelect?.value ?? 'Tree',
            indexBranch: ui.indexBranchInput?.value ?? "├── ",
            indexEnd: ui.indexEndInput?.value ?? "└── ",
            indexPipe: ui.indexPipeInput?.value ?? "│   ",
            indexSpace: ui.indexSpaceInput?.value ?? "    ",
            tokenLimit: ui.tokenLimitInput?.value ? parseInt(ui.tokenLimitInput.value, 10) : null,
            optimizeSizeLimitKB: ui.optimizeSizeLimitKBInput?.value ? parseInt(ui.optimizeSizeLimitKBInput.value, 10) : null,
        }
    };

    const commonExclusionPanel = ui.panelCommonExclusions;
    // Now we just record the state of the UI checkboxes directly.
    // The filtering logic will interpret 'commonExcludeVenv' to mean multiple patterns.
    const commonCheckboxes = commonExclusionPanel ? commonExclusionPanel.querySelectorAll('.common-exclusion-checkbox') : [];
    commonCheckboxes.forEach(cb => { if (cb.id) config.commonExclusions[cb.id] = cb.checked; });
    if (Object.keys(config.commonExclusions).length === 0) {
        console.warn("Could not find common exclusions checkboxes during getCurrentConfig.");
        console.warn("Could not find common exclusions checkboxes during getCurrentConfig.");
    }

    return config;
}

/**
 * Applies a loaded configuration (from preset or file) to the UI.
 * @param {object} config - The configuration object to apply.
 */
export function applyLoadedConfig(config) {
    console.log("Applying loaded config:", config);

    const commonExclusionPanel = ui.panelCommonExclusions;
    const commonDefaults = {
        commonExcludeIdea: true,
        commonExcludeVscode: true,
        commonExcludeNodeModules: true,
        commonExcludeVendor: true,
        commonExcludePycache: true,
        commonExcludeTarget: true,
        commonExcludeBuild: true,
        commonExcludeDist: true,
        commonExcludeVenv: true,
        commonExcludeGit: true,
        commonExcludeCoverage: true,
        commonExcludeLogs: true,
        commonExcludeTmp: true,
        commonExcludeDSStore: true,
        commonExcludeThumbsDB: true,
    };
    if (commonExclusionPanel) {
        commonExclusionPanel.querySelectorAll('.exclusion-card').forEach(card => {
            const checkboxId = card.dataset.target; // e.g., "commonExcludeVenv"
            const checkbox = checkboxId ? commonExclusionPanel.querySelector(`#${checkboxId}`) : null;
            if (checkbox && checkbox.id) {
                // Check if the specific ID exists in the loaded config, otherwise use the default
                checkbox.checked = config.commonExclusions?.[checkbox.id] ?? (commonDefaults[checkbox.id] ?? false);
                updateExclusionCardVisuals(card, checkbox.checked);
            }
        });
    } else {
        console.warn("Common exclusions panel not found during apply config.");
    }

    setState({
        customExclusionPatterns: Array.isArray(config.customExclusions) ? [...config.customExclusions].sort() : [],
        customIncludePatterns: Array.isArray(config.customInclusions) ? [...config.customInclusions].sort() : []
    });
    renderCustomPatterns();

    if (config.filterOptions) {
        if (ui.minSizeInput) ui.minSizeInput.value = config.filterOptions.minSizeKB ?? "";
        if (ui.maxSizeInput) ui.maxSizeInput.value = config.filterOptions.maxSizeKB ?? "";
    } else {
        if (ui.minSizeInput) ui.minSizeInput.value = "";
        if (ui.maxSizeInput) ui.maxSizeInput.value = "";
    }

    const outputOptionsPanel = ui.panelOutputOptions;
    const outputDefaults = {
        includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false,
        stripComments: false, minifyCode: false,
        injectLanguageHint: false, injectLineCount: false, injectCharCount: false, injectTokenCount: false,
        metadataStyle: 'code',
        fileSeparator: SEPARATOR_PRESETS.default, includeSizeMetadata: false,
        indexFormat: 'Tree',
        indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ",
        tokenLimit: null,
        optimizeSizeLimitKB: null,
    };
    const optionsToApply = config.outputOptions || {};

    Object.keys(outputDefaults).forEach(key => {
        if (key === 'runFormatter') return;

        const checkboxId = `${key}Checkbox`;
        const inputId = `${key}Input`;
        const selectId = `${key}Select`;
        const uiKey = Object.keys(ui).find(k => k.toLowerCase() === checkboxId.toLowerCase() || k.toLowerCase() === inputId.toLowerCase() || k.toLowerCase() === selectId.toLowerCase());
        const element = uiKey ? ui[uiKey] : document.getElementById(key);

        if (element) {
            const value = optionsToApply[key] ?? outputDefaults[key];
            const card = outputOptionsPanel?.querySelector(`.toggle-card[data-target="${element.id}"]`);

            if (element.type === 'checkbox') {
                element.checked = Boolean(value);
                if (card) { updateToggleCardVisuals(card, element.checked); }
            } else if (element.tagName.toLowerCase() === 'select') {
                element.value = value;
                if (element.value !== value) {
                    element.value = outputDefaults[key];
                }
                if (element.id === 'fileSeparatorPresetSelect') {
                    const separatorString = optionsToApply.fileSeparator ?? outputDefaults.fileSeparator;
                    let matchedPreset = 'custom';
                    for (const [presetKey, presetValue] of Object.entries(SEPARATOR_PRESETS)) {
                        if (presetValue === separatorString) {
                            matchedPreset = presetKey;
                            break;
                        }
                    }
                    element.value = matchedPreset;
                }
            } else {
                element.value = (value === null || value === undefined) ? "" : value;
            }
        } else {
            // Clarification comment needed here as optimizeTokenLimit is intentionally ignored
            if (key !== 'optimizeTokenLimit') { // WARNING: optimizeTokenLimit is currently ignored
                console.warn(`UI element for output option '${key}' not found.`);
            }
        }
    });

    if (ui.includeIndexCheckbox && ui.indexOptionsContainer) {
        ui.indexOptionsContainer.style.display = ui.includeIndexCheckbox.checked ? 'block' : 'none';
    }
    if (ui.indexFormatSelect && ui.indexCharsContainer) {
        ui.indexCharsContainer.style.display = ui.indexFormatSelect.value === 'Tree' ? 'block' : 'none';
    }

    reFilterCurrentTree();
    checkTokenLimit();
    closeCurrentlyOpenPanel();
    console.log("Config applied successfully.");
}


/**
 * Invalidates the current preset selection in the dropdown.
 */
export function invalidatePresetSelection() {
    if (ui.filterPresetsSelect && ui.filterPresetsSelect.value !== "") {
        ui.filterPresetsSelect.value = "";
        if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);
    }
    if (ui.fileSeparatorPresetSelect && ui.fileSeparatorPresetSelect.value !== 'custom') {
        const currentInput = ui.fileSeparatorInput?.value;
        const presetValue = SEPARATOR_PRESETS[ui.fileSeparatorPresetSelect.value];
        if (currentInput !== presetValue) {
            ui.fileSeparatorPresetSelect.value = 'custom';
        }
    }
}

/**
 * Resets all configuration settings to their default values.
 */
export function handleResetSettings() {
    console.log('Resetting settings to default...');

    const defaultCommonChecked = {
        commonExcludeIdea: true,
        commonExcludeVscode: true,
        commonExcludeNodeModules: true,
        commonExcludeVendor: true,
        commonExcludePycache: true,
        commonExcludeTarget: true,
        commonExcludeBuild: true,
        commonExcludeDist: true,
        commonExcludeVenv: true,
        commonExcludeGit: true,
        commonExcludeCoverage: true,
        commonExcludeLogs: true,
        commonExcludeTmp: true,
        commonExcludeDSStore: true,
        commonExcludeThumbsDB: true,
    };
    const commonExclusionPanel = ui.panelCommonExclusions;
    if (commonExclusionPanel) {
        commonExclusionPanel.querySelectorAll('.exclusion-card').forEach(card => {
            const checkboxId = card.dataset.target;
            const checkbox = checkboxId ? commonExclusionPanel.querySelector(`#${checkboxId}`) : null;
            if (checkbox && checkbox.id) {
                checkbox.checked = defaultCommonChecked[checkbox.id] ?? false;
                updateExclusionCardVisuals(card, checkbox.checked);
            }
        });
    } else {
        console.warn("Could not find common exclusions panel during reset.");
    }

    setState({ customExclusionPatterns: [], customIncludePatterns: [] });
    renderCustomPatterns();

    if (ui.filterPresetsSelect) ui.filterPresetsSelect.value = "";
    if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);

    if (ui.minSizeInput) ui.minSizeInput.value = "";
    if (ui.maxSizeInput) ui.maxSizeInput.value = "";

    const outputOptionsPanel = ui.panelOutputOptions;
    if (outputOptionsPanel) {
        const cardCheckboxes = [
            ui.includeIndexCheckbox, ui.addLineNumbersCheckbox, ui.wrapCodeBlocksCheckbox,
            ui.skipBinaryContentCheckbox,
            ui.stripCommentsCheckbox, ui.minifyCodeCheckbox,
            ui.injectLanguageHintCheckbox, ui.injectLineCountCheckbox,
            ui.injectCharCountCheckbox, ui.injectTokenCountCheckbox, ui.includeSizeMetadataCheckbox
        ];
        const cardDefaults = {
            includeIndex: true, addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false,
            stripComments: false, minifyCode: false,
            injectLanguageHint: false, injectLineCount: false, injectCharCount: false, injectTokenCount: false,
            includeSizeMetadata: false
        };
        cardCheckboxes.forEach(checkbox => {
            if (checkbox && checkbox.id) {
                const card = outputOptionsPanel.querySelector(`.toggle-card[data-target="${checkbox.id}"]`);
                const keyName = checkbox.id.replace('Checkbox', '');
                const defaultValue = cardDefaults[keyName] ?? false;
                checkbox.checked = defaultValue;
                if (card) updateToggleCardVisuals(card, defaultValue);
            }
        });
    } else { console.warn("Output Options panel not found during reset."); }

    if (ui.metadataCommentStyleSelect) ui.metadataCommentStyleSelect.value = 'code';
    if (ui.fileSeparatorPresetSelect) ui.fileSeparatorPresetSelect.value = 'default';
    if (ui.fileSeparatorInput) ui.fileSeparatorInput.value = SEPARATOR_PRESETS.default;
    if (ui.indexFormatSelect) ui.indexFormatSelect.value = 'Tree';
    if (ui.indexBranchInput) ui.indexBranchInput.value = "├── ";
    if (ui.indexEndInput) ui.indexEndInput.value = "└── ";
    if (ui.indexPipeInput) ui.indexPipeInput.value = "│   ";
    if (ui.indexSpaceInput) ui.indexSpaceInput.value = "    ";
    if (ui.tokenLimitInput) ui.tokenLimitInput.value = "";
    if (ui.optimizeSizeLimitKBInput) ui.optimizeSizeLimitKBInput.value = "";

    if (ui.includeIndexCheckbox && ui.indexOptionsContainer) {
        ui.indexOptionsContainer.style.display = ui.includeIndexCheckbox.checked ? 'block' : 'none';
    }
    if (ui.indexFormatSelect && ui.indexCharsContainer) {
        ui.indexCharsContainer.style.display = ui.indexFormatSelect.value === 'Tree' ? 'block' : 'none';
    }

    const defaultShowExcluded = false;
    setState({ showExcludedFiles: defaultShowExcluded });
    updateToggleShowExcludedButton(defaultShowExcluded);

    reFilterCurrentTree();
    resetCountsAndWarning();

    if (ui.resetSettingsBtn) showTemporaryFeedback(ui.resetSettingsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Reset!', 1500);

    closeCurrentlyOpenPanel();

    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); }
        catch (e) { console.error("Lucide error during reset:", e); }
    }
    console.log('Settings reset complete.');
}

/**
 * Exports the current configuration to a JSON file download.
 */
export function exportConfigToFile() {
    try {
        const currentConfig = getCurrentConfig();
        // Add timestamp to config object before exporting
        currentConfig.exportedAt = new Date().toISOString();
        const configString = JSON.stringify(currentConfig, null, 2); // Pretty print JSON
        const blob = new Blob([configString], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        // Generate filename with date/time
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        a.download = `codellm_config_${timestamp}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        console.log("Configuration exported successfully.");
        // Optional: Show feedback to user
        // showTemporaryFeedback(someButtonElement, 'Config Exported!', 1500); // Need a suitable element for feedback
    } catch (error) {
        console.error("Error exporting configuration:", error);
        displayError("Could not export configuration.", error);
    }
}

/**
 * Sets the maximum file size filter value and updates the UI/triggers refilter.
 * @param {number|null} sizeKB - The maximum size in KB, or null/empty to clear.
 */
export function setMaxFileSizeKB(sizeKB) {
    const value = (sizeKB === null || sizeKB === undefined || sizeKB === '') ? '' : parseInt(sizeKB, 10);

    if (isNaN(value) || value < 0) {
        console.warn(`Invalid max file size provided: ${sizeKB}`);
        return false;
    }

    if (ui.maxSizeInput) {
        const oldValue = ui.maxSizeInput.value;
        const newValueString = value === '' ? '' : String(value);
        if (oldValue !== newValueString) {
            ui.maxSizeInput.value = newValueString;
            // Trigger change event to update UI state and potentially refilter
            ui.maxSizeInput.dispatchEvent(new Event('change', { bubbles: true }));
            console.log(`Max file size filter set to: ${value === '' ? 'None' : value + ' KB'}`);
            return true;
        }
        return false;
    } else {
        console.error("Max size input element not found.");
        return false;
    }
}