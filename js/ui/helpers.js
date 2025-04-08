// File: code_llm/js/ui/helpers.js - UPDATED

import * as ui from '../uiElements.js';
import { resetCountsAndWarning } from '../core/textGeneration.js';
// Import getState along with setState
import { cleanupObjectUrls, cleanupDroppedFileObjects, setState, getState } from '../state.js';
import { handleResetSettings } from '../config/settings.js';
import { closeCurrentlyOpenPanel } from './panels.js';
import { showAppUI, hideAppUI } from './loading.js';

export function showElement(element, displayType = 'block') {
    // Use Tailwind classes where possible, fallback to style
    if (element) {
        element.classList.remove('hidden');
        // Tailwind might handle display type, but set explicitly if needed
        if (!element.classList.contains('flex') && !element.classList.contains('grid') /* etc. */) {
            element.style.display = displayType;
        }
    }
}

export function hideElement(element) {
    if (element) {
        element.classList.add('hidden');
        // Optionally reset display style if needed, but 'hidden' usually suffices
        // element.style.display = 'none';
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
        if (spinner) showElement(spinner, 'inline-block'); // Use inline-block for spinner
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
    const editor = getState().monacoEditorInstance; // Get instance from state
    if (editor) {
        editor.setValue(fullMessage);
        monaco.editor.setModelLanguage(editor.getModel(), 'plaintext');
        editor.revealLine(1);
    } else if (ui.monacoEditorContainer) {
        ui.monacoEditorContainer.textContent = fullMessage;
    }
    resetCountsAndWarning();
    if (ui.tokenCountDiv) {
        ui.tokenCountDiv.innerHTML = '<span class="text-red-500">Error</span>'; // Use theme error color if defined
    }
    if (ui.lineCountDiv) ui.lineCountDiv.textContent = 'Lines: --';
    if (ui.charCountDiv) ui.charCountDiv.textContent = 'Chars: --';

    // Ensure output buttons are disabled on error
    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
    setGenerateButtonState(false); // Stop loading state if error occurs during generation
}

export function resetUI() {
    console.log("Resetting UI to initial state...");
    // 1. Reset Input Elements (might not be necessary if portal handles this)
    if (ui.directoryPicker) ui.directoryPicker.value = '';
    if (ui.zipPicker) ui.zipPicker.value = '';

    // 2. Hide App, Show Portal
    hideAppUI();

    // 3. Clear Dynamic Content Areas
    if (ui.directoryStructureDiv) ui.directoryStructureDiv.innerHTML = '<p class="text-sm text-center text-gray-500 p-4">Load a project to see the file tree.</p>';
    if (ui.extensionFiltersContent) ui.extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">Load files to see available extensions.</p>'; // Inside panel
    if (ui.outputText) ui.outputText.value = '';

    // 4. Reset Counts and Output Buttons
    resetOutputArea();

    // 5. Reset State
    cleanupObjectUrls();
    cleanupDroppedFileObjects();
    setState({ pathZipMap: {}, currentRawTree: [] });

    // 6. Reset Configuration to Default (calls handleResetSettings)
    // handleResetSettings needs to be aware it shouldn't try to toggle sections anymore
    // It should reset form values within the panels.
    try {
        handleResetSettings(); // This function itself will need refactoring
    } catch (e) {
        console.error("Error during handleResetSettings:", e);
        // Attempt manual reset of common fields if handleResetSettings fails
        if (ui.filterPresetsSelect) ui.filterPresetsSelect.value = "";
        // ... reset other known config inputs
    }


    // 7. Ensure panels are closed
    closeCurrentlyOpenPanel();

    // 8. Reset Generate Button State
    setGenerateButtonState(false);
    hideElement(ui.generateBtnSpinner); // Ensure spinner is hidden

    console.log("UI Reset Complete.");
}


export function resetOutputArea() {
    const editor = getState().monacoEditorInstance; // Get instance from state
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

    // Special handling for SELECT elements (just disable briefly)
    if (buttonElement.tagName.toLowerCase() === 'select') {
        const originalDisabled = buttonElement.disabled;
        buttonElement.disabled = true;
        setTimeout(() => {
            // Check if element still exists and wasn't disabled for other reasons
            if (document.body.contains(buttonElement)) {
                buttonElement.disabled = originalDisabled;
            }
        }, duration);
        return;
    }

    const originalHtml = buttonElement.innerHTML;
    const originalDisabled = buttonElement.disabled;

    buttonElement.innerHTML = messageHtml;
    // Ensure icons are rendered in the feedback message
    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({
                nodes: [buttonElement],
                attrs: { 'stroke-width': 1.5 }
            });
        } catch (e) { console.error("Lucide error in feedback:", e) }
    }
    buttonElement.disabled = true; // Disable during feedback

    setTimeout(() => {
        if (document.body.contains(buttonElement)) {
            buttonElement.innerHTML = originalHtml;
            // Re-render original icons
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