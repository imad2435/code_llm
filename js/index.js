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
import { initializeDefaultExtensions } from './config/defaultExtensions.js';
import { getState, setState } from './state.js'; // Import setState too
// resetOutputArea is already imported via helpers.js within other modules, no need here if not directly called at top level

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

    // 10. Initialize Monaco Editor
    if (ui.monacoEditorContainer && typeof require !== 'undefined') {
        require.config({ paths: { 'vs': 'https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs' } });
        window.require(['vs/editor/editor.main'], function () { // Ensure require is attached to window if needed, standard practice
            try {
                const editorInstance = monaco.editor.create(ui.monacoEditorContainer, { // Create instance locally
                    value: "// CodeLLM Output Preview\n// Load a project and generate output...",
                    language: 'plaintext',
                    theme: 'vs-dark',
                    readOnly: true,
                    minimap: { enabled: true },
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    wordWrap: 'off',
                    folding: true,
                    renderWhitespace: "none",
                    fontSize: 13,
                    fontFamily: 'JetBrains Mono, Fira Code, monospace',
                });
                setState({ monacoEditorInstance: editorInstance });
                console.log("Monaco Editor Initialized and stored in state.");
                // resetOutputArea is called within the Monaco callback now if needed, or called later.
            } catch (editorError) {
                console.error("Failed to initialize Monaco Editor:", editorError);
                if (ui.monacoEditorContainer) {
                    ui.monacoEditorContainer.textContent = "Error loading code editor. Please refresh. Details in console.";
                }
                setState({ monacoEditorInstance: null }); // Ensure state reflects failure
            }
        });
    } else if (!ui.monacoEditorContainer) {
        console.error("Monaco container div not found.");
    } else {
        console.error("Monaco loader ('require') not found. Check script tag in index.html.");
    }


    console.log("CodeLLM Initialization Complete.");
});