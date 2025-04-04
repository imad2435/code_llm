// File: code_llm/js/handlers/eventListeners.js - FINAL

import * as ui from '../uiElements.js';
import { handleDirectorySelection, handleZipSelection, setupDragDropListeners } from './inputHandlers.js';
import { handleGenerateText, checkTokenLimit } from '../core/textGeneration.js';
import { handleCopyText, handleDownloadText } from '../core/clipboardDownload.js';
import { toggleAllFolders, toggleSelectAllFiles, handleSelectByPattern } from '../ui/treeView.js';
import { handleResetSettings, invalidatePresetSelection, getCurrentConfig } from '../config/settings.js';
import { handlePresetChange, handleSavePreset, handleLoadConfigClick, handleLoadConfigFile, handleDeletePreset } from '../config/presets.js';
import { handleAddCustomExclusion, handleAddCustomInclude } from '../config/patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { getState, setState } from '../state.js';
import { setupPanelControls } from '../ui/panels.js';
// Removed unused import { initializeDefaultExtensions } - Initialization is in index.js
// Removed unused import { saveExtensions, resetToAppDefaults } - Handled in defaultExtensions.js

// --- Helper Function to Update Toggle Button Appearance ---
export function updateToggleShowExcludedButton(isActive) { // Exported for use in settings.js/index.js
    const button = ui.toggleShowExcludedBtn;
    if (!button) return;

    const iconEl = button.querySelector('i[data-lucide]');
    const textEl = button.querySelector('span');

    if (isActive) {
        button.classList.add('active');
        button.title = "Hide excluded files/folders";
        if (iconEl) iconEl.setAttribute('data-lucide', 'eye');
        if (textEl) textEl.textContent = "Showing Excluded";
    } else {
        button.classList.remove('active');
        button.title = "Show excluded files/folders";
        if (iconEl) iconEl.setAttribute('data-lucide', 'eye-off');
        if (textEl) textEl.textContent = "Show Excluded";
    }
    // Re-render the icon
    if (typeof lucide !== 'undefined' && iconEl) {
        try { lucide.createIcons({ nodes: [button], attrs: { 'stroke-width': 1.5 } }); } // Ensure consistent stroke
        catch (e) { console.error("Lucide error updating toggle button:", e); }
    }
}


// --- Main Event Listener Setup ---
export function setupEventListeners() {
    // --- Input Handling ---
    if (ui.directoryPicker) ui.directoryPicker.addEventListener('change', handleDirectorySelection);
    if (ui.zipPicker) ui.zipPicker.addEventListener('change', (event) => handleZipSelection(event.target.files[0]));
    setupDragDropListeners(); // Attaches listeners to the input portal

    // --- Core Actions ---
    if (ui.generateTextButton) ui.generateTextButton.addEventListener('click', handleGenerateText);
    if (ui.copyButton) ui.copyButton.addEventListener('click', handleCopyText);
    if (ui.downloadButton) ui.downloadButton.addEventListener('click', handleDownloadText);
    if (ui.resetSettingsBtn) ui.resetSettingsBtn.addEventListener('click', handleResetSettings);

    // --- Panel Controls ---
    setupPanelControls(); // Sets up listeners for opening/closing panels via trigger buttons

    // --- Tree View Controls (Navigator Pane Footer & Controls Div) ---
    if (ui.expandAllBtn) ui.expandAllBtn.addEventListener('click', () => toggleAllFolders(true));
    if (ui.collapseAllBtn) ui.collapseAllBtn.addEventListener('click', () => toggleAllFolders(false));
    if (ui.selectAllBtn) ui.selectAllBtn.addEventListener('click', () => toggleSelectAllFiles(true));
    if (ui.deselectAllBtn) ui.deselectAllBtn.addEventListener('click', () => toggleSelectAllFiles(false));

    // Show/Hide Excluded Button (Navigator Footer)
    if (ui.toggleShowExcludedBtn) {
        ui.toggleShowExcludedBtn.addEventListener('click', () => {
            const currentState = getState().showExcludedFiles;
            const newState = !currentState;
            setState({ showExcludedFiles: newState }); // Update state
            updateToggleShowExcludedButton(newState); // Update button appearance
            reFilterCurrentTree(); // Re-render tree with new visibility
        });
    } else {
        console.warn("Toggle Show Excluded Button not found.");
    }

    // Pattern Selection Controls (Navigator Controls Div)
    if (ui.selectPatternBtn) ui.selectPatternBtn.addEventListener('click', () => handleSelectByPattern(true));
    if (ui.deselectPatternBtn) ui.deselectPatternBtn.addEventListener('click', () => handleSelectByPattern(false));
    if (ui.patternInput) ui.patternInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault(); // Prevent form submission if applicable
            handleSelectByPattern(true); // Default to select on Enter
        }
    });

    // --- Configuration Listeners (Inside Panels) ---

    // Presets Panel
    if (ui.filterPresetsSelect) ui.filterPresetsSelect.addEventListener('change', handlePresetChange);
    if (ui.savePresetBtn) ui.savePresetBtn.addEventListener('click', () => handleSavePreset(getCurrentConfig)); // Pass function ref
    if (ui.loadConfigBtn) ui.loadConfigBtn.addEventListener('click', handleLoadConfigClick);
    if (ui.loadConfigFileInput) ui.loadConfigFileInput.addEventListener('change', handleLoadConfigFile);
    if (ui.deletePresetBtn) ui.deletePresetBtn.addEventListener('click', handleDeletePreset);

    // Function to run when filter-affecting options change
    const reFilterOnChange = () => {
        invalidatePresetSelection(); // Mark config as changed
        reFilterCurrentTree();       // Apply filters and update tree
    };

    // Common Exclusions Panel (Event Delegation)
    const commonExclusionsPanel = ui.panelCommonExclusions;
    if (commonExclusionsPanel) {
        commonExclusionsPanel.addEventListener('change', (event) => {
            if (event.target.classList.contains('common-exclusion-checkbox')) {
                reFilterOnChange();
            }
        });
    } else {
        console.warn("Common Exclusions panel not found for event delegation.");
    }

    // Custom Patterns Panel
    if (ui.addCustomExclusionBtn) ui.addCustomExclusionBtn.addEventListener('click', handleAddCustomExclusion); // addCustomPattern handles reFilter
    if (ui.customExclusionInput) ui.customExclusionInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); handleAddCustomExclusion(); }
    });
    if (ui.addCustomIncludeBtn) ui.addCustomIncludeBtn.addEventListener('click', handleAddCustomInclude); // addCustomPattern handles reFilter
    if (ui.customIncludeInput) ui.customIncludeInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); handleAddCustomInclude(); }
    });

    // Size Filters Panel
    if (ui.minSizeInput) ui.minSizeInput.addEventListener('change', reFilterOnChange);
    if (ui.maxSizeInput) ui.maxSizeInput.addEventListener('change', reFilterOnChange);

    // Output Options Panel (Invalidate Preset Only on Change)
    const outputOptionElements = [
        ui.includeIndexCheckbox, ui.addLineNumbersCheckbox, ui.wrapCodeBlocksCheckbox,
        ui.skipBinaryContentCheckbox, ui.fileSeparatorInput, ui.includeSizeMetadataCheckbox,
        ui.indexBranchInput, ui.indexEndInput, ui.indexPipeInput, ui.indexSpaceInput,
        ui.tokenLimitInput
    ];
    outputOptionElements.forEach(el => {
        if (el) {
            const eventType = (el.type === 'checkbox' || el.tagName.toLowerCase() === 'select') ? 'change' : 'input';
            el.addEventListener(eventType, invalidatePresetSelection);
        }
    });
    if (ui.tokenLimitInput) ui.tokenLimitInput.addEventListener('input', checkTokenLimit); // Immediate check for token limit

    // Default Initial Selection Panel Listeners (Handled within defaultExtensions.js initializer)
    // Listeners for save/reset buttons are added in initializeDefaultExtensions

    console.log("ApexUI Event Listeners Initialized.");
}