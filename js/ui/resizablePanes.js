// File: js/ui/resizablePanes.js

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
        // Disable transitions during resize for smoother feel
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

        // Apply minimum width constraints
        if (newLeftWidth < minWidthLeft) {
            newRightWidth += (newLeftWidth - minWidthLeft); // Adjust right pane
            newLeftWidth = minWidthLeft;
        }
        if (newRightWidth < minWidthRight) {
            newLeftWidth += (newRightWidth - minWidthRight); // Adjust left pane
            newRightWidth = minWidthRight;
        }
        // Final check to prevent negative widths after adjustments
        newLeftWidth = Math.max(minWidthLeft, newLeftWidth);
        newRightWidth = Math.max(minWidthRight, newRightWidth);


        // Use flex-basis in pixels for direct control
        leftPane.style.flexBasis = `${newLeftWidth}px`;
        rightPane.style.flexBasis = `${newRightWidth}px`;
        // Ensure panes don't grow/shrink beyond their basis during drag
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

        // Restore transitions and allow flex grow/shrink if desired (or keep at 0)
        if (leftPane) {
            leftPane.style.removeProperty('transition');
            // Decide if flex-grow should be restored based on original CSS
            // leftPane.style.flexGrow = '...'; // Or remove style to revert to CSS
        }
        if (rightPane) {
            rightPane.style.removeProperty('transition');
            // Decide if flex-grow should be restored based on original CSS
            // rightPane.style.flexGrow = '...'; // Or remove style to revert to CSS
        }
        if (currentResizer) {
            currentResizer.style.removeProperty('transition');
        }

        currentResizer = null;
        leftPane = null;
        rightPane = null;

        // Trigger Monaco editor layout refresh if applicable
        const editorInstance = window.monaco?.editor?.getModels()?.[0]?.getAttachedEditor();
        if (editorInstance) {
            editorInstance.layout();
        }
    }

    resizers.forEach(resizer => {
        resizer.addEventListener('mousedown', onMouseDown);
    });

    console.log("Resizable Pane dividers initialized.");
}