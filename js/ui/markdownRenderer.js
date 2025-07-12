// File: js/ui/markdownRenderer.js

import * as ui from '../uiElements.js';
import { playSound } from '../core/audioManager.js';

let md;

/**
 * Initializes the markdown-it instance and sets up event listeners for the viewer.
 */
export function initializeMarkdownRenderer() {
    if (window.markdownit) {
        md = window.markdownit({
            html: false,
            xhtmlOut: false,
            breaks: true,
            linkify: true,
            typographer: true,
            quotes: '“”‘’',
        });
        console.log("markdown-it for viewer initialized.");
    } else {
        console.error("markdown-it library not found. Markdown viewer will be disabled.");
        if (ui.markdownViewerBtn) ui.markdownViewerBtn.disabled = true;
        return;
    }

    if (ui.markdownViewerModal && ui.markdownViewerCloseBtn && ui.markdownInputArea) {
        ui.markdownViewerCloseBtn.addEventListener('click', closeMarkdownViewer);
        ui.markdownViewerModal.addEventListener('click', (e) => {
            if (e.target === ui.markdownViewerModal) {
                closeMarkdownViewer();
            }
        });
        ui.markdownInputArea.addEventListener('input', handleMarkdownInput);
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && ui.markdownViewerModal?.classList.contains('visible')) {
            closeMarkdownViewer();
        }
    });
}

/**
 * Renders the provided markdown text into the output pane.
 * @param {string} markdownText - The markdown string to render.
 */
function render(markdownText) {
    if (!md || !ui.markdownOutputArea) return;
    try {
        const html = md.render(markdownText || '');
        ui.markdownOutputArea.innerHTML = html;
    } catch (error) {
        console.error("Error rendering Markdown:", error);
        ui.markdownOutputArea.textContent = `Error rendering Markdown: ${error.message}`;
    }
}

/**
 * Handles the input event on the markdown textarea, triggering a re-render.
 */
function handleMarkdownInput() {
    if (ui.markdownInputArea) {
        render(ui.markdownInputArea.value);
    }
}

/**
 * Opens the markdown viewer modal.
 */
export function openMarkdownViewer() {
    if (!ui.markdownViewerModal) return;
    playSound('modal_open');
    ui.markdownViewerModal.classList.add('visible');
    ui.markdownInputArea.focus();
}

/**
 * Closes the markdown viewer modal.
 */
function closeMarkdownViewer() {
    if (!ui.markdownViewerModal) return;
    playSound('modal_close');
    ui.markdownViewerModal.classList.remove('visible');
}