// File: code_llm/js/ui/loading.js
import * as ui from '../uiElements.js';
import { showElement, hideElement } from './helpers.js';

export function showLoading(initialMessage = "Processing...") {
    updateLoadingMessage(initialMessage);
    showElement(ui.loadingIndicator, 'flex');
    ui.directoryPicker.disabled = true;
    ui.zipPicker.disabled = true;
}

export function updateLoadingMessage(message) {
    if (ui.loadingIndicator && ui.loadingMessage) {
        ui.loadingMessage.textContent = message;
    }
}

export function hideLoading() {
    hideElement(ui.loadingIndicator);
    ui.directoryPicker.disabled = false;
    ui.zipPicker.disabled = false;
}