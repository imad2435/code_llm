// File: code_llm/js/ui/loading.js

import { closeCurrentlyOpenPanel } from './panels.js';
import * as ui from '../uiElements.js';
import { hideElement, showElement } from './helpers.js';
import { changelogData, LAST_VIEWED_VERSION_KEY } from './changelog.js';
import { setState, getState } from '../state.js';

const DOT_COUNT = 15;
const MATRIX_SIZE = 80;

function initializeLoadingAnimation() {
    const matrix = document.getElementById('quantumFlowMatrix');
    if (!matrix) {
        console.error("[InitLoadingAnim] Quantum Flow Matrix container element NOT found!");
        return;
    }

    matrix.innerHTML = '';
    let dotsAppended = 0;

    try {
        for (let i = 0; i < DOT_COUNT; i++) {
            const dot = document.createElement('span');
            dot.className = 'qf-dot';

            const gridSize = 4;
            const row = Math.floor(i / gridSize);
            const col = i % gridSize;

            const padding = 12;
            const availableWidth = MATRIX_SIZE - padding * 2;
            const availableHeight = MATRIX_SIZE - padding * 2;

            const randOffsetX = (Math.random() - 0.5) * (availableWidth / gridSize) * 0.3;
            const randOffsetY = (Math.random() - 0.5) * (availableHeight / gridSize) * 0.3;

            const left = padding + (col * (availableWidth / (gridSize - 1))) + randOffsetX;
            const top = padding + (row * (availableHeight / (gridSize - 1))) + randOffsetY;

            dot.style.left = `${Math.max(0, Math.min(MATRIX_SIZE, left))}px`;
            dot.style.top = `${Math.max(0, Math.min(MATRIX_SIZE, top))}px`;

            const delay = (row * 0.1) + (col * 0.05) + (Math.random() * 0.2);
            dot.style.animationDelay = `${delay}s`;

            matrix.appendChild(dot);
            dotsAppended++;
        }
    } catch (error) {
        console.error("[InitLoadingAnim] Error inside dot creation loop:", error);
    }

    if (dotsAppended !== DOT_COUNT) {
        console.warn("[InitLoadingAnim] Mismatch between expected dots and appended dots!");
    }
}

export function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage);
    document.body.classList.add('loading-active'); // Trigger app recession
    if (ui.loadingIndicator) {
        ui.loadingIndicator.classList.remove('hidden');
        ui.loadingIndicator.classList.add('visible');
    } else {
        console.warn("[showLoading] Loading indicator element not found.");
    }
    if (ui.inputPortal) ui.inputPortal.style.pointerEvents = 'none';
    if (ui.generateTextButton) ui.generateTextButton.disabled = true;
}

export function updateLoadingMessage(message) {
    if (ui.loadingMessage) {
        ui.loadingMessage.textContent = message;
    }
}

export function hideLoading() {
    if (ui.loadingIndicator) {
        ui.loadingIndicator.classList.remove('visible');
        ui.loadingIndicator.classList.add('hidden');
    }
    document.body.classList.remove('loading-active'); // Restore app view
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

export { initializeLoadingAnimation };