// File: code_llm/js/config/presets.js - UPDATED

import { builtInPresets } from './presetsData.js';
import { getState } from '../state.js';
import * as ui from '../uiElements.js';
import { applyLoadedConfig, invalidatePresetSelection } from './settings.js';
import { showElement, hideElement, displayError, showTemporaryFeedback } from '../ui/helpers.js';
import { closeCurrentlyOpenPanel } from '../ui/panels.js'; // Added

function getSavedPresets() {
    const { USER_PRESET_PREFIX } = getState();
    const presets = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith(USER_PRESET_PREFIX)) {
            try {
                const name = key.substring(USER_PRESET_PREFIX.length);
                const config = JSON.parse(localStorage.getItem(key));
                // Basic validation (can be enhanced)
                if (config && config.version === 1 && typeof config.outputOptions === 'object') {
                    presets[name] = config;
                } else {
                    console.warn(`Ignoring invalid or outdated preset: ${key}`);
                    // Optionally: Offer to remove invalid presets
                    // localStorage.removeItem(key);
                }
            } catch (e) {
                console.warn(`Error parsing preset: ${key}`, e);
            }
        }
    }
    return presets;
}

export function populatePresetDropdown() {
    if (!ui.filterPresetsSelect) return;
    ui.filterPresetsSelect.innerHTML = ''; // Clear existing options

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
        option.dataset.type = 'builtin'; // Keep type for logic
        builtInGroup.appendChild(option);
    });
    ui.filterPresetsSelect.appendChild(builtInGroup);

    // User Presets
    const userPresets = getSavedPresets();
    if (Object.keys(userPresets).length > 0) {
        const userGroup = document.createElement('optgroup');
        userGroup.label = "My Presets";
        Object.entries(userPresets)
            .sort((a, b) => a[0].localeCompare(b[0])) // Sort alphabetically by name
            .forEach(([name, config]) => {
                const option = document.createElement('option');
                option.value = name; // Use the name (key) as the value
                option.textContent = name;
                option.dataset.type = 'custom';
                userGroup.appendChild(option);
            });
        ui.filterPresetsSelect.appendChild(userGroup);
    }
    // Ensure delete button is hidden initially
    if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);
}

export function handlePresetChange(event) {
    const selectedValue = event.target.value;
    const selectedOption = event.target.selectedOptions?.[0]; // Use optional chaining

    // Hide delete button by default, show only if custom is selected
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
            // Show delete button only for custom presets
            if (ui.deletePresetBtn) showElement(ui.deletePresetBtn, 'inline-flex'); // Use inline-flex or appropriate display
        }

        if (configToLoad) {
            applyLoadedConfig(configToLoad); // applyLoadedConfig now handles closing the panel
            console.log(`Applied ${presetType} preset: ${selectedValue}`);
            // Provide feedback on the select element itself or the panel
            // showTemporaryFeedback(ui.filterPresetsSelect, `Loaded: ${selectedOption.textContent}`, 1500);
        } else {
            throw new Error(`Configuration not found for preset: ${selectedValue}`);
        }
    } catch (error) {
        console.error(`Error loading preset: ${selectedValue}`, error);
        displayError(`Could not load preset: ${error.message}`);
        // Reset dropdown if loading fails?
        event.target.value = "";
        if (ui.deletePresetBtn) hideElement(ui.deletePresetBtn);
    }
}

export function handleSavePreset(getCurrentConfigFunc) { // Pass function to get config
    if (!ui.savePresetBtn) return;

    const currentConfig = getCurrentConfigFunc(); // Get fresh config state
    const currentPresetName = ui.filterPresetsSelect?.selectedOptions?.[0]?.dataset?.type === 'custom' ? ui.filterPresetsSelect.value : "";
    const presetName = prompt("Enter a name for this preset configuration:", currentPresetName);

    if (!presetName || presetName.trim().length === 0) {
        // alert("Preset name cannot be empty."); // Avoid alert if possible
        console.warn("Preset save cancelled: No name provided.");
        return;
    }
    const { USER_PRESET_PREFIX } = getState();
    const trimmedName = presetName.trim();
    const storageKey = USER_PRESET_PREFIX + trimmedName;

    // Check if preset exists (case-sensitive)
    if (localStorage.getItem(storageKey)) {
        if (!confirm(`A preset named "${trimmedName}" already exists. Overwrite it?`)) {
            return;
        }
    }

    try {
        // Add version and timestamp before saving
        const configToSave = { ...currentConfig, version: 1, savedAt: new Date().toISOString() };
        localStorage.setItem(storageKey, JSON.stringify(configToSave));

        // Update dropdown, select the new preset, and show delete button
        const previouslySelected = ui.filterPresetsSelect ? ui.filterPresetsSelect.value : null;
        populatePresetDropdown();
        if (ui.filterPresetsSelect) {
            ui.filterPresetsSelect.value = trimmedName; // Select the newly saved/overwritten preset
            // Manually trigger change event if needed, or just ensure delete button visibility
            if (ui.deletePresetBtn) showElement(ui.deletePresetBtn, 'inline-flex');
        }

        showTemporaryFeedback(ui.savePresetBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Saved!', 1500);
    } catch (error) {
        console.error("Error saving preset:", error);
        displayError("Could not save preset. Storage might be full.", error);
    } finally {
        if (typeof lucide !== 'undefined') lucide.createIcons(); // Refresh icons in panel
    }
}

export function handleDeletePreset() {
    if (!ui.deletePresetBtn || !ui.filterPresetsSelect) return;

    const selectedValue = ui.filterPresetsSelect.value;
    const selectedOption = ui.filterPresetsSelect.selectedOptions?.[0];

    if (!selectedValue || selectedOption?.dataset.type !== 'custom') {
        console.warn("Delete cancelled: No custom preset selected.");
        // alert("Please select a custom preset to delete.");
        return;
    }

    if (confirm(`Are you sure you want to delete the preset "${selectedValue}"?`)) {
        const { USER_PRESET_PREFIX } = getState();
        const storageKey = USER_PRESET_PREFIX + selectedValue;
        try {
            localStorage.removeItem(storageKey);
            populatePresetDropdown(); // Repopulate to remove the option
            // Dropdown value will be reset by populatePresetDropdown
            hideElement(ui.deletePresetBtn); // Hide button after deletion
            console.log(`Deleted preset: ${selectedValue}`);
            // Optionally show feedback on the button before it disappears?
        } catch (error) {
            console.error("Error deleting preset:", error);
            displayError("Could not delete preset.", error);
        }
    }
}

export function handleLoadConfigClick() {
    // Trigger the hidden file input
    if (ui.loadConfigFileInput) {
        ui.loadConfigFileInput.click();
    } else {
        console.error("Load config file input not found.");
    }
}

export function handleLoadConfigFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (e) => {
        try {
            const config = JSON.parse(e.target.result);
            // Add more robust validation if needed
            if (config?.version === 1 && typeof config.outputOptions === 'object') {
                applyLoadedConfig(config);
                invalidatePresetSelection(); // Mark current selection as not matching a saved preset
                if (ui.loadConfigBtn) showTemporaryFeedback(ui.loadConfigBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Loaded!', 1500);
            } else {
                throw new Error("Invalid or outdated configuration file format.");
            }
        } catch (error) {
            console.error("Error loading config:", error);
            displayError(`Failed to load config: ${error.message}`, error);
        } finally {
            if (typeof lucide !== 'undefined') lucide.createIcons(); // Refresh icons in panel
            // Reset file input value to allow loading the same file again
            event.target.value = '';
        }
    };
    reader.onerror = (e) => {
        displayError("Error reading file.", e.target.error);
        event.target.value = '';
    };
    reader.readAsText(file);
}