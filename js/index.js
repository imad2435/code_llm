/* eslint-disable no-undef */
// File: code_llm/js/index.js - UPDATED

import { setupEventListeners } from './handlers/eventListeners.js';
import { setupPanelControls } from './ui/panels.js';
import { populatePresetDropdown } from './config/presets.js';
import { renderCustomPatterns } from './config/patterns.js';
import { resetOutputArea, hideElement } from './ui/helpers.js'; // <--- Added hideElement
import { hideAppUI } from './ui/loading.js';
import * as ui from './uiElements.js';

document.addEventListener('DOMContentLoaded', function () {
    console.log("ApexUI Initializing...");

    // Initial State: Ensure App is hidden, Portal is visible
    hideAppUI(); // Set the initial visual state

    // Setup core functionalities
    setupEventListeners();   // Sets up input, core actions, tree controls, config listeners
    setupPanelControls();    // Sets up listeners for opening/closing config panels
    populatePresetDropdown(); // Populate the preset dropdown in its panel
    renderCustomPatterns();  // Render any initially loaded custom patterns (likely none)

    // Initial state setup for output area
    resetOutputArea(); // Ensures output area is clear and buttons disabled initially

    // Hide elements that should only appear after loading files
    // Now hideElement will be defined
    hideElement(ui.generateTextButton);
    hideElement(ui.treeControlsDiv);
    // Panel trigger buttons are handled by displayFilteredTree logic

    // Initialize Lucide icons AFTER the DOM is ready and elements exist
    // Moved initial render here, subsequent renders handled by specific functions
    if (typeof lucide !== 'undefined') {
        try {
            console.log("Rendering initial Lucide icons...");
            // Render all initially present icons
            lucide.createIcons({ attrs: { 'stroke-width': 1.5 } });
        } catch (error) {
            console.error("Error creating initial Lucide icons:", error);
        }
    } else {
        console.warn("'lucide' library not found. Icons will not be rendered.");
    }

    console.log("ApexUI Initialization Complete.");
});