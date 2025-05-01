// File: js/ui/resizableConfigPanels.js

/**
 * Initializes resizable functionality for configuration panels.
 */
export function initializeResizableConfigPanels() {
    const panels = document.querySelectorAll('.contextual-config-panel');

    panels.forEach(panel => {
        const resizer = panel.querySelector('.config-panel-resizer');
        if (resizer) {
            setupPanelResizer(panel, resizer);
        } else {
            console.warn(`Resizer element not found for panel: ${panel.id}`);
        }
    });
    console.log("Resizable Config Panels Initialized.");
}

function setupPanelResizer(panelElement, resizerElement) {
    let isResizing = false;
    let startX = 0;
    let startWidth = 0;

    function onMouseDown(e) {
        // Prevent drag if panel is not visible or if it's not a left-click
        if (!panelElement.classList.contains('visible') || e.button !== 0) return;

        isResizing = true;
        startX = e.clientX;
        startWidth = panelElement.offsetWidth;
        resizerElement.classList.add('resizing');
        document.body.style.cursor = 'ew-resize'; // Global cursor
        document.body.style.userSelect = 'none'; // Prevent text selection

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    }

    function onMouseMove(e) {
        if (!isResizing) return;

        const deltaX = e.clientX - startX;
        // Moving mouse left (negative deltaX) should increase width
        let newWidth = startWidth - deltaX;

        // Apply constraints
        const minWidth = parseInt(getComputedStyle(panelElement).minWidth, 10) || 250;
        const maxWidthPercentage = 80; // e.g., max 80% of viewport width
        const maxWidth = window.innerWidth * (maxWidthPercentage / 100);

        newWidth = Math.max(minWidth, Math.min(newWidth, maxWidth));

        panelElement.style.width = `${newWidth}px`;
        // Monaco layout adjustment might be needed here if editor is inside,
        // but typically panels resize infrequently enough that layout on mouseup is sufficient.
    }

    function onMouseUp() {
        if (!isResizing) return;

        isResizing = false;
        resizerElement.classList.remove('resizing');
        document.body.style.cursor = ''; // Reset global cursor
        document.body.style.userSelect = ''; // Re-enable text selection

        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);

        // Trigger layout recalc for potential Monaco editors inside the panel
        const promptEditor = panelElement.querySelector('#promptTemplateEditorContainer .monaco-editor');
        if (promptEditor && typeof monaco !== 'undefined' && promptStudioMonacoEditor) {
            setTimeout(() => {
                if (promptStudioMonacoEditor) promptStudioMonacoEditor.layout();
            }, 50);
        }
        // Also handle main editor if panels overlap or affect its container significantly
        // (though less likely with these side panels)
        // const mainEditor = document.getElementById('monacoEditorContainer .monaco-editor');
        // if (mainEditor && typeof monaco !== 'undefined' && getState().monacoEditorInstance) {
        //    getState().monacoEditorInstance.layout();
        // }
    }

    resizerElement.addEventListener('mousedown', onMouseDown);
}