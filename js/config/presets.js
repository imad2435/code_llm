// File: code_llm/js/config/presets.js

import { builtInPresets } from './presetsData.js';
import { getState } from '../state.js';
import * as ui from '../uiElements.js';
import { applyLoadedConfig, invalidatePresetSelection } from './settings.js';
import { showElement, hideElement, displayError, showTemporaryFeedback } from '../ui/helpers.js';
import { closeCurrentlyOpenPanel } from '../ui/panels.js';
import { playSound } from '../core/audioManager.js';

/**
 * Retrieves saved user presets from localStorage.
 * @returns {object} An object where keys are preset names and values are config objects.
 */
function getSavedPresets() {
    const { USER_PRESET_PREFIX } = getState();
    const presets = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith(USER_PRESET_PREFIX)) {
            try {
                const name = key.substring(USER_PRESET_PREFIX.length);
                const config = JSON.parse(localStorage.getItem(key));
                if (config && config.version === 1 && typeof config.outputOptions === 'object') {
                    presets[name] = config;
                } else {
                    console.warn(`Ignoring invalid or outdated preset: ${key}`);
                }
            } catch (e) {
                console.warn(`Error parsing preset: ${key}`, e);
            }
        }
    }
    return presets;
}

/**
 * Populates the preset selection dropdown with built-in and user-saved presets.
 */
export function populatePresetDropdown() {
    if (!ui.filterPresetsSelect) return;
    ui.filterPresetsSelect.innerHTML = '';

    const defaultOption = document.createElement('option');
    defaultOption.value = "";
    defaultOption.textContent = "-- Select Preset --";
    ui.filterPresetsSelect.appendChild(defaultOption);

    // Built-in Presets
    const builtInGroup = document.createElement('optgroup');
    builtInGroup.label = "Built-in Presets";
    Object.entries(builtInPresets).forEach(([key, preset]) => {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = preset.name;
        option.dataset.type = 'builtin';
        builtInGroup.appendChild(option);
    });
    ui.filterPresetsSelect.appendChild(builtInGroup);

    // User Presets
    const userPresets = getSavedPresets();
    if (Object.keys(userPresets).length > 0) {
        const userGroup = document.createElement('optgroup');
        userGroup.label = "My Presets";
        Object.entries(userPresets)
            .sort((a, b) => a[0].localeCompare(b[0]))
            .forEach(([name, config]) => {
                const option = document.createElement('option');
                option.value = name;
                option.textContent = name;
                option.dataset.type = 'custom';
                userGroup.appendChild(option);
            });
        ui.filterPresetsSelect.appendChild(userGroup);
    }
    if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);
}

/**
 * Handles the selection change event for the preset dropdown.
 * Loads and applies the selected preset configuration.
 * @param {Event} event - The change event object.
 */
export function handlePresetChange(event) {
    const selectedValue = event.target.value;
    const selectedOption = event.target.selectedOptions?.[0];

    if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);

    if (!selectedValue || !selectedOption) return;

    let configToLoad = null;
    const presetType = selectedOption.dataset.type;

    try {
        if (presetType === 'builtin') {
            configToLoad = builtInPresets[selectedValue]?.config;
        } else if (presetType === 'custom') {
            const savedPresets = getSavedPresets();
            configToLoad = savedPresets[selectedValue];
            if (ui.deletePresetBtn) showElement(ui.deletePresetBtn, 'inline-flex');
        }

        if (configToLoad) {
            playSound('config_load');
            applyLoadedConfig(configToLoad);
            console.log(`Applied ${presetType} preset: ${selectedValue}`);
        } else {
            throw new Error(`Configuration not found for preset: ${selectedValue}`);
        }
    } catch (error) {
        console.error(`Error loading preset: ${selectedValue}`, error);
        displayError(`Could not load preset: ${error.message}`);
        playSound('ui_error');
        event.target.value = "";
        if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);
    }
}

/**
 * Handles the click event to save the current configuration as a user preset.
 * Prompts the user for a preset name.
 * @param {Function} getCurrentConfigFunc - A function that returns the current configuration object.
 */
export function handleSavePreset(getCurrentConfigFunc) {
    if (!ui.savePresetBtn) return;
    playSound('click_confirm'); // Play sound immediately

    const currentConfig = getCurrentConfigFunc();
    const currentPresetName = ui.filterPresetsSelect?.selectedOptions?.[0]?.dataset?.type === 'custom' ? ui.filterPresetsSelect.value : "";
    const presetName = prompt("Enter a name for this preset configuration:", currentPresetName);

    if (!presetName || presetName.trim().length === 0) {
        console.warn("Preset save cancelled: No name provided.");
        playSound('click_subtle', 0.5); // Cancellation sound
        return;
    }
    const { USER_PRESET_PREFIX } = getState();
    const trimmedName = presetName.trim();
    const storageKey = USER_PRESET_PREFIX + trimmedName;

    if (localStorage.getItem(storageKey)) {
        if (!confirm(`A preset named "${trimmedName}" already exists. Overwrite it?`)) {
            playSound('click_subtle', 0.5); // Cancellation sound
            return;
        }
    }

    try {
        const configToSave = { ...currentConfig, version: 1, savedAt: new Date().toISOString() };
        localStorage.setItem(storageKey, JSON.stringify(configToSave));

        const previouslySelected = ui.filterPresetsSelect ? ui.filterPresetsSelect.value : null;
        populatePresetDropdown();
        if (ui.filterPresetsSelect) {
            ui.filterPresetsSelect.value = trimmedName;
            if (ui.deletePresetBtn) showElement(ui.deletePresetBtn, 'inline-flex');
        }

        playSound('config_save'); // Play success sound
        showTemporaryFeedback(ui.savePresetBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Saved!', 1500);
    } catch (error) {
        console.error("Error saving preset:", error);
        displayError("Could not save preset. Storage might be full.", error);
        playSound('ui_error');
    } finally {
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
}

/**
 * Handles the click event to delete the currently selected custom preset.
 */
export function handleDeletePreset() {
    if (!ui.deletePresetBtn || !ui.filterPresetsSelect) return;

    const selectedValue = ui.filterPresetsSelect.value;
    const selectedOption = ui.filterPresetsSelect.selectedOptions?.[0];

    if (!selectedValue || selectedOption?.dataset.type !== 'custom') {
        console.warn("Delete cancelled: No custom preset selected.");
        playSound('click_subtle', 0.5);
        return;
    }

    if (confirm(`Are you sure you want to delete the preset "${selectedValue}"?`)) {
        const { USER_PRESET_PREFIX } = getState();
        const storageKey = USER_PRESET_PREFIX + selectedValue;
        try {
            localStorage.removeItem(storageKey);
            populatePresetDropdown();
            hideElement(ui.deletePresetBtn);
            playSound('config_delete');
            console.log(`Deleted preset: ${selectedValue}`);
        } catch (error) {
            console.error("Error deleting preset:", error);
            displayError("Could not delete preset.", error);
            playSound('ui_error');
        }
    } else {
        playSound('click_subtle', 0.5); // Cancellation sound
    }
}

/**
 * Handles the click event for the 'Load File' button, triggering the file input.
 */
export function handleLoadConfigClick() {
    if (ui.loadConfigFileInput) {
        ui.loadConfigFileInput.click();
    } else {
        console.error("Load config file input not found.");
    }
}

/**
 * Handles the file selection event when a configuration file is chosen.
 * Reads, parses, and applies the configuration from the JSON file.
 * @param {Event} event - The change event object from the file input.
 */
export function handleLoadConfigFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (e) => {
        try {
            const config = JSON.parse(e.target.result);
            if (config?.version === 1 && typeof config.outputOptions === 'object') {
                applyLoadedConfig(config);
                invalidatePresetSelection();
                playSound('config_load');
                if (ui.loadConfigBtn) showTemporaryFeedback(ui.loadConfigBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Loaded!', 1500);
            } else {
                throw new Error("Invalid or outdated configuration file format.");
            }
        } catch (error) {
            console.error("Error loading config:", error);
            displayError(`Failed to load config: ${error.message}`, error);
            playSound('ui_error');
        } finally {
            if (typeof lucide !== 'undefined') lucide.createIcons();
            event.target.value = '';
        }
    };
    reader.onerror = (e) => {
        displayError("Error reading file.", e.target.error);
        playSound('ui_error');
        event.target.value = '';
    };
    reader.readAsText(file);
}