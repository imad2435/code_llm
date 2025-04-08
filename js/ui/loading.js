// File: code_llm/js/ui/loading.js - UPDATED

import { closeCurrentlyOpenPanel } from './panels.js';
import * as ui from '../uiElements.js';
import { hideElement, showElement } from './helpers.js';

export function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage);
    if (ui.loadingIndicator) {
        ui.loadingIndicator.classList.add('visible'); // Use class for visibility
    } else {
        console.warn("Loading indicator element not found.");
    }
    // Disable main interaction points during loading
    if (ui.inputPortal) ui.inputPortal.style.pointerEvents = 'none';
    if (ui.generateTextButton) ui.generateTextButton.disabled = true;
    // Potentially disable panel trigger buttons as well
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
    // Re-enable interaction points
    if (ui.inputPortal) ui.inputPortal.style.pointerEvents = 'auto';
    if (ui.generateTextButton) ui.generateTextButton.disabled = false; // Or set based on app state
}

// --- New functions for App/Portal Visibility ---

export function showAppUI() {
    if (ui.inputPortalContainer) {
        // Completely hide the portal instead of just making it transparent
        ui.inputPortalContainer.style.display = 'none';
    }
    if (ui.appContainer) {
        // Keep the opacity transition for the app itself
        ui.appContainer.classList.add('visible');
    }
    // Ensure icons are rendered in the main app container once visible
    if (typeof lucide !== 'undefined') {
        setTimeout(() => {
            try {
                // Check if container exists before creating icons
                if (ui.appContainer) {
                    lucide.createIcons({
                        nodes: [ui.appContainer], // Scope icon creation
                        attrs: { 'stroke-width': 1.5 }
                    });
                }
            } catch (e) { console.error("Lucide error in app container:", e) }
        }, 50);
    }
}

export function hideAppUI() {
    // Reverts to the initial portal state
    if (ui.appContainer) {
        ui.appContainer.classList.remove('visible');
    }
    if (ui.inputPortalContainer) {
        // Restore the display property (it uses flex for centering)
        ui.inputPortalContainer.style.display = 'flex';
        // Opacity is handled by the container itself initially, no need to set here.
        // Pointer events are implicitly handled by display.
    }
    // Close any open panels when hiding the app - Now this call will work
    closeCurrentlyOpenPanel(); // <--- This call was causing the error
}