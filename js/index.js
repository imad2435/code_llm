/* eslint-disable no-undef */
// File: code_llm/js/index.js - UPDATED

import { setupEventListeners } from './handlers/eventListeners.js';
import { setupPanelControls } from './ui/panels.js';
import { populatePresetDropdown } from './config/presets.js';
import { renderCustomPatterns } from './config/patterns.js';
import { resetOutputArea, hideElement } from './ui/helpers.js';
import { hideAppUI } from './ui/loading.js';
import * as ui from './uiElements.js';
import { handleResetSettings } from './config/settings.js'; // <<<--- IMPORT handleResetSettings

document.addEventListener('DOMContentLoaded', function () {
    console.log("ApexUI Initializing...");

    // Initial State: Ensure App is hidden, Portal is visible
    hideAppUI();

    // Setup core functionalities
    setupEventListeners();
    setupPanelControls();
    populatePresetDropdown(); // Populate BEFORE resetting might be better
    renderCustomPatterns();  // Render empty pattern lists

    // --- !!! SET DEFAULTS ON LOAD !!! ---
    try {
        console.log("Applying default settings on load...");
        handleResetSettings(); // Call reset to apply default values to inputs
        console.log("Default settings applied.");
    } catch (e) {
        console.error("Error applying default settings on load:", e);
        // Potentially add fallback UI state handling here if reset fails critically
    }
    // --- !!! END SET DEFAULTS !!! ---


    // Initial state setup for output area (Reset again AFTER setting defaults might be redundant but safe)
    resetOutputArea();

    // Hide elements that should only appear after loading files
    hideElement(ui.generateTextButton);
    hideElement(ui.treeControlsDiv);
    // Panel trigger buttons visibility handled by displayFilteredTree

    // Initialize Lucide icons
    if (typeof lucide !== 'undefined') {
        try {
            console.log("Rendering initial Lucide icons...");
            lucide.createIcons({ attrs: { 'stroke-width': 1.5 } });
        } catch (error) {
            console.error("Error creating initial Lucide icons:", error);
        }
    } else {
        console.warn("'lucide' library not found. Icons will not be rendered.");
    }

    console.log("ApexUI Initialization Complete.");
});