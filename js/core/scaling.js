// File: js/core/scaling.js

const REFERENCE_WIDTH = 1920;
const BASE_FONT_SIZE_PX = 16;
const MIN_FONT_SIZE_PX = 12;
const MAX_FONT_SIZE_PX = 18;
const RESIZE_DEBOUNCE_MS = 100;

let debounceTimeout = null;

/**
 * Debounce function to limit the rate at which a function can fire.
 * @param {Function} func - The function to debounce.
 * @param {number} wait - The debounce wait time in milliseconds.
 */
function debounce(func, wait) {
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(debounceTimeout);
            func(...args);
        };
        clearTimeout(debounceTimeout);
        debounceTimeout = setTimeout(later, wait);
    };
}

/**
 * Calculates and applies the scaled root font size to the HTML element.
 */
function updateRootFontSize() {
    const currentWidth = window.innerWidth;
    const scaleFactor = currentWidth / REFERENCE_WIDTH;
    let newHtmlFontSize = BASE_FONT_SIZE_PX * scaleFactor;


    newHtmlFontSize = Math.max(MIN_FONT_SIZE_PX, Math.min(MAX_FONT_SIZE_PX, newHtmlFontSize));

    document.documentElement.style.fontSize = `${newHtmlFontSize}px`;
    // console.log(`Viewport Width: ${currentWidth}px, Scale Factor: ${scaleFactor.toFixed(3)}, Applied Font Size: ${newHtmlFontSize.toFixed(2)}px`);
}

const debouncedUpdateRootFontSize = debounce(updateRootFontSize, RESIZE_DEBOUNCE_MS);

/**
 * Initializes the dynamic scaling based on viewport width.
 * Sets the initial font size and adds a resize listener.
 */
export function initializeScaling() {
    if (!document.documentElement) {
        console.error("Cannot initialize scaling: documentElement not found.");
        return;
    }
    updateRootFontSize();
    window.addEventListener('resize', debouncedUpdateRootFontSize);
    console.log("Dynamic Root Font Scaling Initialized.");
}