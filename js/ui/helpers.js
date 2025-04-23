// File: code_llm/js/ui/helpers.js

import * as ui from '../uiElements.js';
import { resetCountsAndWarning } from '../core/textGeneration.js';
import { cleanupObjectUrls, cleanupDroppedFileObjects, setState, getState } from '../state.js';
import { handleResetSettings } from '../config/settings.js';
import { closeCurrentlyOpenPanel } from './panels.js';
import { showAppUI, hideAppUI } from './loading.js';

/**
 * Makes an element visible by removing the .hidden class.
 * Relies on CSS to define the actual display type (e.g., block, flex, inline-flex).
 * @param {HTMLElement | null} element - The element to show.
 */
export function showElement(element) {
    if (element) {
        element.classList.remove('hidden');
        // REMOVED: Direct style manipulation - rely on CSS classes
        // element.style.removeProperty('display'); // Optional: Explicitly remove inline display if needed
    }
}

export function hideElement(element) {
    if (element) {
        element.classList.add('hidden');
    }
}

export function setButtonDisabledState(button, isDisabled) {
    if (button) button.disabled = isDisabled;
}

export function setGenerateButtonState(isLoading) {
    if (!ui.generateTextButton) return;
    ui.generateTextButton.disabled = isLoading;
    const spinner = ui.generateBtnSpinner;
    const icon = ui.generateBtnIcon;
    const text = ui.generateBtnText;

    if (isLoading) {
        if (spinner) showElement(spinner, 'inline-block');
        if (icon) hideElement(icon);
        if (text) text.textContent = "Processing...";
    } else {
        if (spinner) hideElement(spinner);
        if (icon) showElement(icon, 'inline-block');
        if (text) text.textContent = "Generate Output";
    }
}

export function displayError(userMessage, error = null) {
    let fullMessage = `❌ Error: ${userMessage}`;
    if (error) {
        fullMessage += `\n\nDetails: ${error.message || String(error)}`;
        console.error("Error:", userMessage, error);
    }
    const editor = getState().monacoEditorInstance;
    if (editor) {
        editor.setValue(fullMessage);
        monaco.editor.setModelLanguage(editor.getModel(), 'plaintext');
        editor.revealLine(1);
    } else if (ui.monacoEditorContainer) {
        ui.monacoEditorContainer.textContent = fullMessage;
    }
    resetCountsAndWarning();
    if (ui.tokenCountDiv) {
        ui.tokenCountDiv.innerHTML = '<span class="text-red-500">Error</span>';
    }
    if (ui.lineCountDiv) ui.lineCountDiv.textContent = 'Lines: --';
    if (ui.charCountDiv) ui.charCountDiv.textContent = 'Chars: --';

    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
    setGenerateButtonState(false);
}

export function resetUI() {
    console.log("Resetting UI to initial state...");
    if (ui.directoryPicker) ui.directoryPicker.value = '';
    if (ui.zipPicker) ui.zipPicker.value = '';

    hideAppUI();

    if (ui.directoryStructureDiv) ui.directoryStructureDiv.innerHTML = '<p class="text-sm text-center text-gray-500 p-4">Load a project to see the file tree.</p>';
    if (ui.extensionFiltersContent) ui.extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">Load files to see available extensions.</p>'; // Inside panel
    if (ui.outputText) ui.outputText.value = '';

    resetOutputArea();

    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    setState({ pathZipMap: {}, currentRawTree: [] });

    try {
        handleResetSettings();
    } catch (e) {
        console.error("Error during handleResetSettings:", e);
        if (ui.filterPresetsSelect) ui.filterPresetsSelect.value = "";
        // reset other known config inputs
    }


    closeCurrentlyOpenPanel();

    setGenerateButtonState(false);
    hideElement(ui.generateBtnSpinner);

    console.log("UI Reset Complete.");
}


export function resetOutputArea() {
    const editor = getState().monacoEditorInstance;
    if (editor) {
        editor.setValue('');
        monaco.editor.setModelLanguage(editor.getModel(), 'plaintext');
    } else if (ui.monacoEditorContainer) {
        ui.monacoEditorContainer.textContent = '';
    }
    resetCountsAndWarning();
    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
}


export function showTemporaryFeedback(buttonElement, messageHtml, duration = 2000) {
    if (!buttonElement || buttonElement.disabled) return;

    if (buttonElement.tagName.toLowerCase() === 'select') {
        const originalDisabled = buttonElement.disabled;
        buttonElement.disabled = true;
        setTimeout(() => {
            if (document.body.contains(buttonElement)) {
                buttonElement.disabled = originalDisabled;
            }
        }, duration);
        return;
    }

    const originalHtml = buttonElement.innerHTML;
    const originalDisabled = buttonElement.disabled;

    buttonElement.innerHTML = messageHtml;
    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({
                nodes: [buttonElement],
                attrs: { 'stroke-width': 1.5 }
            });
        } catch (e) { console.error("Lucide error in feedback:", e) }
    }
    buttonElement.disabled = true;

    setTimeout(() => {
        if (document.body.contains(buttonElement)) {
            buttonElement.innerHTML = originalHtml;
            if (typeof lucide !== 'undefined') {
                try {
                    lucide.createIcons({
                        nodes: [buttonElement],
                        attrs: { 'stroke-width': 1.5 }
                    });
                } catch (e) { console.error("Lucide error restoring button:", e) }
            }
            buttonElement.disabled = originalDisabled;
        }
    }, duration);
}