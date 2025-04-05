/* eslint-disable no-undef */
// File: code_llm/js/index.js - FINAL

import { setupEventListeners, updateToggleShowExcludedButton } from './handlers/eventListeners.js'; // Import update function
import { setupPanelControls } from './ui/panels.js';
import { populatePresetDropdown } from './config/presets.js';
import { renderCustomPatterns } from './config/patterns.js';
import { resetOutputArea, hideElement } from './ui/helpers.js';
import { hideAppUI } from './ui/loading.js';
import * as ui from './uiElements.js';
import { handleResetSettings } from './config/settings.js';
import { initializeDefaultExtensions } from './config/defaultExtensions.js'; // Import default extension initializer
import { getState } from './state.js'; // Import getState

document.addEventListener('DOMContentLoaded', function () {
    console.log("ApexUI Initializing...");

    // 1. Initial State: Ensure App is hidden, Portal is visible
    hideAppUI();

    // 2. Setup core functionalities (Listeners, Panels)
    setupEventListeners();
    setupPanelControls();

    // 3. Populate static dropdowns / Render empty lists
    populatePresetDropdown();
    renderCustomPatterns();

    // 4. Initialize Default Extensions (Loads from storage or uses app defaults)
    initializeDefaultExtensions(); // This also populates its textarea

    // 5. Apply Default Settings (Crucially calls handleResetSettings)
    // This ensures all inputs (incl. common exclusions) are set before first filtering
    try {
        console.log("Applying default settings on load...");
        handleResetSettings(); // Call reset to apply default values to inputs
        console.log("Default settings applied.");
    } catch (e) {
        console.error("Error applying default settings on load:", e);
    }

    // 6. Set Initial State for the Show/Hide Excluded Toggle Button
    // Must be called AFTER handleResetSettings sets the state
    try {
        updateToggleShowExcludedButton(getState().showExcludedFiles); // Update based on state after reset
    } catch (e) { console.error("Error setting initial toggle button state:", e); }

    // 7. Reset output area AFTER defaults are set
    resetOutputArea();

    // 8. Hide elements that appear only after file load
    hideElement(ui.generateTextButton);
    hideElement(ui.treeControlsDiv);
    // Panel trigger buttons visibility is handled by displayFilteredTree logic

    // 9. Initialize Lucide icons for the whole document
    if (typeof lucide !== 'undefined') {
        try {
            console.log("Rendering initial Lucide icons...");
            lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); // Apply consistent stroke width
        } catch (error) {
            console.error("Error creating initial Lucide icons:", error);
        }
    } else {
        console.warn("'lucide' library not found. Icons will not be rendered.");
    }

    console.log("ApexUI Initialization Complete.");
});