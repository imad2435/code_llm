// File: code_llm/js/handlers/eventListeners.js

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
import { openChangelogModal } from '../ui/changelog.js'; // Import changelog opener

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
    const eventType = (targetInputId === 'tokenLimitInput') ? 'input' : 'change';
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
        const eventType = (targetInputId === 'tokenLimitInput') ? 'input' : 'change';
        targetInput.dispatchEvent(new Event(eventType, { bubbles: true }));
        if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [button] }); } catch (e) { } }
    } else {
        console.warn("Target input not found for reset button:", targetInputId);
    }
}

/**
 * Sets up all primary event listeners for the application UI.
 */
export function setupEventListeners() {

    if (ui.directoryPicker) ui.directoryPicker.addEventListener('change', handleDirectorySelection);
    if (ui.zipPicker) ui.zipPicker.addEventListener('change', (event) => handleZipSelection(event.target.files[0]));
    setupDragDropListeners();

    if (ui.generateTextButton) ui.generateTextButton.addEventListener('click', handleGenerateText);
    if (ui.copyButton) ui.copyButton.addEventListener('click', handleCopyText);
    if (ui.downloadButton) ui.downloadButton.addEventListener('click', handleDownloadText);
    if (ui.resetSettingsBtn) ui.resetSettingsBtn.addEventListener('click', handleResetSettings);

    setupPanelControls();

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

    if (ui.filterPresetsSelect) ui.filterPresetsSelect.addEventListener('change', handlePresetChange);
    if (ui.savePresetBtn) ui.savePresetBtn.addEventListener('click', () => handleSavePreset(getCurrentConfig));
    if (ui.loadConfigBtn) ui.loadConfigBtn.addEventListener('click', handleLoadConfigClick);
    if (ui.loadConfigFileInput) ui.loadConfigFileInput.addEventListener('change', handleLoadConfigFile);
    if (ui.deletePresetBtn) ui.deletePresetBtn.addEventListener('click', handleDeletePreset);

    const reFilterOnChange = () => {
        invalidatePresetSelection();
        reFilterCurrentTree();
    };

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

    if (ui.addCustomExclusionBtn) ui.addCustomExclusionBtn.addEventListener('click', handleAddCustomExclusion);
    if (ui.customExclusionInput) ui.customExclusionInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); handleAddCustomExclusion(); } });
    if (ui.addCustomIncludeBtn) ui.addCustomIncludeBtn.addEventListener('click', handleAddCustomInclude);
    if (ui.customIncludeInput) ui.customIncludeInput.addEventListener('keypress', (event) => { if (event.key === 'Enter') { event.preventDefault(); handleAddCustomInclude(); } });

    if (ui.minSizeInput) ui.minSizeInput.addEventListener('change', reFilterOnChange);
    if (ui.maxSizeInput) ui.maxSizeInput.addEventListener('change', reFilterOnChange);

    const outputOptionsPanel = ui.panelOutputOptions;
    if (outputOptionsPanel) {
        outputOptionsPanel.querySelectorAll('.toggle-card').forEach(card => {
            const checkboxId = card.dataset.target;
            const checkbox = checkboxId ? outputOptionsPanel.querySelector(`#${checkboxId}`) : null;
            if (checkbox) {
                updateToggleCardVisuals(card, checkbox.checked);
                card.addEventListener('click', () => {
                    checkbox.checked = !checkbox.checked; updateToggleCardVisuals(card, checkbox.checked); invalidatePresetSelection();
                });
                card.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); card.click(); } });
            } else { console.warn("Target checkbox not found for toggle card:", card); }
        });

        outputOptionsPanel.querySelectorAll('.step-button').forEach(button => {
            button.addEventListener('click', handleStepButtonClick);
        });

        outputOptionsPanel.querySelectorAll('.quantum-reset-button').forEach(button => {
            button.addEventListener('click', handleQuantumResetClick);
        });

        const otherOutputOptionElements = [
            ui.metadataCommentStyleSelect, ui.fileSeparatorInput,
            ui.indexBranchInput, ui.indexEndInput, ui.indexPipeInput, ui.indexSpaceInput,
            ui.tokenLimitInput
        ];
        otherOutputOptionElements.forEach(el => {
            if (el) {
                const eventType = (el.tagName.toLowerCase() === 'select') ? 'change' : 'input';
                el.addEventListener(eventType, invalidatePresetSelection);
            }
        });
        if (ui.tokenLimitInput) ui.tokenLimitInput.addEventListener('input', checkTokenLimit);

        // --- New Listeners for Index/Separator Options ---
        if (ui.includeIndexCheckbox) {
            ui.includeIndexCheckbox.addEventListener('change', () => {
                if (ui.indexOptionsContainer) {
                    ui.indexOptionsContainer.style.display = ui.includeIndexCheckbox.checked ? 'block' : 'none';
                }
                invalidatePresetSelection(); // Invalidate when this changes too
            });
            // Initial setup
            if (ui.indexOptionsContainer) {
                ui.indexOptionsContainer.style.display = ui.includeIndexCheckbox.checked ? 'block' : 'none';
            }
        }
        if (ui.indexFormatSelect) {
            ui.indexFormatSelect.addEventListener('change', () => {
                if (ui.indexCharsContainer) {
                    ui.indexCharsContainer.style.display = ui.indexFormatSelect.value === 'Tree' ? 'block' : 'none';
                }
                invalidatePresetSelection();
            });
            // Initial setup
            if (ui.indexCharsContainer) {
                ui.indexCharsContainer.style.display = ui.indexFormatSelect.value === 'Tree' ? 'block' : 'none';
            }
        }
        if (ui.fileSeparatorPresetSelect && ui.fileSeparatorInput) {
            ui.fileSeparatorPresetSelect.addEventListener('change', (event) => {
                const selectedPreset = event.target.value;
                if (selectedPreset !== 'custom') {
                    ui.fileSeparatorInput.value = SEPARATOR_PRESETS[selectedPreset] || SEPARATOR_PRESETS.default;
                    invalidatePresetSelection(); // Invalidate when preset changes input
                }
                // No else needed, 'custom' means don't change the input
            });
            ui.fileSeparatorInput.addEventListener('input', () => {
                // If user types in input, set dropdown to custom
                if (ui.fileSeparatorPresetSelect.value !== 'custom') {
                    const currentValue = ui.fileSeparatorInput.value;
                    let matchedPreset = 'custom';
                    for (const [key, value] of Object.entries(SEPARATOR_PRESETS)) {
                        if (value === currentValue) {
                            matchedPreset = key;
                            break;
                        }
                    }
                    ui.fileSeparatorPresetSelect.value = matchedPreset;
                }
                invalidatePresetSelection(); // Invalidate on custom input change
            });
        }
        // --- End New Listeners ---

        // Transformations listeners (within outputOptionsPanel check)
        const transformationCheckboxes = [
            ui.stripCommentsCheckbox, ui.minifyCodeCheckbox // Removed ui.runFormatterCheckbox
        ];
        transformationCheckboxes.forEach(checkbox => {
            if (checkbox) {
                checkbox.addEventListener('change', invalidatePresetSelection);
            }
        });


    } else {
        console.warn("Output Options panel not found for attaching listeners.");
    }

    const sizeFiltersPanel = ui.panelSizeFilters;
    if (sizeFiltersPanel) {
        sizeFiltersPanel.querySelectorAll('.step-button').forEach(button => {
            button.addEventListener('click', handleStepButtonClick);
        });
        sizeFiltersPanel.querySelectorAll('.quantum-reset-button').forEach(button => {
            button.addEventListener('click', handleQuantumResetClick);
        });
    } else {
        console.warn("Size Filters panel not found for attaching listeners.");
    }

    // Listeners for Size Optimizer Panel
    const sizeOptimizerPanel = ui.panelSizeOptimizer;
    if (sizeOptimizerPanel) {
        sizeOptimizerPanel.querySelectorAll('.step-button').forEach(button => {
            button.addEventListener('click', handleStepButtonClick);
        });
        sizeOptimizerPanel.querySelectorAll('.quantum-reset-button').forEach(button => {
            button.addEventListener('click', handleQuantumResetClick);
        });
        if (ui.optimizeSizeLimitKBInput) {
            ui.optimizeSizeLimitKBInput.addEventListener('change', invalidatePresetSelection);
        }
        if (ui.applySizeLimitBtn) {
            ui.applySizeLimitBtn.addEventListener('click', optimizeSelectionByKB);
        }
        if (ui.revertIndexOnlyBtn) {
            ui.revertIndexOnlyBtn.addEventListener('click', revertIndexOnlyForSelected);
        }
    } else {
        console.warn("Size Optimizer panel not found for attaching listeners.");
    }


    console.log("ApexUI Event Listeners Initialized.");

    // Listener for the new Version Info button
    if (ui.versionInfoBtn) {
        ui.versionInfoBtn.addEventListener('click', openChangelogModal);
    }
}