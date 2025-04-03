/* eslint-disable no-undef */
// File: code_llm/js/index.js
import { setupEventListeners } from './handlers/eventListeners.js';
import { setupCollapsibleSections } from './ui/sections.js';
import { populatePresetDropdown } from './config/presets.js';
import { renderCustomPatterns } from './config/patterns.js';
import { resetOutputArea, resetUI } from './ui/helpers.js';

document.addEventListener('DOMContentLoaded', function () {
    // Initialize Lucide icons if available
    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons();
        } catch (error) {
            console.error("Error creating Lucide icons:", error);
        }
    } else {
        console.warn("'lucide' library not found. Icons will not be rendered.");
    }

    // Setup core functionalities
    setupEventListeners();
    setupCollapsibleSections();
    populatePresetDropdown();
    renderCustomPatterns();

    // Initial state setup
    resetOutputArea(); // Ensures output area is clear and buttons disabled initially
    // resetUI(); // Optionally call resetUI if you want everything reset on load,
    // otherwise just reset the output area. Resetting everything might
    // clear user-saved presets on page refresh if not desired.
});