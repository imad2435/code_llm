// File: code_llm/js/ui/loading.js

import { closeCurrentlyOpenPanel } from './panels.js';
import * as ui from '../uiElements.js';
import { hideElement, showElement } from './helpers.js';
import { changelogData, LAST_VIEWED_VERSION_KEY } from './changelog.js';
import { setState, getState } from '../state.js'; // Import setState and getState

export function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage);
    if (ui.loadingIndicator) {
        ui.loadingIndicator.classList.add('visible');
    } else {
        console.warn("Loading indicator element not found.");
    }
    // Disable main interaction points during loading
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
    }
    if (ui.inputPortal) ui.inputPortal.style.pointerEvents = 'auto';
    if (ui.generateTextButton) ui.generateTextButton.disabled = false;
}

// --- New functions for App/Portal Visibility ---

export function showAppUI() {
    if (ui.inputPortalContainer) {
        ui.inputPortalContainer.style.display = 'none';
    }
    if (ui.appContainer) {
        ui.appContainer.classList.add('visible');
    }
    // Show header buttons when the main app UI is shown
    showElement(ui.versionInfoBtn, 'inline-flex');
    showElement(ui.toggleVizPaneBtn, 'inline-flex'); // Show Viz Toggle Button

    // Check if the current version is newer than the last viewed version
    const lastViewedVersion = localStorage.getItem(LAST_VIEWED_VERSION_KEY);
    const currentLatestVersion = changelogData.length > 0 ? changelogData[0].version : null;
    const isNewVersionAvailable = currentLatestVersion && currentLatestVersion !== lastViewedVersion;

    if (ui.versionInfoBtn) {
        // Add or remove the indicator class based on the comparison
        ui.versionInfoBtn.classList.toggle('has-new-indicator', isNewVersionAvailable);
        if (isNewVersionAvailable) {
            console.log(`New version indicator shown. Current: ${currentLatestVersion}, Last Viewed: ${lastViewedVersion}`);
        }
    }

    // Set initial state of visualizer toggle button (optional, could be done in its own init)
    // updateToggleVizPaneButtonState(getState().isVisualizerVisible);


    if (typeof lucide !== 'undefined') {
        setTimeout(() => {
            try {
                // Refresh icons for the whole container which now includes the potentially updated button
                if (ui.appContainer) {
                    lucide.createIcons({
                        nodes: [ui.appContainer], // Refresh all icons in the container
                        attrs: { 'stroke-width': 1.5 }
                    });
                }
                // Specifically ensure the indicator icon is created if the class was added
                if (ui.versionInfoBtn && ui.versionInfoBtn.classList.contains('has-new-indicator') && ui.versionInfoNewIndicator) {
                    lucide.createIcons({ nodes: [ui.versionInfoNewIndicator], attrs: { 'stroke-width': 2.5 } });
                }
            } catch (e) { console.error("Lucide error in app container:", e) }
        }, 50); // Delay slightly to ensure elements are rendered and class is applied
    }
}

export function hideAppUI() {
    if (ui.appContainer) {
        ui.appContainer.classList.remove('visible');
    }
    if (ui.inputPortalContainer) {
        ui.inputPortalContainer.style.display = 'flex';
    }
    closeCurrentlyOpenPanel();

    // Ensure optional panes/buttons are hidden when returning to portal
    hideElement(ui.paneVisualizer); // Hide visualizer pane
    hideElement(ui.versionInfoBtn); // Hide header buttons
    hideElement(ui.toggleVizPaneBtn);
    setState({ isVisualizerVisible: false }); // Reset state on hiding app
    // updateToggleVizPaneButtonState(false); // Update button visual state
}