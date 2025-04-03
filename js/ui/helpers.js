/* eslint-disable no-undef */
// File: code_llm/js/ui/helpers.js
import * as ui from '../uiElements.js';
import { resetCountsAndWarning } from '../core/textGeneration.js';
import { cleanupObjectUrls, cleanupDroppedFileObjects, setState } from '../state.js';
import { handleResetSettings } from '../config/settings.js';
import { toggleSection } from './sections.js';

export function showElement(element, displayType = 'block') {
    if (element) {
        element.style.display = displayType;
        element.classList.remove('hidden');
    }
}

export function hideElement(element) {
    if (element) {
        element.style.display = 'none';
        element.classList.add('hidden');
    }
}

export function setButtonDisabledState(button, isDisabled) {
    if (button) button.disabled = isDisabled;
}

export function setGenerateButtonState(isLoading) {
    ui.generateTextButton.disabled = isLoading;
    if (isLoading) {
        showElement(ui.generateBtnSpinner);
        hideElement(ui.generateBtnIcon);
        ui.generateBtnText.textContent = "Processing...";
    } else {
        hideElement(ui.generateBtnSpinner);
        showElement(ui.generateBtnIcon);
        ui.generateBtnText.textContent = "Generate Text File";
    }
}

export function displayError(userMessage, error = null) {
    let fullMessage = `Error:\n------\n${userMessage}`;
    if (error) {
        fullMessage += `\n\nDetails: ${error.message || error}`;
        console.error("Error:", error);
    }
    ui.outputText.value = fullMessage;
    resetCountsAndWarning();
    ui.tokenCountDiv.innerHTML = '<span class="text-red-600">An error occurred.</span>';

    showElement(ui.copyButton, 'flex');
    showElement(ui.downloadButton, 'flex');
    setButtonDisabledState(ui.copyButton, true); // Disable copy/download on error
    setButtonDisabledState(ui.downloadButton, true);
}

export function resetUI() {
    ui.directoryPicker.value = '';
    ui.zipPicker.value = '';
    ui.inputMessageDiv.textContent = '';
    ui.directoryStructureDiv.innerHTML = '';
    ui.extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No files loaded yet.</p>';
    resetOutputArea();

    hideElement(ui.generateTextButton);
    hideElement(ui.treeControlsDiv);
    hideElement(ui.directoryStructureDiv);
    hideElement(ui.presetsSection);
    hideElement(ui.commonExclusionsSection);
    hideElement(ui.filterPatternsSection);
    hideElement(ui.sizeFiltersSection);
    hideElement(ui.extensionFiltersSection);
    hideElement(ui.outputOptionsSection);
    hideElement(ui.loadingIndicator);

    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    setState({ pathZipMap: {}, currentRawTree: [] });
    setGenerateButtonState(false);

    handleResetSettings(); // Resets filters, options, and patterns

    toggleSection(ui.presetsContent, ui.togglePresetsBtn, false);
    toggleSection(ui.commonExclusionsContent, ui.toggleCommonExclusionsBtn, false);
    toggleSection(ui.filterPatternsContent, ui.toggleFilterPatternsBtn, false);
    toggleSection(ui.sizeFiltersContent, ui.toggleSizeFiltersBtn, false);
    toggleSection(ui.extensionFiltersContent, ui.toggleExtensionFiltersBtn, true);
    toggleSection(ui.outputOptionsContent, ui.toggleOutputOptionsBtn, false);

    showElement(ui.copyButton, 'flex');
    showElement(ui.downloadButton, 'flex');
    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
}


export function resetOutputArea() {
    ui.outputText.value = '';
    resetCountsAndWarning();
    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
}


export function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) {
    if (!buttonElement) return;

    // Handle select element differently
    if (buttonElement.tagName.toLowerCase() === 'select') {
        buttonElement.disabled = true;
        setTimeout(() => {
            // Check if the element still exists before re-enabling
            if (document.body.contains(buttonElement)) {
                buttonElement.disabled = false;
            }
        }, duration);
        return;
    }

    const originalHtml = buttonElement.innerHTML;
    const originalDisabled = buttonElement.disabled;

    buttonElement.innerHTML = messageHtml;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    buttonElement.disabled = true;

    setTimeout(() => {
        if (document.body.contains(buttonElement)) {
            buttonElement.innerHTML = originalHtml;
            if (typeof lucide !== 'undefined') lucide.createIcons();
            buttonElement.disabled = originalDisabled;
        }
    }, duration);
}