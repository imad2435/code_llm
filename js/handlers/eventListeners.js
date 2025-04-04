// File: code_llm/js/handlers/eventListeners.js - UPDATED

import * as ui from '../uiElements.js';
import { handleDirectorySelection, handleZipSelection, setupDragDropListeners } from './inputHandlers.js';
import { handleGenerateText, checkTokenLimit } from '../core/textGeneration.js';
import { handleCopyText, handleDownloadText } from '../core/clipboardDownload.js';
import { toggleAllFolders, toggleSelectAllFiles, handleSelectByPattern } from '../ui/treeView.js';
import { handleResetSettings, invalidatePresetSelection, getCurrentConfig } from '../config/settings.js'; // Added getCurrentConfig
import { handlePresetChange, handleSavePreset, handleLoadConfigClick, handleLoadConfigFile, handleDeletePreset } from '../config/presets.js';
import { handleAddCustomExclusion, handleAddCustomInclude } from '../config/patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { setState } from '../state.js';
import { setupPanelControls } from '../ui/panels.js'; // Import panel setup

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
    setupPanelControls(); // Sets up listeners for opening/closing panels

    // --- Tree View Controls (Navigator Pane) ---
    if (ui.expandAllBtn) ui.expandAllBtn.addEventListener('click', () => toggleAllFolders(true));
    if (ui.collapseAllBtn) ui.collapseAllBtn.addEventListener('click', () => toggleAllFolders(false));
    if (ui.selectAllBtn) ui.selectAllBtn.addEventListener('click', () => toggleSelectAllFiles(true));
    if (ui.deselectAllBtn) ui.deselectAllBtn.addEventListener('click', () => toggleSelectAllFiles(false));
    if (ui.showExcludedFilesCheckbox) ui.showExcludedFilesCheckbox.addEventListener('change', (event) => {
        setState({ showExcludedFiles: event.target.checked });
        reFilterCurrentTree(); // Re-render tree with new visibility
    });

    // Pattern Selection Controls (Navigator Pane)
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
    // Pass getCurrentConfig as a function reference
    if (ui.savePresetBtn) ui.savePresetBtn.addEventListener('click', () => handleSavePreset(getCurrentConfig));
    if (ui.loadConfigBtn) ui.loadConfigBtn.addEventListener('click', handleLoadConfigClick);
    if (ui.loadConfigFileInput) ui.loadConfigFileInput.addEventListener('change', handleLoadConfigFile);
    if (ui.deletePresetBtn) ui.deletePresetBtn.addEventListener('click', handleDeletePreset);

    // Function to run when filter-affecting options change
    const reFilterOnChange = () => {
        invalidatePresetSelection(); // Mark config as changed
        reFilterCurrentTree();       // Apply filters and update tree
    };

    // Common Exclusions Panel (Attach listener dynamically or ensure elements exist)
    // It's safer to query these when needed or attach listener to the panel container
    const commonExclusionsPanel = ui.panelCommonExclusions;
    if (commonExclusionsPanel) {
        // Use event delegation on the panel
        commonExclusionsPanel.addEventListener('change', (event) => {
            if (event.target.classList.contains('common-exclusion-checkbox')) {
                reFilterOnChange();
            }
        });
    } else {
        // Fallback (less robust)
        ui.commonExclusionCheckboxes.forEach(checkbox => checkbox.addEventListener('change', reFilterOnChange));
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

    // --- Output Options Listeners (Inside Panel - Invalidate Preset Only) ---
    const outputOptionElements = [
        ui.includeIndexCheckbox,
        ui.addLineNumbersCheckbox,
        ui.wrapCodeBlocksCheckbox,
        ui.skipBinaryContentCheckbox,
        ui.fileSeparatorInput,
        ui.includeSizeMetadataCheckbox,
        ui.indexBranchInput,
        ui.indexEndInput,
        ui.indexPipeInput,
        ui.indexSpaceInput,
        ui.tokenLimitInput
    ];

    outputOptionElements.forEach(el => {
        if (el) {
            const eventType = (el.type === 'checkbox' || el.tagName.toLowerCase() === 'select') ? 'change' : 'input';
            el.addEventListener(eventType, invalidatePresetSelection); // Just invalidate, no re-filter needed immediately
        }
    });

    // Specific listener for token limit to update warning immediately
    if (ui.tokenLimitInput) ui.tokenLimitInput.addEventListener('input', checkTokenLimit);

    console.log("ApexUI Event Listeners Initialized.");
}