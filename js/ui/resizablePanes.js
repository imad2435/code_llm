// File: js/ui/resizablePanes.js

import { getState } from '../state.js';

/**
 * Initializes the resizable functionality for vertical pane dividers.
 */
export function initializeResizablePanes() {
    const resizers = document.querySelectorAll('.resizer-vertical');
    let currentResizer = null;
    let startX, startWidthLeft, startWidthRight;
    let leftPane, rightPane;

    /**
     * Handles the mouse down event on a resizer element.
     * @param {MouseEvent} e - The mouse event.
     */
    function onMouseDown(e) {
        currentResizer = e.target;
        leftPane = currentResizer.previousElementSibling;
        rightPane = currentResizer.nextElementSibling;

        if (!leftPane || !rightPane || leftPane.classList.contains('resizer-vertical') || rightPane.classList.contains('resizer-vertical')) {
            console.warn("Could not find valid adjacent panes for resizer:", currentResizer);
            currentResizer = null;
            return;
        }

        startX = e.clientX;
        startWidthLeft = leftPane.offsetWidth;
        startWidthRight = rightPane.offsetWidth;

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        document.body.classList.add('resizing-vertical');
        leftPane.style.transition = 'none';
        rightPane.style.transition = 'none';
        if (currentResizer) currentResizer.style.transition = 'none';
    }

    /**
     * Handles the mouse move event during resizing.
     * @param {MouseEvent} e - The mouse event.
     */
    function onMouseMove(e) {
        if (!currentResizer || !leftPane || !rightPane) return;

        const deltaX = e.clientX - startX;
        let newLeftWidth = startWidthLeft + deltaX;
        let newRightWidth = startWidthRight - deltaX;

        const minWidthLeft = parseInt(getComputedStyle(leftPane).minWidth, 10) || 150;
        const minWidthRight = parseInt(getComputedStyle(rightPane).minWidth, 10) || 150;

        if (newLeftWidth < minWidthLeft) {
            newRightWidth += (newLeftWidth - minWidthLeft);
            newLeftWidth = minWidthLeft;
        }
        if (newRightWidth < minWidthRight) {
            newLeftWidth += (newRightWidth - minWidthRight);
            newRightWidth = minWidthRight;
        }
        newLeftWidth = Math.max(minWidthLeft, newLeftWidth);
        newRightWidth = Math.max(minWidthRight, newRightWidth);

        leftPane.style.flexBasis = `${newLeftWidth}px`;
        rightPane.style.flexBasis = `${newRightWidth}px`;
        leftPane.style.flexGrow = '0';
        leftPane.style.flexShrink = '0';
        rightPane.style.flexGrow = '0';
        rightPane.style.flexShrink = '0';
    }

    /**
     * Handles the mouse up event, ending the resize operation.
     */
    function onMouseUp() {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.classList.remove('resizing-vertical');

        if (leftPane) {
            leftPane.style.removeProperty('transition');
        }
        if (rightPane) {
            rightPane.style.removeProperty('transition');
        }
        if (currentResizer) {
            currentResizer.style.removeProperty('transition');
        }

        currentResizer = null;
        leftPane = null;
        rightPane = null;

        // Trigger layout recalc for Monaco editor if present
        const editorInstance = getState().monacoEditorInstance; // Correct way: Get from state
        if (editorInstance && typeof editorInstance.layout === 'function') { // Check if layout exists
            // Call layout without timeout first, often works fine
            editorInstance.layout();
            console.log("Triggered Monaco Editor layout recalc after resize.");
        } else if (editorInstance) {
            console.warn("Monaco editor instance found, but layout() method missing?");
        }
    }

    resizers.forEach(resizer => {
        resizer.addEventListener('mousedown', onMouseDown);
    });

    console.log("Resizable Pane dividers initialized.");
}
/* (End of file) */

/**
 * Resets the pane layout to default proportions.
 * Assumes specific initial flex-basis percentages or hardcoded defaults.
 */
export function resetPaneLayout() {
    console.log("Resetting pane layout...");
    const navigator = document.getElementById('pane-navigator');
    const command = document.getElementById('pane-command-center');
    const preview = document.getElementById('pane-preview');
    const visualizer = document.getElementById('pane-visualizer');

    const defaultBasis = {
        navigator: '28%',
        command: '18%',
        preview: '28%',
        visualizerVisible: '25%',
        visualizerHidden: '0%'
    };

    if (navigator) {
        navigator.style.flexBasis = defaultBasis.navigator;
        navigator.style.flexGrow = '0';
        navigator.style.flexShrink = '0';
    }
    if (command) {
        command.style.flexBasis = defaultBasis.command;
        command.style.flexGrow = '1';
        command.style.flexShrink = '0';
    }
    if (preview) {
        preview.style.flexBasis = defaultBasis.preview;
        preview.style.flexGrow = '0';
        preview.style.flexShrink = '0';
    }
    if (visualizer) {
        const isHidden = visualizer.classList.contains('hidden');
        visualizer.style.flexBasis = isHidden ? defaultBasis.visualizerHidden : defaultBasis.visualizerVisible;
        visualizer.style.flexGrow = '0';
        visualizer.style.flexShrink = '0';
        visualizer.style.opacity = isHidden ? '0' : '1';
    }

    // Trigger layout recalc for Monaco editor if present
    const editorInstance = getState().monacoEditorInstance; // Correct way: Get from state
    if (editorInstance && typeof editorInstance.layout === 'function') { // Check if layout exists
        // Using a slight delay can sometimes help if the DOM update isn't immediate
        setTimeout(() => {
            if (getState().monacoEditorInstance) { // Check again inside timeout
                getState().monacoEditorInstance.layout();
                console.log("Triggered Monaco Editor layout recalc after reset.");
            }
        }, 50);
    } else if (editorInstance) {
        console.warn("Monaco editor instance found during reset, but layout() method missing?");
    }
    console.log("Pane layout reset.");
}