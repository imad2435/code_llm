/* eslint-disable no-undef */
// File: code_llm/js/core/clipboardDownload.js
import * as ui from '../uiElements.js';
import { showTemporaryFeedback, displayError } from '../ui/helpers.js';
import { getState } from '../state.js'; // Import getState

export function handleCopyText() {
    // Get value from Monaco Editor instance
    const editor = getState().monacoEditorInstance;
    const textToCopy = editor ? editor.getValue() : ''; // Get value from state
    if (ui.copyButton.disabled || !textToCopy.trim() || textToCopy.startsWith("❌ Error:")) {
        console.warn("Copy attempted on disabled button or invalid content.");
        return;
    }

    copyToClipboard(textToCopy)
        .then(() => showTemporaryFeedback(ui.copyButton, '<i data-lucide="check" class="w-5 h-5 mr-2"></i> Copied!'))
        .catch(err => {
            alert('Failed to copy automatically. You might need to copy manually.');
            console.error('Failed to copy: ', err);
        });
}

export function handleDownloadText() {
    // Get value from Monaco Editor instance
    const editor = getState().monacoEditorInstance;
    const textToDownload = editor ? editor.getValue() : ''; // Get value from state
    if (ui.downloadButton.disabled || !textToDownload.trim() || textToDownload.startsWith("❌ Error:")) {
        console.warn("Download attempted on disabled button or invalid content.");
        return;
    }

    try {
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

function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).catch(err => {
            console.warn("Clipboard API failed, attempting fallback:", err);
            return fallbackCopyToClipboard(text);
        });
    } else {
        return fallbackCopyToClipboard(text);
    }
}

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