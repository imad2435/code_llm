// File: js/handlers/eventListeners.js

import * as ui from '../uiElements.js';
import { handleDirectorySelection, handleZipSelection, setupDragDropListeners } from './inputHandlers.js';
import { handleGenerateText, checkTokenLimit } from '../core/textGeneration.js';
import { handleCopyText, handleDownloadText } from '../core/clipboardDownload.js';
import { toggleAllFolders, toggleSelectAllFiles, handleSelectByPattern, captureTreeState, revertIndexOnlyForSelected } from '../ui/treeView.js';
import { handleResetSettings, invalidatePresetSelection, getCurrentConfig } from '../config/settings.js';
import { handlePresetChange, handleSavePreset, handleLoadConfigClick, handleLoadConfigFile, handleDeletePreset } from '../config/presets.js';
import { handleAddCustomExclusion, handleAddCustomInclude } from '../config/patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { getState, setState } from '../state.js';
import { setupPanelControls } from '../ui/panels.js';
import { optimizeSelectionByKB } from '../core/selectionOptimizer.js';
import { SEPARATOR_PRESETS } from '../config/separatorPresets.js';
import { openChangelogModal } from '../ui/changelog.js';
import { updateVisualization, toggleVisualizerPane, toggleLegend } from '../ui/visualizer.js';
import * as commandPaletteModule from '../ui/commandPalette.js'; // Static import

/**
 * Updates the appearance of the "Show/Hide Excluded" button.
 * @param {boolean} isActive - True if showing excluded, false otherwise.
 */
export function updateToggleShowExcludedButton(isActive) {
    const button = ui.toggleShowExcludedBtn;
    if (!button) return;
    const iconEl = button.querySelector('i[data-lucide]');
    const textEl = button.querySelector('span');
    if (isActive) {
        button.classList.add('active'); button.title = "Hide excluded files/folders";
        if (iconEl) iconEl.setAttribute('data-lucide', 'eye'); if (textEl) textEl.textContent = "Showing Excluded";
    } else {
        button.classList.remove('active'); button.title = "Show excluded files/folders";
        if (iconEl) iconEl.setAttribute('data-lucide', 'eye-off'); if (textEl) textEl.textContent = "Show Excluded";
    }
    if (typeof lucide !== 'undefined' && iconEl) { try { lucide.createIcons({ nodes: [button], attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide error updating toggle button:", e); } }
}

/**
 * Updates the visual state of a common exclusion card.
 * @param {HTMLElement} cardElement - The card div element.
 * @param {boolean} isChecked - The checked state of the underlying checkbox.
 */
export function updateExclusionCardVisuals(cardElement, isChecked) {
    const iconEl = cardElement.querySelector('.state-icon');
    if (!iconEl) return;
    const newIcon = isChecked ? 'check-square' : 'square';
    cardElement.classList.toggle('active', isChecked);
    cardElement.setAttribute('aria-checked', isChecked ? 'true' : 'false');
    if (iconEl.getAttribute('data-lucide') !== newIcon) {
        iconEl.setAttribute('data-lucide', newIcon);
        if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [iconEl], attrs: { 'stroke-width': 2 } }); } catch (e) { console.error("Error updating exclusion card icon:", e); } }
    }
}

/**
 * Updates the visual state of a generic toggle card (used in Output Formatting).
 * @param {HTMLElement} cardElement - The card div element.
 * @param {boolean} isChecked - The checked state of the underlying checkbox.
 */
export function updateToggleCardVisuals(cardElement, isChecked) {
    const iconEl = cardElement.querySelector('.state-icon');
    if (!iconEl) return;
    const newIcon = isChecked ? 'check-square' : 'square';
    cardElement.classList.toggle('active', isChecked);
    cardElement.setAttribute('aria-checked', isChecked ? 'true' : 'false');
    if (iconEl.getAttribute('data-lucide') !== newIcon) {
        iconEl.setAttribute('data-lucide', newIcon);
        if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [iconEl], attrs: { 'stroke-width': 2 } }); } catch (e) { console.error("Error updating toggle card icon:", e); } }
    }
}

/**
 * Handles clicks on step buttons (+/-) for numeric inputs.
 * @param {Event} event - The click event.
 */
function handleStepButtonClick(event) {
    event.stopPropagation();
    const button = event.currentTarget;
    const targetInputId = button.dataset.target;
    const targetInput = document.getElementById(targetInputId);
    if (!targetInput) { console.warn("Target input not found for step button:", targetInputId); return; }
    const stepAttr = targetInput.getAttribute('step');
    const minAttr = targetInput.getAttribute('min');
    let step = stepAttr && !isNaN(parseFloat(stepAttr)) ? parseFloat(stepAttr) : 1;
    if (targetInputId === 'tokenLimitInput' && step < 1000) { step = 1000; }
    if (targetInputId === 'maxSizeInput' && step < 100) { step = 100; }
    if (targetInputId === 'minSizeInput' && step < 10) { step = 10; }
    const minVal = minAttr && !isNaN(parseFloat(minAttr)) ? parseFloat(minAttr) : null;
    const isDecrement = button.classList.contains('step-down');
    const currentValue = parseFloat(targetInput.value);
    let newValue;
    if (isNaN(currentValue)) { newValue = (isDecrement) ? (minVal !== null ? minVal : 0) : (minVal !== null ? Math.max(minVal, step) : step); }
    else { newValue = isDecrement ? currentValue - step : currentValue + step; }
    if (minVal !== null && newValue < minVal) { newValue = minVal; }
    if (minVal === 0 || minVal === null) { newValue = Math.max(0, newValue); }
    const stepString = step.toString();
    const decimalPlaces = stepString.includes('.') ? stepString.split('.').pop().length : 0;
    newValue = parseFloat(newValue.toFixed(decimalPlaces));
    targetInput.value = newValue;
    const eventType = ['tokenLimitInput', 'optimizeSizeLimitKB'].includes(targetInputId) ? 'input' : 'change';
    targetInput.dispatchEvent(new Event(eventType, { bubbles: true }));
}

/**
 * Handles clicks on reset buttons for quantum input controls.
 * @param {Event} event - The click event.
 */
function handleQuantumResetClick(event) {
    event.stopPropagation();
    const button = event.currentTarget;
    const targetInputId = button.dataset.target;
    const targetInput = document.getElementById(targetInputId);
    if (targetInput) {
        targetInput.value = '';
        const eventType = ['tokenLimitInput', 'optimizeSizeLimitKB'].includes(targetInputId) ? 'input' : 'change';
        targetInput.dispatchEvent(new Event(eventType, { bubbles: true }));
        if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [button] }); } catch (e) { } }
    } else {
        console.warn("Target input not found for reset button:", targetInputId);
    }
}

/**
 * Updates the visual state of the Visualizer toggle button.
 * @param {boolean} isVisible - Whether the visualizer pane is currently visible.
 */
export function updateToggleVizPaneButtonState(isVisible) {
    if (ui.toggleVizPaneBtn) {
        ui.toggleVizPaneBtn.classList.toggle('active', isVisible);
        ui.toggleVizPaneBtn.title = isVisible ? "Hide Quantum Canvas" : "Show Quantum Canvas";
        // Optional icon change can be added here if desired
    }
}

/**
 * Sets up all primary event listeners for the application UI.
 */
export function setupEventListeners() { // Removed async

    // --- Input Handling ---
    if (ui.directoryPicker) ui.directoryPicker.addEventListener('change', handleDirectorySelection);
    if (ui.zipPicker) ui.zipPicker.addEventListener('change', (event) => handleZipSelection(event.target.files[0]));
    setupDragDropListeners();

    // --- Core Actions ---
    if (ui.generateTextButton) ui.generateTextButton.addEventListener('click', handleGenerateText);
    if (ui.copyButton) ui.copyButton.addEventListener('click', handleCopyText);
    if (ui.downloadButton) ui.downloadButton.addEventListener('click', handleDownloadText);
    if (ui.resetSettingsBtn) ui.resetSettingsBtn.addEventListener('click', handleResetSettings);

    // --- Panel Management ---
    setupPanelControls();

    // --- Navigator Tree Controls ---
    if (ui.expandAllBtn) ui.expandAllBtn.addEventListener('click', () => toggleAllFolders(true));
    if (ui.collapseAllBtn) ui.collapseAllBtn.addEventListener('click', () => toggleAllFolders(false));
    if (ui.selectAllBtn) ui.selectAllBtn.addEventListener('click', () => toggleSelectAllFiles(true));
    if (ui.deselectAllBtn) ui.deselectAllBtn.addEventListener('click', () => toggleSelectAllFiles(false));
    if (ui.toggleShowExcludedBtn) {
        ui.toggleShowExcludedBtn.addEventListener('click', () => {
            const newState = !getState().showExcludedFiles;
            setState({ showExcludedFiles: newState });
            updateToggleShowExcludedButton(newState);
            reFilterCurrentTree();
        });
    } else {
        console.warn("Toggle Show Excluded Button not found.");
    }
    if (ui.selectPatternBtn) ui.selectPatternBtn.addEventListener('click', () => handleSelectByPattern(true));
    if (ui.deselectPatternBtn) ui.deselectPatternBtn.addEventListener('click', () => handleSelectByPattern(false));
    if (ui.patternInput) ui.patternInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); handleSelectByPattern(true); } });

    // --- Presets & Config Panel ---
    if (ui.filterPresetsSelect) ui.filterPresetsSelect.addEventListener('change', handlePresetChange);
    if (ui.savePresetBtn) ui.savePresetBtn.addEventListener('click', () => handleSavePreset(getCurrentConfig));
    if (ui.loadConfigBtn) ui.loadConfigBtn.addEventListener('click', handleLoadConfigClick);
    if (ui.loadConfigFileInput) ui.loadConfigFileInput.addEventListener('change', handleLoadConfigFile);
    if (ui.deletePresetBtn) ui.deletePresetBtn.addEventListener('click', handleDeletePreset);

    // --- Filter Settings (Trigger Re-filtering) ---
    const reFilterOnChange = () => {
        invalidatePresetSelection();
        reFilterCurrentTree();
    };

    // Common Exclusions Panel Card Listeners
    const commonExclusionsPanel = ui.panelCommonExclusions;
    if (commonExclusionsPanel) {
        commonExclusionsPanel.querySelectorAll('.exclusion-card').forEach(card => {
            const checkboxId = card.dataset.target;
            const checkbox = checkboxId ? commonExclusionsPanel.querySelector(`#${checkboxId}`) : null;
            if (checkbox) {
                updateExclusionCardVisuals(card, checkbox.checked);
                card.addEventListener('click', () => {
                    if (checkbox) { checkbox.checked = !checkbox.checked; updateExclusionCardVisuals(card, checkbox.checked); reFilterOnChange(); }
                    else { console.warn("Target checkbox not found for exclusion card:", card); }
                });
                card.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); card.click(); } });
            }
        });
    } else {
        console.warn("Common Exclusions panel not found for attaching card listeners.");
    }

    // Custom Patterns Panel Input Listeners
    if (ui.addCustomExclusionBtn) ui.addCustomExclusionBtn.addEventListener('click', handleAddCustomExclusion);
    if (ui.customExclusionInput) ui.customExclusionInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); handleAddCustomExclusion(); } });
    if (ui.addCustomIncludeBtn) ui.addCustomIncludeBtn.addEventListener('click', handleAddCustomInclude);
    if (ui.customIncludeInput) ui.customIncludeInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); handleAddCustomInclude(); } });

    // Size Filter Panel Input Listeners
    if (ui.minSizeInput) ui.minSizeInput.addEventListener('change', reFilterOnChange);
    if (ui.maxSizeInput) ui.maxSizeInput.addEventListener('change', reFilterOnChange);
    const sizeFiltersPanel = ui.panelSizeFilters;
    if (sizeFiltersPanel) {
        sizeFiltersPanel.querySelectorAll('.step-button').forEach(button => { button.addEventListener('click', handleStepButtonClick); });
        sizeFiltersPanel.querySelectorAll('.quantum-reset-button').forEach(button => { button.addEventListener('click', handleQuantumResetClick); });
    } else { console.warn("Size Filters panel not found for attaching listeners."); }


    // --- Output Formatting Panel Listeners ---
    const outputOptionsPanel = ui.panelOutputOptions;
    if (outputOptionsPanel) {
        outputOptionsPanel.querySelectorAll('.toggle-card').forEach(card => {
            const checkboxId = card.dataset.target;
            const checkbox = checkboxId ? document.getElementById(checkboxId) : null;
            if (checkbox) {
                updateToggleCardVisuals(card, checkbox.checked);
                card.addEventListener('click', () => {
                    checkbox.checked = !checkbox.checked;
                    updateToggleCardVisuals(card, checkbox.checked);
                    invalidatePresetSelection();
                    // Trigger specific visibility updates for linked options
                    if (checkbox.id === 'includeIndex' && ui.indexOptionsContainer) {
                        ui.indexOptionsContainer.style.display = checkbox.checked ? 'block' : 'none';
                    }
                });
                card.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); card.click(); } });
            } else { console.warn("Target checkbox not found for toggle card:", checkboxId); }
        });

        // Quantum Inputs (Token Limit)
        outputOptionsPanel.querySelectorAll('.step-button').forEach(button => { button.addEventListener('click', handleStepButtonClick); });
        outputOptionsPanel.querySelectorAll('.quantum-reset-button').forEach(button => { button.addEventListener('click', handleQuantumResetClick); });

        // Other Selects and Inputs in Output Panel
        const otherOutputOptionElements = [
            ui.metadataCommentStyleSelect, ui.fileSeparatorInput, ui.fileSeparatorPresetSelect,
            ui.indexFormatSelect, ui.indexBranchInput, ui.indexEndInput, ui.indexPipeInput, ui.indexSpaceInput,
            ui.tokenLimitInput
        ];
        otherOutputOptionElements.forEach(el => {
            if (el) {
                const eventType = (el.tagName.toLowerCase() === 'select') ? 'change' : 'input';
                el.addEventListener(eventType, invalidatePresetSelection);
                if (el.id === 'indexFormatSelect') {
                    el.addEventListener('change', () => {
                        if (ui.indexCharsContainer) ui.indexCharsContainer.style.display = el.value === 'Tree' ? 'block' : 'none';
                    });
                    if (ui.indexCharsContainer) ui.indexCharsContainer.style.display = el.value === 'Tree' ? 'block' : 'none';
                }
                if (el.id === 'fileSeparatorPresetSelect') {
                    el.addEventListener('change', (event) => {
                        const selectedPreset = event.target.value;
                        if (selectedPreset !== 'custom' && ui.fileSeparatorInput) {
                            ui.fileSeparatorInput.value = SEPARATOR_PRESETS[selectedPreset] || SEPARATOR_PRESETS.default;
                        }
                    });
                }
                if (el.id === 'fileSeparatorInput') {
                    el.addEventListener('input', () => {
                        if (ui.fileSeparatorPresetSelect && ui.fileSeparatorPresetSelect.value !== 'custom') {
                            const currentValue = el.value;
                            let matchedPreset = 'custom';
                            for (const [key, value] of Object.entries(SEPARATOR_PRESETS)) { if (value === currentValue) { matchedPreset = key; break; } }
                            ui.fileSeparatorPresetSelect.value = matchedPreset;
                        }
                    });
                }
                if (el.id === 'fileSeparatorPresetSelect' && ui.fileSeparatorInput) {
                    const separatorString = ui.fileSeparatorInput.value;
                    let matchedPreset = 'custom';
                    for (const [presetKey, presetValue] of Object.entries(SEPARATOR_PRESETS)) { if (presetValue === separatorString) { matchedPreset = presetKey; break; } } // Fixed: Used 'presetKey'
                    el.value = matchedPreset;
                }
            }
        });
        if (ui.tokenLimitInput) ui.tokenLimitInput.addEventListener('input', checkTokenLimit);

    } else { console.warn("Output Options panel not found for attaching listeners."); }


    // --- Size Optimizer Panel Listeners ---
    const sizeOptimizerPanel = ui.panelSizeOptimizer;
    if (sizeOptimizerPanel) {
        sizeOptimizerPanel.querySelectorAll('.step-button').forEach(button => { button.addEventListener('click', handleStepButtonClick); });
        sizeOptimizerPanel.querySelectorAll('.quantum-reset-button').forEach(button => { button.addEventListener('click', handleQuantumResetClick); });
        if (ui.optimizeSizeLimitKBInput) { ui.optimizeSizeLimitKBInput.addEventListener('input', invalidatePresetSelection); }
        if (ui.applySizeLimitBtn) { ui.applySizeLimitBtn.addEventListener('click', optimizeSelectionByKB); }
        if (ui.revertIndexOnlyBtn) { ui.revertIndexOnlyBtn.addEventListener('click', revertIndexOnlyForSelected); }
    } else { console.warn("Size Optimizer panel not found for attaching listeners."); }

    // --- Header Button Listeners ---
    if (ui.versionInfoBtn) { ui.versionInfoBtn.addEventListener('click', openChangelogModal); }
    if (ui.toggleVizPaneBtn) { ui.toggleVizPaneBtn.addEventListener('click', () => { toggleVisualizerPane(!getState().isVisualizerVisible); }); }

    // --- Visualizer Pane Controls Listener ---
    if (ui.vizControls) {
        ui.vizControls.querySelectorAll('input[name="vizMetric"]').forEach(radio => { radio.addEventListener('change', updateVisualization); });
    }
    // --- Visualizer Legend Toggle Listener ---
    if (ui.toggleVizLegendBtn) { ui.toggleVizLegendBtn.addEventListener('click', toggleLegend); }

    // --- Command Palette Button Listener ---
    if (ui.commandPaletteBtn && commandPaletteModule.openPalette) {
        ui.commandPaletteBtn.addEventListener('click', commandPaletteModule.openPalette);
    } else {
         if (!ui.commandPaletteBtn) {
            console.error("Command Palette Button (ui.commandPaletteBtn) not found when attaching listener.");
        }
        if (!commandPaletteModule.openPalette) {
            console.error("commandPaletteModule.openPalette function not found when attaching listener.");
        }
    }

    console.log("ApexUI Event Listeners Initialized.");
}