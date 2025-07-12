// File: js/ui/diffViewer.js

import * as ui from '../uiElements.js';
import { playSound } from '../core/audioManager.js';

let dmp;

/**
 * Initializes the diff_match_patch instance and sets up event listeners for the viewer.
 */
export function initializeDiffViewer() {
    if (typeof diff_match_patch === 'undefined') {
        console.error("diff_match_patch library not found. Diff viewer will be disabled.");
        if (ui.diffViewerBtn) ui.diffViewerBtn.disabled = true;
        return;
    }

    dmp = new diff_match_patch();
    console.log("diff_match_patch for viewer initialized.");

    if (ui.diffViewerModal && ui.diffViewerCloseBtn && ui.diffInputA && ui.diffInputB) {
        ui.diffViewerCloseBtn.addEventListener('click', closeDiffViewer);
        ui.diffViewerModal.addEventListener('click', (e) => {
            if (e.target === ui.diffViewerModal) {
                closeDiffViewer();
            }
        });
        ui.diffInputA.addEventListener('input', handleDiffInput);
        ui.diffInputB.addEventListener('input', handleDiffInput);
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && ui.diffViewerModal?.classList.contains('visible')) {
            closeDiffViewer();
        }
    });
}

/**
 * Handles the input event on either textarea, triggering a re-diff.
 */
function handleDiffInput() {
    if (!ui.diffInputA || !ui.diffInputB || !ui.diffOutputArea) return;

    const text1 = ui.diffInputA.value;
    const text2 = ui.diffInputB.value;
    const diffs = dmp.diff_main(text1, text2);
    dmp.diff_cleanupSemantic(diffs);
    const html = diffsToPrettyHtml(diffs);
    ui.diffOutputArea.innerHTML = html;
}

/**
 * Converts a diff array into a pretty HTML report.
 * @param {Array} diffs - An array of diff tuples.
 * @returns {string} The HTML representation.
 */
function diffsToPrettyHtml(diffs) {
    let html = '';
    const pattern_amp = /&/g;
    const pattern_lt = /</g;
    const pattern_gt = />/g;
    const pattern_para = /\n/g;
    for (let x = 0; x < diffs.length; x++) {
        const op = diffs[x][0];    // Operation (insert, delete, equal)
        let data = diffs[x][1];  // Text of change.
        let text = data.replace(pattern_amp, '&').replace(pattern_lt, '<')
            .replace(pattern_gt, '>').replace(pattern_para, '<br>');
        switch (op) {
            case 1: // DIFF_INSERT
                html += '<ins>' + text + '</ins>';
                break;
            case -1: // DIFF_DELETE
                html += '<del>' + text + '</del>';
                break;
            case 0: // DIFF_EQUAL
                html += '<span>' + text + '</span>';
                break;
        }
    }
    return html;
}


/**
 * Opens the diff viewer modal.
 */
export function openDiffViewer() {
    if (!ui.diffViewerModal) return;
    playSound('modal_open');
    ui.diffViewerModal.classList.add('visible');
    ui.diffInputA.focus();
}

/**
 * Closes the diff viewer modal.
 */
function closeDiffViewer() {
    if (!ui.diffViewerModal) return;
    playSound('modal_close');
    ui.diffViewerModal.classList.remove('visible');
}