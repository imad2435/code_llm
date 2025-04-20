// File: js/handlers/eventListeners.js

import * as ui from '../uiElements.js';
import { handleDirectorySelection, handleZipSelection, setupDragDropListeners } from './inputHandlers.js';
import { handleGenerateText, checkTokenLimit } from '../core/textGeneration.js';
import { handleCopyText, handleDownloadText } from '../core/clipboardDownload.js';
import { toggleAllFolders, toggleSelectAllFiles, handleSelectByPattern, captureTreeState, revertIndexOnlyForSelected, invertSelection, copySelectedPaths, selectFilesBySize, deselectEmptyFiles } from '../ui/treeView.js';
import { handleResetSettings, invalidatePresetSelection, getCurrentConfig, exportConfigToFile } from '../config/settings.js'; // Added exportConfigToFile
import { handlePresetChange, handleSavePreset, handleLoadConfigClick, handleLoadConfigFile, handleDeletePreset } from '../config/presets.js';
import { handleAddCustomExclusion, handleAddCustomInclude } from '../config/patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { getState, setState } from '../state.js';
import { setupPanelControls } from '../ui/panels.js';
import { optimizeSelectionByKB } from '../core/selectionOptimizer.js';
import { SEPARATOR_PRESETS } from '../config/separatorPresets.js';
import { openChangelogModal } from '../ui/changelog.js';
import { updateVisualization, toggleVisualizerPane, toggleLegend } from '../ui/visualizer.js';
import * as commandPaletteModule from '../ui/commandPalette.js';
import { resetPaneLayout } from '../ui/resizablePanes.js'; // Added
import { resetUI, showTemporaryFeedback } from '../ui/helpers.js'; // Added resetUI, showTemporaryFeedback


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
    if (targetInputId === 'optimizeSizeLimitKB' && step < 100) { step = 100; } // Step for optimizer
    const minVal = minAttr && !isNaN(parseFloat(minAttr)) ? parseFloat(minAttr) : null;
    const isDecrement = button.classList.contains('step-down');
    const currentValue = parseFloat(targetInput.value);
    let newValue;
    if (isNaN(currentValue)) { newValue = (isDecrement) ? (minVal !== null ? minVal : 0) : (minVal !== null ? Math.max(minVal, step) : step); }
    else { newValue = isDecrement ? currentValue - step : currentValue + step; }
    if (minVal !== null && newValue < minVal) { newValue = minVal; }
    if ((minVal === 0 || minVal === null) && !targetInputId.includes('Limit')) { // Allow 0 for size, not limits
        newValue = Math.max(0, newValue);
    } else if (minVal !== null && targetInputId.includes('Limit')) { // Ensure limits >= minVal (e.g., 1)
        newValue = Math.max(minVal, newValue);
    } else if (!minVal && targetInputId.includes('Limit')) { // Ensure limits are positive if no min specified
        newValue = Math.max(1, newValue);
    }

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
    }
}

/**
 * Sets up all primary event listeners for the application UI.
 */
export function setupEventListeners() {

    // --- Input Handling ---
    if (ui.directoryPicker) ui.directoryPicker.addEventListener('change', handleDirectorySelection);
    if (ui.zipPicker) ui.zipPicker.addEventListener('change', (event) => handleZipSelection(event.target.files[0]));
    setupDragDropListeners();

    // --- Core Actions ---
    if (ui.generateTextButton) ui.generateTextButton.addEventListener('click', handleGenerateText);
    if (ui.copyButton) ui.copyButton.addEventListener('click', handleCopyText);
    if (ui.downloadButton) ui.downloadButton.addEventListener('click', handleDownloadText);
    if (ui.resetSettingsBtn) ui.resetSettingsBtn.addEventListener('click', handleResetSettings);
    if (ui.exportConfigBtn) ui.exportConfigBtn.addEventListener('click', exportConfigToFile); // New Export Config
    if (ui.resetLayoutBtn) ui.resetLayoutBtn.addEventListener('click', resetPaneLayout); // New Reset Layout
    if (ui.clearProjectBtn) { // New Clear Project
        ui.clearProjectBtn.addEventListener('click', () => {
            if (confirm("Are you sure you want to clear the current project and reset all settings?")) {
                resetUI();
            }
        });
    }


    // --- Panel Management ---
    setupPanelControls();

    // --- Navigator Tree Controls ---
    if (ui.expandAllBtn) ui.expandAllBtn.addEventListener('click', () => toggleAllFolders(true));
    if (ui.collapseAllBtn) ui.collapseAllBtn.addEventListener('click', () => toggleAllFolders(false));
    if (ui.selectAllBtn) ui.selectAllBtn.addEventListener('click', () => toggleSelectAllFiles(true));
    if (ui.deselectAllBtn) ui.deselectAllBtn.addEventListener('click', () => toggleSelectAllFiles(false));
    if (ui.invertSelectionBtn) ui.invertSelectionBtn.addEventListener('click', invertSelection);
    if (ui.copyPathsBtn) {
        ui.copyPathsBtn.addEventListener('click', async () => {
            const resultMessage = await copySelectedPaths();
            if (resultMessage === "Selected Paths Copied") {
                showTemporaryFeedback(ui.copyPathsBtn, '<i data-lucide="check" class="w-4 h-4 mr-1"></i> Paths Copied!', 1500);
            } else if (resultMessage !== "No paths copied") {
                showTemporaryFeedback(ui.copyPathsBtn, '<i data-lucide="alert-circle" class="w-4 h-4 mr-1"></i> Error Copying', 1500);
            } else {
                showTemporaryFeedback(ui.copyPathsBtn, 'Nothing to Copy', 1500);
            }
        });
    }
    // New Size Selection Listeners
    const handleSizeSelect = (comparison) => {
        if (!ui.sizeSelectThresholdInput) return;
        const sizeKB = parseInt(ui.sizeSelectThresholdInput.value, 10);
        if (!isNaN(sizeKB) && sizeKB >= 0) {
            const changed = selectFilesBySize(comparison, sizeKB);
            const btn = comparison === 'greater' ? ui.selectLargerBtn : ui.selectSmallerBtn;
            if (changed > 0) {
                showTemporaryFeedback(btn, `<i data-lucide="check" class="w-4 h-4"></i> ${changed} Changed`, 1000);
            } else {
                showTemporaryFeedback(btn, `No Files Matched`, 1000);
            }
        } else {
            alert("Please enter a valid non-negative number for the size threshold (KB).");
            ui.sizeSelectThresholdInput.focus();
        }
    };
    if (ui.selectLargerBtn) ui.selectLargerBtn.addEventListener('click', () => handleSizeSelect('greater'));
    if (ui.selectSmallerBtn) ui.selectSmallerBtn.addEventListener('click', () => handleSizeSelect('less'));
    // New Deselect Empty Listener
    if (ui.deselectEmptyBtn) {
        ui.deselectEmptyBtn.addEventListener('click', () => {
            const changed = deselectEmptyFiles();
            if (changed > 0) {
                showTemporaryFeedback(ui.deselectEmptyBtn, `<i data-lucide="check" class="w-4 h-4 mr-1"></i> ${changed} Deselected`, 1000);
            } else {
                showTemporaryFeedback(ui.deselectEmptyBtn, `No Empty Files Selected`, 1000);
            }
        });
    }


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

    // Bookmark Filter Listener
    if (ui.toggleBookmarksOnlyBtn) {
        ui.toggleBookmarksOnlyBtn.addEventListener('click', () => {
            const newState = !getState().showBookmarksOnly;
            setState({ showBookmarksOnly: newState });
            updateToggleBookmarksOnlyButton(newState);
            reFilterCurrentTree();
        });
        updateToggleBookmarksOnlyButton(getState().showBookmarksOnly);
    }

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
                    // Set initial visibility based on default value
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
                            for (const [presetKey, presetValue] of Object.entries(SEPARATOR_PRESETS)) {
                                if (presetValue === currentValue) { matchedPreset = presetKey; break; }
                            }
                            ui.fileSeparatorPresetSelect.value = matchedPreset;
                        }
                    });
                }
                // Initialize preset dropdown based on input value on load
                if (el.id === 'fileSeparatorPresetSelect' && ui.fileSeparatorInput) {
                    const separatorString = ui.fileSeparatorInput.value;
                    let matchedPreset = 'custom';
                    for (const [presetKey, presetValue] of Object.entries(SEPARATOR_PRESETS)) {
                        if (presetValue === separatorString) { matchedPreset = presetKey; break; }
                    }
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
    if (ui.commandPaletteBtn) ui.commandPaletteBtn.addEventListener('click', commandPaletteModule.openPalette);
    // Version Info Button Listener
    console.log("Attaching listener: ui.versionInfoBtn exists?", !!ui.versionInfoBtn); // Log: Element check
    if (ui.versionInfoBtn) {
        ui.versionInfoBtn.addEventListener('click', openChangelogModal);
        console.log("Listener attached to versionInfoBtn."); // Log: Success
    }
    // Viz Toggle Button Listener
    console.log("Attaching listener: ui.toggleVizPaneBtn exists?", !!ui.toggleVizPaneBtn); // Log: Element check
    if (ui.toggleVizPaneBtn) {
        ui.toggleVizPaneBtn.addEventListener('click', () => { toggleVisualizerPane(!getState().isVisualizerVisible); });
        console.log("Listener attached to toggleVizPaneBtn."); // Log: Success
    }
    // Shortcuts Help Button Listener
    console.log("Attaching listener: ui.shortcutsHelpBtn exists?", !!ui.shortcutsHelpBtn); // Log: Element check
    if (ui.shortcutsHelpBtn) {
        ui.shortcutsHelpBtn.addEventListener('click', commandPaletteModule.showShortcutsHelp);
        console.log("Listener attached to shortcutsHelpBtn."); // Log: Success
    }

    // --- Visualizer Pane Controls Listener ---
    if (ui.vizControls) {
        ui.vizControls.querySelectorAll('input[name="vizMetric"]').forEach(radio => { radio.addEventListener('change', updateVisualization); });
    }
    // --- Visualizer Legend Toggle Listener ---
    if (ui.toggleVizLegendBtn) { ui.toggleVizLegendBtn.addEventListener('click', toggleLegend); }

    console.log("ApexUI Event Listeners Initialized.");
}

/**
 * Updates the appearance of the "Show Bookmarks Only" button.
 * @param {boolean} isActive - True if showing bookmarks only, false otherwise.
 */
export function updateToggleBookmarksOnlyButton(isActive) {
    const button = ui.toggleBookmarksOnlyBtn;
    if (!button) return;
    const iconEl = button.querySelector('i[data-lucide]');
    const textEl = button.querySelector('span');

    if (isActive) {
        button.classList.add('active');
        button.title = "Show all items";
        if (iconEl) iconEl.setAttribute('data-lucide', 'star');
        if (textEl) textEl.textContent = "Showing Bookmarks";
    } else {
        button.classList.remove('active');
        button.title = "Show bookmarked items only";
        if (iconEl) iconEl.setAttribute('data-lucide', 'star');
        if (textEl) textEl.textContent = "Show Bookmarks Only";
    }
    if (typeof lucide !== 'undefined' && iconEl) {
        try { lucide.createIcons({ nodes: [button], attrs: { 'stroke-width': 1.5 } }); }
        catch (e) { console.error("Lucide error updating bookmark toggle button:", e); }
    }
}

let staleBadgeTimeout = null; // Timeout ID for auto-hiding badge

/**
 * Displays the stale bookmark notification badge and updates tooltip temporarily.
 * @param {string[]} removedPaths - Array of paths that were removed.
 */
export function showStaleBookmarkNotification(removedPaths) {
    if (!ui.toggleBookmarksOnlyBtn || !ui.staleBookmarkBadge || removedPaths.length === 0) {
        return;
    }

    const badge = ui.staleBookmarkBadge;
    const button = ui.toggleBookmarksOnlyBtn;
    const originalTitle = button.title; // Store original title

    // Update badge content and make visible
    badge.textContent = removedPaths.length.toString();
    badge.classList.remove('hidden');

    // Update tooltip to show removed paths
    const removedList = removedPaths.length > 5
        ? removedPaths.slice(0, 5).join('\n') + `\n...and ${removedPaths.length - 5} more`
        : removedPaths.join('\n');
    button.title = `Stale bookmarks removed:\n${removedList}`;

    // Clear previous timeout if any
    if (staleBadgeTimeout) {
        clearTimeout(staleBadgeTimeout);
    }

    // Auto-hide after a delay
    staleBadgeTimeout = setTimeout(() => {
        badge.classList.add('hidden');
        badge.textContent = '';
        // Restore original title *only if* the user hasn't toggled the button state
        // (The title gets updated by updateToggleBookmarksOnlyButton based on state)
        const isActive = button.classList.contains('active');
        button.title = isActive ? "Show all items" : "Show bookmarked items only";
        staleBadgeTimeout = null;
    }, 15000); // Show for 15 seconds

    // Also hide badge and restore title if the button is clicked
    const clickHandler = () => {
        if (staleBadgeTimeout) {
            clearTimeout(staleBadgeTimeout);
            staleBadgeTimeout = null;
        }
        badge.classList.add('hidden');
        badge.textContent = '';
        // Title will be correctly set by updateToggleBookmarksOnlyButton, no need to restore manually here
        button.removeEventListener('click', clickHandler); // Clean up listener
    };
    button.addEventListener('click', clickHandler, { once: true });
}