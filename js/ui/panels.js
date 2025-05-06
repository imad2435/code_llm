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
    const sectionContainer = ui.gitIgnoreExclusionsContainer; // The whole section
    const displayArea = ui.gitIgnoreRulesDisplayArea; // The area to put cards in
    const rulesMap = getState().gitIgnoreRulesMap || new Map();

    if (!sectionContainer || !displayArea) {
        console.warn("GitIgnore container or display area element not found.");
        return;
    }

    displayArea.innerHTML = ''; // Clear previous cards

    if (rulesMap.size > 0) {
        sectionContainer.classList.remove('hidden');

        const sortedDirs = Array.from(rulesMap.keys()).sort((a, b) => {
            if (a === '') return -1; // Root first
            if (b === '') return 1;
            return a.localeCompare(b); // Then alphabetical
        });

        sortedDirs.forEach(dirPath => {
            const patterns = rulesMap.get(dirPath) || [];
            if (patterns.length > 0) {
                const cardDiv = document.createElement('div');
                cardDiv.className = 'gitignore-rules-card';

                const headerDiv = document.createElement('div');
                headerDiv.className = 'gitignore-card-header';

                const pathSpan = document.createElement('span');
                pathSpan.className = 'path';
                const displayPath = dirPath === '' ? '/' : `/${dirPath}/`;
                pathSpan.textContent = `${displayPath}.gitignore`;
                headerDiv.appendChild(pathSpan);

                const countSpan = document.createElement('span');
                countSpan.className = 'count';
                countSpan.textContent = `${patterns.length} rule${patterns.length === 1 ? '' : 's'}`;
                headerDiv.appendChild(countSpan);

                cardDiv.appendChild(headerDiv);

                const ruleListDiv = document.createElement('div');
                ruleListDiv.className = 'gitignore-rule-list';

                patterns.forEach(pattern => {
                    const ruleItem = document.createElement('div');
                    ruleItem.className = 'gitignore-rule-item';
                    const ruleCode = document.createElement('code');
                    ruleCode.textContent = pattern;
                    ruleItem.appendChild(ruleCode);
                    ruleItem.title = pattern; // Tooltip shows full pattern
                    ruleListDiv.appendChild(ruleItem);
                });

                cardDiv.appendChild(ruleListDiv);
                displayArea.appendChild(cardDiv);
            }
        });
    } else {
        sectionContainer.classList.add('hidden');
    }
}