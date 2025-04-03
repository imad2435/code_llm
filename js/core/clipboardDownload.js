/* eslint-disable no-undef */
// File: code_llm/js/core/clipboardDownload.js
import * as ui from '../uiElements.js';
import { showTemporaryFeedback, displayError } from '../ui/helpers.js';

export function handleCopyText() {
    const textToCopy = ui.outputText.value;
    // Prevent copy if button is disabled, text is empty, or it's an error message
    if (ui.copyButton.disabled || !textToCopy.trim() || textToCopy.startsWith("Error:\n------")) {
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
    const textToDownload = ui.outputText.value;
    // Prevent download if button is disabled, text is empty, or it's an error message
    if (ui.downloadButton.disabled || !textToDownload.trim() || textToDownload.startsWith("Error:\n------")) {
        console.warn("Download attempted on disabled button or invalid content.");
        return;
    }

    try {
        const blob = new Blob([textToDownload], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'repo2txt_output.txt'; // Default filename
        document.body.appendChild(a); // Required for Firefox
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Error creating download:", error);
        displayError('Could not initiate download.', error);
    }
}

function copyToClipboard(text) {
    // Use Clipboard API if available and in a secure context
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).catch(err => {
            // Fallback if Clipboard API fails (e.g., permission denied)
            console.warn("Clipboard API failed, attempting fallback:", err);
            return fallbackCopyToClipboard(text);
        });
    } else {
        // Fallback for insecure contexts or older browsers
        return fallbackCopyToClipboard(text);
    }
}

// Fallback using execCommand (less reliable and might be deprecated)
function fallbackCopyToClipboard(text) {
    return new Promise((resolve, reject) => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed'; // Prevent scrolling to bottom
        ta.style.opacity = '0'; // Make it invisible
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