// File: code_llm/js/ui/panels.js - NEW FILE

import * as ui from '../uiElements.js';

let currentlyOpenPanelId = null;
const panelButtonMap = {
    'presetsConfigBtn': 'panelPresetsConfig',
    'commonExclusionsBtn': 'panelCommonExclusions',
    'customPatternsBtn': 'panelCustomPatterns',
    'sizeFiltersBtn': 'panelSizeFilters',
    'outputOptionsBtn': 'panelOutputOptions',
    'extensionFiltersBtn': 'panelExtensionFilters',
    'defaultSelectionBtn': 'panelDefaultSelection',
    'sizeOptimizerBtn': 'panelSizeOptimizer',
};

export function setupPanelControls() {
    // Add listeners to module buttons to open panels
    Object.entries(panelButtonMap).forEach(([btnId, panelId]) => {
        const button = document.getElementById(btnId); // Use getElementById for consistency
        if (button) {
            button.addEventListener('click', () => openPanel(panelId));
        } else {
            console.warn(`Panel trigger button not found: ${btnId}`);
        }
    });

    // Add listeners to close buttons within panels
    ui.configPanelsContainer.querySelectorAll('.config-panel-close-btn').forEach(btn => {
        const panelId = btn.getAttribute('data-panel-id') || btn.closest('.contextual-config-panel')?.id;
        if (panelId) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation(); // Prevent triggering outside click listener
                closePanel(panelId);
            });
        }
    });

    // Close panel if clicking outside of it
    document.addEventListener('click', (event) => {
        if (currentlyOpenPanelId) {
            const panel = document.getElementById(currentlyOpenPanelId);
            // Check if the click target is one of the trigger buttons
            const isModuleButtonClick = Object.keys(panelButtonMap).some(btnId => {
                const button = document.getElementById(btnId);
                return button && button.contains(event.target);
            });

            if (panel && !panel.contains(event.target) && !isModuleButtonClick) {
                closePanel(currentlyOpenPanelId);
            }
        }
    });

    // Close panel with Escape key
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && currentlyOpenPanelId) {
            closePanel(currentlyOpenPanelId);
        }
    });
}

export function openPanel(panelId) {
    if (!panelId) return;

    if (currentlyOpenPanelId && currentlyOpenPanelId !== panelId) {
        closePanel(currentlyOpenPanelId);
    }

    const panel = document.getElementById(panelId);
    if (panel && currentlyOpenPanelId !== panelId) {
        panel.classList.add('visible');
        currentlyOpenPanelId = panelId;
        // Find the trigger button and set aria-expanded
        const triggerBtnId = Object.keys(panelButtonMap).find(key => panelButtonMap[key] === panelId);
        const triggerBtn = triggerBtnId ? document.getElementById(triggerBtnId) : null;
        if (triggerBtn) {
            triggerBtn.setAttribute('aria-expanded', 'true');
        }

        console.log(`Opened panel: ${panelId}`);
        if (typeof lucide !== 'undefined') {
            setTimeout(() => {
                try {
                    if (document.getElementById(panelId)) {
                        lucide.createIcons({
                            nodes: [document.getElementById(panelId)],
                            attrs: { 'stroke-width': 1.5 }
                        });
                    }
                } catch (e) { console.error("Lucide error in panel:", e) }
            }, 50);
        }
    } else if (!panel) {
        console.error(`Panel element not found: ${panelId}`);
    }
}

export function closePanel(panelId) {
    if (!panelId) return;
    const panel = document.getElementById(panelId);
    if (panel) {
        panel.classList.remove('visible');
        // Find the trigger button and set aria-expanded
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