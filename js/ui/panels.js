// File: code_llm/js/ui/panels.js

import * as ui from '../uiElements.js';
import { playSound } from '../core/audioManager.js';
import { initializeResizableConfigPanels } from './resizableConfigPanels.js';
import { getState } from '../state.js';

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
    initializeResizableConfigPanels();

    Object.entries(panelButtonMap).forEach(([btnId, panelId]) => {
        const button = document.getElementById(btnId);
        if (button) {
            button.addEventListener('click', () => openPanel(panelId));
        } else {
            console.warn(`Panel trigger button not found: ${btnId}`);
        }
    });

    ui.configPanelsContainer.querySelectorAll('.config-panel-close-btn').forEach(btn => {
        const panelId = btn.getAttribute('data-panel-id') || btn.closest('.contextual-config-panel')?.id;
        if (panelId && !btn.dataset.listenerAttached) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                closePanel(panelId);
            });
            btn.dataset.listenerAttached = 'true';
        }
    });

    const promptStudioPanel = document.getElementById('panelPromptStudio');
    if (promptStudioPanel) {
        const promptStudioCloseBtn = promptStudioPanel.querySelector('.config-panel-close-btn');
        if (promptStudioCloseBtn && !promptStudioCloseBtn.dataset.listenerAttached) {
            console.log("Attaching EXPLICIT listener to Prompt Studio close button.");
            promptStudioCloseBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                closePanel('panelPromptStudio');
            });
            promptStudioCloseBtn.dataset.listenerAttached = 'true';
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
        console.log(`openPanel: Closing currently open panel: ${currentlyOpenPanelId} (without sound)`);
        closePanel(currentlyOpenPanelId, false); // Don't play close sound when switching
    }

    const panel = document.getElementById(panelId);
    console.log(`openPanel: Found panel element?`, panel ? 'Yes' : 'NO');

    if (panel && currentlyOpenPanelId !== panelId) {
        console.log(`openPanel: Adding 'visible' class to ${panelId}`);
        panel.classList.add('visible');
        playSound('panel_slide_in');
        currentlyOpenPanelId = panelId;
        console.log(`openPanel: Set currentlyOpenPanelId to ${panelId}`);

        if (openedViaPalette) {
            justOpenedPanelViaPalette = true;
            setTimeout(() => { justOpenedPanelViaPalette = false; }, 50);
        }

        // --- .gitignore Rendering Logic ---
        if (panelId === 'panelCommonExclusions') {
            renderGitIgnoreRules();
        }
        // --- End .gitignore Rendering Logic ---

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

export function closePanel(panelId, playSoundEffect = true) {
    if (!panelId) return;
    const panel = document.getElementById(panelId);
    if (panel) {
        panel.classList.remove('visible');
        if (playSoundEffect) {
            playSound('panel_slide_out');
        }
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

function renderGitIgnoreRules() {
    const container = ui.gitIgnoreExclusionsContainer;
    const listDiv = document.getElementById('gitIgnorePatternsList');
    const rulesMap = getState().gitIgnoreRulesMap || new Map();

    if (!container || !listDiv) {
        console.warn("GitIgnore container or list element not found for rendering.");
        return;
    }

    listDiv.innerHTML = '';

    if (rulesMap.size > 0) {
        container.classList.remove('hidden');

        const sortedDirs = Array.from(rulesMap.keys()).sort((a, b) => {
            if (a === '') return -1;
            if (b === '') return 1;
            return a.localeCompare(b);
        });

        sortedDirs.forEach(dirPath => {
            const patterns = rulesMap.get(dirPath) || [];
            if (patterns.length > 0) {
                const heading = document.createElement('h5');
                heading.className = "text-xs font-semibold text-gray-400 mt-3 mb-1.5";
                const dirDisplay = dirPath === '' ? '<root>' : `/${dirPath}`;
                heading.textContent = `Rules from ${dirDisplay}/.gitignore`;
                listDiv.appendChild(heading);

                patterns.forEach(pattern => {
                    const itemDiv = document.createElement('div');
                    itemDiv.className = `pattern-pill bg-gray-700 border-gray-600 text-gray-300`;
                    const patternCode = document.createElement('code');
                    patternCode.textContent = pattern;
                    patternCode.className = 'font-mono text-xs';
                    itemDiv.appendChild(patternCode);
                    itemDiv.title = `From ${dirDisplay}/.gitignore: ${pattern}`;
                    listDiv.appendChild(itemDiv);
                });
            }
        });
    } else {
        container.classList.add('hidden');
    }
}