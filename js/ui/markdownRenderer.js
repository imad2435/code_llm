// File: js/ui/markdownRenderer.js

import * as ui from '../uiElements.js';
import { playSound } from '../core/audioManager.js';
import { copyToClipboard } from '../core/clipboardDownload.js';

let md;

/**
 * Handles clicks within the markdown output area, specifically for copy buttons.
 * @param {MouseEvent} event - The click event.
 */
function handleMarkdownAreaClick(event) {
    const copyBtn = event.target.closest('.copy-code-btn');
    if (!copyBtn) return;

    const wrapper = copyBtn.closest('.code-block-wrapper');
    const codeElement = wrapper?.querySelector('code');
    if (!codeElement) return;

    const codeToCopy = codeElement.textContent;

    copyToClipboard(codeToCopy).then(() => {
        playSound('click_confirm');
        copyBtn.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i>';
        copyBtn.classList.add('copied');
        if (typeof lucide !== 'undefined') {
            lucide.createIcons({ nodes: [copyBtn] });
        }
        setTimeout(() => {
            copyBtn.innerHTML = '<i data-lucide="copy" class="w-4 h-4"></i>';
            copyBtn.classList.remove('copied');
            if (typeof lucide !== 'undefined') {
                lucide.createIcons({ nodes: [copyBtn] });
            }
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy code from block:', err);
        copyBtn.innerHTML = '<i data-lucide="x" class="w-4 h-4"></i>';
        // Add error state visual if desired
        if (typeof lucide !== 'undefined') {
            lucide.createIcons({ nodes: [copyBtn] });
        }
    });
}


/**
 * Initializes the markdown-it instance and sets up event listeners for the viewer.
 */
export function initializeMarkdownRenderer() {
    if (window.markdownit) {
        md = window.markdownit({
            html: false, // Do not allow HTML in Markdown
            xhtmlOut: false,
            breaks: true,
            linkify: true,
            typographer: true,
            quotes: '“”‘’',
        });

        // Override the default fence renderer to add a wrapper and copy button
        const defaultFenceRenderer = md.renderer.rules.fence;
        md.renderer.rules.fence = (tokens, idx, options, env, self) => {
            const originalRendered = defaultFenceRenderer(tokens, idx, options, env, self);
            return `
                <div class="code-block-wrapper">
                    <button class="copy-code-btn" title="Copy code"><i data-lucide="copy" class="w-4 h-4"></i></button>
                    ${originalRendered}
                </div>`;
        };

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
        ui.markdownOutputArea.addEventListener('click', handleMarkdownAreaClick);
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
        if (typeof lucide !== 'undefined') {
            const iconsInOutput = ui.markdownOutputArea.querySelectorAll('[data-lucide]');
            if (iconsInOutput.length > 0) {
                lucide.createIcons({ nodes: Array.from(iconsInOutput) });
            }
        }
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