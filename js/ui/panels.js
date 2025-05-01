// File: code_llm/js/ui/panels.js

import * as ui from '../uiElements.js';
import { initializeResizableConfigPanels } from './resizableConfigPanels.js';

let currentlyOpenPanelId = null;
let justOpenedPanelViaPalette = false;
const panelButtonMap = {
    'presetsConfigBtn': 'panelPresetsConfig',
    'commonExclusionsBtn': 'panelCommonExclusions',
    'customPatternsBtn': 'panelCustomPatterns',
    'sizeFiltersBtn': 'panelSizeFilters',
    'outputOptionsBtn': 'panelOutputOptions',
    'extensionFiltersBtn': 'panelExtensionFilters',
    'defaultSelectionBtn': 'panelDefaultSelection',
    'sizeOptimizerBtn': 'panelSizeOptimizer',
    'promptStudioBtn': 'panelPromptStudio',
};

/**
Sets up event listeners for panel trigger buttons and close buttons.
Also adds global listeners for closing panels on outside click or Escape key.
*/
export function setupPanelControls() {
    initializeResizableConfigPanels(); // Initialize resizers

    Object.entries(panelButtonMap).forEach(([btnId, panelId]) => {
        const button = document.getElementById(btnId);
        if (button) {
            button.addEventListener('click', () => openPanel(panelId));
        } else {
            console.warn(`Panel trigger button not found: ${btnId}`);
        }
    });

    // Close button listeners (Generic)
    ui.configPanelsContainer.querySelectorAll('.config-panel-close-btn').forEach(btn => {
        const panelId = btn.getAttribute('data-panel-id') || btn.closest('.contextual-config-panel')?.id;
        if (panelId && !btn.dataset.listenerAttached) { // Avoid double-attaching if selector runs multiple times
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                closePanel(panelId);
            });
            btn.dataset.listenerAttached = 'true'; // Mark as attached
        }
    });

    // Explicit listener for Prompt Studio Close Button (Troubleshooting)
    const promptStudioPanel = document.getElementById('panelPromptStudio');
    if (promptStudioPanel) {
        const promptStudioCloseBtn = promptStudioPanel.querySelector('.config-panel-close-btn');
        if (promptStudioCloseBtn && !promptStudioCloseBtn.dataset.listenerAttached) {
            console.log("Attaching EXPLICIT listener to Prompt Studio close button.");
            promptStudioCloseBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                closePanel('panelPromptStudio');
            });
            promptStudioCloseBtn.dataset.listenerAttached = 'true'; // Mark as attached
        } else if (!promptStudioCloseBtn) {
            console.warn("Prompt Studio close button element not found for explicit listener.");
        }
    }

    document.addEventListener('click', (event) => {
        if (currentlyOpenPanelId) {
            const panel = document.getElementById(currentlyOpenPanelId);
            const isModuleButtonClick = Object.keys(panelButtonMap).some(btnId => {
                const button = document.getElementById(btnId);
                return button && button.contains(event.target);
            });

            if (panel && !panel.contains(event.target) && !isModuleButtonClick && !justOpenedPanelViaPalette) {
                closePanel(currentlyOpenPanelId);
            }
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && currentlyOpenPanelId) {
            closePanel(currentlyOpenPanelId);
        }
    });
}

/**
 * Opens a specific configuration panel.
 * @param {string} panelId - The ID of the panel element to open.
 * @param {boolean} [openedViaPalette=false] - Flag indicating if opened via command palette.
 */
export function openPanel(panelId, openedViaPalette = false) {
    console.log(`>>> openPanel called for: ${panelId}, viaPalette: ${openedViaPalette}`);
    if (!panelId) {
        console.log("openPanel: No panelId provided, returning.");
        return;
    }

    if (currentlyOpenPanelId && currentlyOpenPanelId !== panelId) {
        console.log(`openPanel: Closing currently open panel: ${currentlyOpenPanelId}`);
        closePanel(currentlyOpenPanelId);
    }

    const panel = document.getElementById(panelId);
    console.log(`openPanel: Found panel element?`, panel ? 'Yes' : 'NO');

    if (panel && currentlyOpenPanelId !== panelId) {
        console.log(`openPanel: Adding 'visible' class to ${panelId}`);
        panel.classList.add('visible');
        currentlyOpenPanelId = panelId;
        console.log(`openPanel: Set currentlyOpenPanelId to ${panelId}`);

        if (openedViaPalette) {
            justOpenedPanelViaPalette = true;
            setTimeout(() => { justOpenedPanelViaPalette = false; }, 50);
        }

        const triggerBtnId = Object.keys(panelButtonMap).find(key => panelButtonMap[key] === panelId);
        const triggerBtn = triggerBtnId ? document.getElementById(triggerBtnId) : null;
        if (triggerBtn) {
            triggerBtn.setAttribute('aria-expanded', 'true');
            console.log(`openPanel: Updated aria-expanded for button ${triggerBtnId}`);
        }

        if (typeof lucide !== 'undefined') {
            setTimeout(() => {
                try {
                    const currentPanel = document.getElementById(panelId);
                    if (currentPanel && currentPanel.classList.contains('visible')) {
                        lucide.createIcons({
                            nodes: [currentPanel],
                            attrs: { 'stroke-width': 1.5 }
                        });
                    }
                } catch (e) { console.error("Lucide error in panel:", e); }
            }, 50);
        }
    } else if (!panel) {
        console.error(`Panel element not found: ${panelId}`);
    } else if (currentlyOpenPanelId === panelId) {
        console.log(`openPanel: Panel ${panelId} is already open.`);
    }
}

export function closePanel(panelId) {
    if (!panelId) return;
    const panel = document.getElementById(panelId);
    if (panel) {
        panel.classList.remove('visible');
        const triggerBtnId = Object.keys(panelButtonMap).find(key => panelButtonMap[key] === panelId);
        const triggerBtn = triggerBtnId ? document.getElementById(triggerBtnId) : null;
        if (triggerBtn) {
            triggerBtn.setAttribute('aria-expanded', 'false');
        }

        if (currentlyOpenPanelId === panelId) {
            currentlyOpenPanelId = null;
            console.log(`Closed panel: ${panelId}`);
        }
    }
}

export function closeCurrentlyOpenPanel() {
    if (currentlyOpenPanelId) {
        closePanel(currentlyOpenPanelId);
    }
}

export function getCurrentlyOpenPanelId() {
    return currentlyOpenPanelId;
}