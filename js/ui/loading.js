// File: code_llm/js/ui/loading.js

import { closeCurrentlyOpenPanel } from './panels.js';
import * as ui from '../uiElements.js';
import { hideElement, showElement } from './helpers.js';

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
    // Show the version button when the main app UI is shown
    showElement(ui.versionInfoBtn, 'inline-flex'); // Show the version button
    // Add the 'new' indicator class initially
    if (ui.versionInfoBtn) {
        ui.versionInfoBtn.classList.add('has-new-indicator');
    }


    if (typeof lucide !== 'undefined') {
        setTimeout(() => {
            try {
                // Refresh icons for the whole container which now includes the new button and indicator
                if (ui.appContainer) {
                    lucide.createIcons({
                        nodes: [ui.appContainer],
                        attrs: { 'stroke-width': 1.5 } // Refresh main icons
                    });
                }
                if (ui.versionInfoBtn.classList.contains('has-new-indicator') && ui.versionInfoNewIndicator) {
                    lucide.createIcons({ nodes: [ui.versionInfoNewIndicator], attrs: { 'stroke-width': 2.5 } }); // Ensure indicator icon renders
                }
            } catch (e) { console.error("Lucide error in app container:", e) }
        }, 50); // Delay slightly to ensure elements are rendered
    }
}

export function hideAppUI() {
    if (ui.appContainer) {
        ui.appContainer.classList.remove('visible');
    }
    if (ui.inputPortalContainer) {
        ui.inputPortalContainer.style.display = 'flex';
        // Opacity is handled by the container itself initially, no need to set here.
        // Pointer events are implicitly handled by display.
    }
    closeCurrentlyOpenPanel();
}