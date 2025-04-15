// File: code_llm/js/ui/loading.js

import { closeCurrentlyOpenPanel } from './panels.js';
import * as ui from '../uiElements.js';
import { hideElement, showElement } from './helpers.js';
import { changelogData, LAST_VIEWED_VERSION_KEY } from './changelog.js';
import { setState, getState } from '../state.js';

/**
 * Shows the main loading indicator overlay.
 * @param {string} [initialMessage="Processing..."] - The initial message to display.
 */
export function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage);
    if (ui.loadingIndicator) {
        ui.loadingIndicator.classList.add('visible');
    } else {
        console.warn("Loading indicator element not found.");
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
 * Hides the main loading indicator overlay.
 */
export function hideLoading() {
    if (ui.loadingIndicator) {
        ui.loadingIndicator.classList.remove('visible');
    }
    if (ui.inputPortal) ui.inputPortal.style.pointerEvents = 'auto';
    if (ui.generateTextButton) ui.generateTextButton.disabled = false;
}

/**
 * Shows the main application UI and hides the initial input portal.
 * Also handles the 'new version' indicator logic.
 */
export function showAppUI() {
    console.log("showAppUI: Function called."); // Log: Function entry
    if (ui.inputPortalContainer) {
        ui.inputPortalContainer.style.display = 'none';
    }
    if (ui.appContainer) {
        ui.appContainer.classList.add('visible');
    }
    console.log("showAppUI: Attempting to show Version/Viz buttons..."); // Log: Action attempt
    console.log("showAppUI: ui.versionInfoBtn exists?", !!ui.versionInfoBtn); // Log: Element check
    showElement(ui.versionInfoBtn, 'inline-flex');
    console.log("showAppUI: ui.toggleVizPaneBtn exists?", !!ui.toggleVizPaneBtn); // Log: Element check
    showElement(ui.toggleVizPaneBtn, 'inline-flex');

    const lastViewedVersion = localStorage.getItem(LAST_VIEWED_VERSION_KEY);
    const currentLatestVersion = changelogData.length > 0 ? changelogData[0].version : null;
    const isNewVersionAvailable = currentLatestVersion && currentLatestVersion !== lastViewedVersion;

    if (ui.versionInfoBtn) {
        ui.versionInfoBtn.classList.toggle('has-new-indicator', isNewVersionAvailable);
        if (isNewVersionAvailable) {
            console.log(`New version indicator shown. Current: ${currentLatestVersion}, Last Viewed: ${lastViewedVersion}`);
        }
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