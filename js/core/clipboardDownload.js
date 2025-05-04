/* eslint-disable no-undef */
// File: code_llm/js/core/clipboardDownload.js
import * as ui from '../uiElements.js';
import { showTemporaryFeedback, displayError } from '../ui/helpers.js';
import { getState } from '../state.js';
import { playSound } from './audioManager.js';

/**
 * Copies the text content from the Monaco editor to the clipboard.
 * Handles disabled state and provides user feedback.
 * @returns {void}
 */
export function handleCopyText() {
    const editor = getState().monacoEditorInstance;
    const textToCopy = editor ? editor.getValue() : '';
    if (ui.copyButton.disabled || !textToCopy.trim() || textToCopy.startsWith("❌ Error:")) {
        console.warn("Copy attempted on disabled button or invalid content.");
        return;
    }

    copyToClipboard(textToCopy)
        .then(() => { playSound('click_confirm'); showTemporaryFeedback(ui.copyButton, '<i data-lucide="check" class="w-5 h-5 mr-2"></i> Copied!'); })
        .catch(err => {
            playSound('ui_error');
            alert('Failed to copy automatically. You might need to copy manually.');
            console.error('Failed to copy: ', err);
        });
}

/**
 * Initiates a download of the Monaco editor's content as a text file.
 * Handles disabled state.
 * @returns {void}
 */
export function handleDownloadText() {
    const editor = getState().monacoEditorInstance;
    const textToDownload = editor ? editor.getValue() : '';
    if (ui.downloadButton.disabled || !textToDownload.trim() || textToDownload.startsWith("❌ Error:")) {
        console.warn("Download attempted on disabled button or invalid content.");
        return;
    }

    try {
        playSound('click_confirm');
        const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'CodeLLM_output.txt';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Error creating download:", error);
        displayError('Could not initiate download.', error);
    }
}

/**
 * Attempts to copy the provided text to the clipboard using the modern Clipboard API,
 * with a fallback to the deprecated `document.execCommand`.
 * @param {string} text - The text to copy.
 * @returns {Promise<void>} A promise that resolves on successful copy or rejects on failure.
 */
export function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        // Use modern Clipboard API if available and in secure context
        return navigator.clipboard.writeText(text).catch(err => {
            console.warn("Clipboard API failed, attempting fallback:", err);
            return fallbackCopyToClipboard(text);
        });
    } else {
        return fallbackCopyToClipboard(text);
    }
}

/**
 * Fallback method to copy text using `document.execCommand('copy')`.
 * Creates a temporary textarea element.
 * @param {string} text - The text to copy.
 * @returns {Promise<void>} A promise that resolves on successful copy or rejects on failure.
 */
function fallbackCopyToClipboard(text) {
    return new Promise((resolve, reject) => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        try {
            const success = document.execCommand('copy');
            if (success) {
                resolve();
            } else {
                reject(new Error('execCommand failed'));
            }
        } catch (err) {
            reject(err);
        } finally {
            document.body.removeChild(ta);
        }
    });
}