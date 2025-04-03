/* eslint-disable no-undef */
// File: code_llm/js/config/presets.js
import { builtInPresets } from './presetsData.js';
import { getState } from '../state.js';
import * as ui from '../uiElements.js';
import { applyLoadedConfig, invalidatePresetSelection } from './settings.js';
import { showElement, hideElement, displayError, showTemporaryFeedback } from '../ui/helpers.js';

function getSavedPresets() {
    const { USER_PRESET_PREFIX } = getState();
    const presets = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith(USER_PRESET_PREFIX)) {
            try {
                const name = key.substring(USER_PRESET_PREFIX.length);
                const config = JSON.parse(localStorage.getItem(key));
                if (config && config.version === 1) {
                    presets[name] = config;
                } else {
                    console.warn(`Ignoring invalid preset: ${key}`);
                }
            } catch (e) {
                console.warn(`Error parsing preset: ${key}`, e);
            }
        }
    }
    return presets;
}

export function populatePresetDropdown() {
    ui.filterPresetsSelect.innerHTML = ''; // Clear existing options
    const defaultOption = document.createElement('option');
    defaultOption.value = "";
    defaultOption.textContent = "-- Select Preset --";
    ui.filterPresetsSelect.appendChild(defaultOption);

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
}

export function handlePresetChange(event) {
    const selectedValue = event.target.value;
    const selectedOption = event.target.selectedOptions[0];
    hideElement(ui.deletePresetContainer); // Hide delete by default

    if (!selectedValue) return;

    let configToLoad = null;
    const presetType = selectedOption.dataset.type;

    if (presetType === 'builtin') {
        configToLoad = builtInPresets[selectedValue]?.config;
    } else if (presetType === 'custom') {
        const savedPresets = getSavedPresets();
        configToLoad = savedPresets[selectedValue];
        showElement(ui.deletePresetContainer); // Show delete only for custom
    }

    if (configToLoad) {
        applyLoadedConfig(configToLoad);
        console.log(`Applied ${presetType} preset: ${selectedValue}`);
    } else {
        console.error(`Could not find config for preset: ${selectedValue}`);
        displayError(`Could not load preset: ${selectedValue}`);
    }
}

export function handleSavePreset(getCurrentConfig) {
    const presetName = prompt("Enter a name for this preset configuration:", ui.filterPresetsSelect.selectedOptions[0]?.dataset.type === 'custom' ? ui.filterPresetsSelect.value : "");
    if (!presetName || presetName.trim().length === 0) {
        alert("Preset name cannot be empty.");
        return;
    }
    const { USER_PRESET_PREFIX } = getState();
    const trimmedName = presetName.trim();
    const storageKey = USER_PRESET_PREFIX + trimmedName;
    const currentConfig = getCurrentConfig();

    if (localStorage.getItem(storageKey)) {
        if (!confirm(`A preset named "${trimmedName}" already exists. Overwrite it?`)) {
            return;
        }
    }

    try {
        localStorage.setItem(storageKey, JSON.stringify(currentConfig));
        populatePresetDropdown();
        ui.filterPresetsSelect.value = trimmedName;
        showElement(ui.deletePresetContainer);
        showTemporaryFeedback(ui.savePresetBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Saved!', 1500);
    } catch (error) {
        console.error("Error saving preset:", error);
        displayError("Could not save preset. Storage might be full.", error);
    } finally {
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }
}

export function handleDeletePreset() {
    const selectedValue = ui.filterPresetsSelect.value;
    const selectedOption = ui.filterPresetsSelect.selectedOptions[0];
    const { USER_PRESET_PREFIX } = getState();

    if (!selectedValue || selectedOption?.dataset.type !== 'custom') {
        alert("Please select a custom preset to delete.");
        return;
    }

    if (confirm(`Are you sure you want to delete the preset "${selectedValue}"?`)) {
        const storageKey = USER_PRESET_PREFIX + selectedValue;
        try {
            localStorage.removeItem(storageKey);
            populatePresetDropdown();
            ui.filterPresetsSelect.value = "";
            hideElement(ui.deletePresetContainer);
            console.log(`Deleted preset: ${selectedValue}`);
        } catch (error) {
            console.error("Error deleting preset:", error);
            displayError("Could not delete preset.", error);
        }
    }
}

export function handleLoadConfigClick() {
    ui.loadConfigFileInput.click();
}

export function handleLoadConfigFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();

    reader.onload = (e) => {
        try {
            const config = JSON.parse(e.target.result);
            if (config?.version === 1) {
                applyLoadedConfig(config);
                invalidatePresetSelection();
                showTemporaryFeedback(ui.loadConfigBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Loaded!', 1500);
            } else {
                throw new Error("Invalid format.");
            }
        } catch (error) {
            console.error("Error loading config:", error);
            displayError(`Failed to load: ${error.message}`, error);
        } finally {
            if (typeof lucide !== 'undefined') lucide.createIcons();
            ui.loadConfigFileInput.value = ''; // Reset file input
        }
    };
    reader.onerror = (e) => {
        displayError("Error reading file.", e.target.error);
        ui.loadConfigFileInput.value = '';
    };
    reader.readAsText(file);
}