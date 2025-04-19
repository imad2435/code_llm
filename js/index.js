// --- New Block [1] --- 
// Line: 12 ~ 102 (Original File)
import { initializeDefaultExtensions } from './config/defaultExtensions.js';
import { getState, setState } from './state.js';
import { initializeChangelog } from './ui/changelog.js';
import { initializeVisualizer } from './ui/visualizer.js';
import { initializeResizablePanes, resetPaneLayout } from './ui/resizablePanes.js';
import { initializeCommandPalette } from './ui/commandPalette.js';
import { setupEventListeners, updateToggleShowExcludedButton } from './handlers/eventListeners.js';
import { setupPanelControls } from './ui/panels.js';
import { populatePresetDropdown } from './config/presets.js';
import { renderCustomPatterns } from './config/patterns.js';
import { resetOutputArea, hideElement } from './ui/helpers.js';
import { hideAppUI } from './ui/loading.js';
import * as ui from './uiElements.js';
import { handleResetSettings } from './config/settings.js';
import { initializePromptStudio } from './ui/promptStudio.js'; // New Import


document.addEventListener('DOMContentLoaded', function () {
    console.log("ApexUI Initializing...");

    hideAppUI();

    // Initial Setup Calls
    setupEventListeners();
    setupPanelControls();
    populatePresetDropdown();
    renderCustomPatterns();
    initializeDefaultExtensions();
    initializeChangelog();
    initializeVisualizer();
    initializeResizablePanes();
    initializeCommandPalette();
    initializePromptStudio(); // New call

    try {
        console.log("Applying default settings on load...");
        handleResetSettings(); // Resets form values, state for exclusions etc.
        console.log("Default settings applied.");
    } catch (e) {
        console.error("Error applying default settings on load:", e);
    }

    // Set initial UI states based on default settings
    try {
        updateToggleShowExcludedButton(getState().showExcludedFiles);
    } catch (e) { console.error("Error setting initial toggle button state:", e); }

    resetOutputArea();

    // Initial visibility state adjustments
    hideElement(ui.generateTextButton);
    hideElement(ui.treeControlsDiv);
    hideElement(ui.versionInfoBtn);
    if (ui.paneVisualizer) hideElement(ui.toggleVizPaneBtn);

    // Apply Default Layout AFTER other initializations
    try {
        resetPaneLayout(); // Explicitly set initial layout
        console.log("Initial pane layout applied.");
    } catch (e) {
        console.error("Error applying initial pane layout:", e);
    }

    // Render Icons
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

    // Monaco Editor Initialization
    if (ui.monacoEditorContainer && typeof require !== 'undefined') {
        require.config({ paths: { 'vs': 'https://cdn.jsdelivr.net/npm/monaco-editor@0.45.0/min/vs' } });
        window.require(['vs/editor/editor.main'], function () {
            try {
                const editorInstance = monaco.editor.create(ui.monacoEditorContainer, {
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
            } catch (editorError) {
                console.error("Failed to initialize Monaco Editor:", editorError);
                if (ui.monacoEditorContainer) {
                    ui.monacoEditorContainer.textContent = "Error loading code editor. Please refresh. Details in console.";
                }
                setState({ monacoEditorInstance: null });
            }
        });
    } else if (!ui.monacoEditorContainer) {
        console.error("Monaco container div not found.");
    } else {
        console.error("Monaco loader ('require') not found. Check script tag in index.html.");
    }


    console.log("CodeLLM Initialization Complete.");
});