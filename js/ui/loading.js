// File: code_llm/js/ui/loading.js

import { closeCurrentlyOpenPanel } from './panels.js';
import * as ui from '../uiElements.js';
import { hideElement, showElement } from './helpers.js';
import { changelogData, LAST_VIEWED_VERSION_KEY } from './changelog.js';
import { setState, getState } from '../state.js';

/**
 * Shows the main loading indicator overlay and triggers animations.
 * @param {string} [initialMessage="Processing..."] - The initial message to display.
 */
export function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage);
    document.body.classList.add('loading-active');
    if (ui.loadingIndicator) {
        const matrix = document.getElementById('quantumFlowMatrix');
        ui.loadingIndicator.classList.remove('hidden');
        ui.loadingIndicator.classList.add('visible');
        requestAnimationFrame(() => {
            if (!matrix) return;
            const dots = matrix.querySelectorAll('.qf-dot');
            dots.forEach((dot, index) => {
                const convergenceDelay = index * 10;
                setTimeout(() => {
                    if (dot.dataset.targetLeft && dot.dataset.targetTop) {
                        dot.style.left = dot.dataset.targetLeft;
                        dot.style.top = dot.dataset.targetTop;
                    }
                }, convergenceDelay);
            });
        });
    } else {
        console.warn("[showLoading] Loading indicator element not found.");
    }
    if (ui.inputPortal) ui.inputPortal.style.pointerEvents = 'none';
    if (ui.generateTextButton) ui.generateTextButton.disabled = true;
}

/**
 * Updates the text content of the loading indicator.
 * @param {string} message - The message to display.
 */
export function updateLoadingMessage(message) {
    if (ui.loadingMessage) {
        ui.loadingMessage.textContent = message;
    }
}

/**
 * Hides the main loading indicator overlay and restores app view.
 */
export function hideLoading() {
    if (ui.loadingIndicator) {
        ui.loadingIndicator.classList.remove('visible');
        ui.loadingIndicator.classList.add('hidden');
    }
    document.body.classList.remove('loading-active');
    if (ui.inputPortal) ui.inputPortal.style.pointerEvents = 'auto';
    if (ui.generateTextButton) ui.generateTextButton.disabled = false;
}

/**
 * Shows the main application UI and hides the initial input portal.
 * Also handles the 'new version' indicator logic.
 */
export function showAppUI() {
    if (ui.inputPortalContainer) {
        ui.inputPortalContainer.style.display = 'none';
    }
    if (ui.appContainer) {
        ui.appContainer.classList.add('visible');
    }
    showElement(ui.versionInfoBtn, 'inline-flex');
    showElement(ui.toggleVizPaneBtn, 'inline-flex');

    const lastViewedVersion = localStorage.getItem(LAST_VIEWED_VERSION_KEY);
    const currentLatestVersion = changelogData.length > 0 ? changelogData[0].version : null;
    const isNewVersionAvailable = currentLatestVersion && currentLatestVersion !== lastViewedVersion;

    if (ui.versionInfoBtn) {
        ui.versionInfoBtn.classList.toggle('has-new-indicator', isNewVersionAvailable);
    }

    if (typeof lucide !== 'undefined') {
        setTimeout(() => {
            try {
                if (ui.appContainer) {
                    lucide.createIcons({
                        nodes: [ui.appContainer],
                        attrs: { 'stroke-width': 1.5 }
                    });
                }
                if (ui.versionInfoBtn && ui.versionInfoBtn.classList.contains('has-new-indicator') && ui.versionInfoNewIndicator) {
                    lucide.createIcons({ nodes: [ui.versionInfoNewIndicator], attrs: { 'stroke-width': 2.5 } });
                }
            } catch (e) { console.error("Lucide error in app container:", e) }
        }, 50);
    }
}

/**
 * Hides the main application UI and shows the initial input portal.
 * Closes any open panels and resets visualizer state.
 */
export function hideAppUI() {
    if (ui.appContainer) {
        ui.appContainer.classList.remove('visible');
    }
    if (ui.inputPortalContainer) {
        ui.inputPortalContainer.style.display = 'flex';
    }
    closeCurrentlyOpenPanel();

    hideElement(ui.paneVisualizer);
    hideElement(ui.versionInfoBtn);
    hideElement(ui.toggleVizPaneBtn);
    setState({ isVisualizerVisible: false });
}