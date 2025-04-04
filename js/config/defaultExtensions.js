// File: js/config/defaultExtensions.js - NEW FILE

import * as ui from '../uiElements.js';
import { showTemporaryFeedback } from '../ui/helpers.js';

const LOCAL_STORAGE_KEY = 'repo2txt_defaultSelectedExtensions';

// Hardcoded application default list (matches the one previously in treeView.js)
const APP_DEFAULT_EXTENSIONS = [
    '.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs',
    '.py', '.pyw',
    '.java', '.kt', '.kts', '.scala',
    '.cs',
    '.go',
    '.rs',
    '.c', '.h', '.cpp', '.hpp', '.cxx',
    '.swift',
    '.rb',
    '.php',
    '.html', '.htm', '.xhtml',
    '.css', '.scss', '.sass', '.less',
    '.json', '.yaml', '.yml', '.toml', '.xml',
    '.md', '.txt', '.rst',
    'dockerfile', '.dockerignore', // Note 'dockerfile' without dot
    '.gitignore', '.npmignore',
    '.sh', '.bash', '.zsh',
    '.sql',
    '.lua',
    '.pl',
    '.r',
    '.dart',
    '.vue',
    '.svelte'
].sort(); // Keep sorted for consistency

let currentDefaultExtensions = [];

// --- Functions ---

/**
 * Loads extensions from LocalStorage or uses app defaults.
 */
function loadExtensions() {
    try {
        const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (saved) {
            currentDefaultExtensions = JSON.parse(saved);
            // Basic validation: ensure it's an array of strings
            if (!Array.isArray(currentDefaultExtensions) || !currentDefaultExtensions.every(item => typeof item === 'string')) {
                console.warn("Invalid format found in localStorage for default extensions. Resetting to app defaults.");
                resetToAppDefaults(); // Fallback to defaults if format is wrong
            }
        } else {
            currentDefaultExtensions = [...APP_DEFAULT_EXTENSIONS];
        }
    } catch (error) {
        console.error("Error loading default extensions from localStorage:", error);
        currentDefaultExtensions = [...APP_DEFAULT_EXTENSIONS];
    }
    // Ensure it's always sorted
    currentDefaultExtensions.sort();
    updateTextarea(); // Populate textarea after loading
}

/**
 * Saves the current list from the textarea to LocalStorage.
 */
function saveExtensions() {
    if (!ui.defaultExtensionsTextarea) return;

    const extensionsFromText = ui.defaultExtensionsTextarea.value
        .split('\n')
        .map(ext => ext.trim()) // Trim whitespace
        .filter(ext => ext.length > 0); // Remove empty lines

    // Sort before saving and updating state
    extensionsFromText.sort();

    try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(extensionsFromText));
        currentDefaultExtensions = extensionsFromText; // Update the in-memory state
        if (ui.saveDefaultExtensionsBtn) {
            showTemporaryFeedback(ui.saveDefaultExtensionsBtn, '<i data-lucide="check"></i> Saved!', 1500);
        }
        console.log("Default extensions saved to localStorage.");
        // Note: This doesn't automatically re-filter the tree. That happens on next file load.
        // Or we could trigger a re-render if needed, but might be unexpected.
    } catch (error) {
        console.error("Error saving default extensions to localStorage:", error);
        alert("Could not save default extensions. LocalStorage might be full or disabled.");
    }
}

/**
 * Resets the list to the application's hardcoded defaults.
 */
function resetToAppDefaults() {
    currentDefaultExtensions = [...APP_DEFAULT_EXTENSIONS];
    currentDefaultExtensions.sort(); // Ensure sorted
    updateTextarea();
    saveExtensions(); // Also save the reset defaults back to localStorage
    if (ui.resetDefaultExtensionsBtn) {
        showTemporaryFeedback(ui.resetDefaultExtensionsBtn, '<i data-lucide="check"></i> Reset!', 1500);
    }
}

/**
 * Updates the textarea content based on the current list.
 */
function updateTextarea() {
    if (ui.defaultExtensionsTextarea) {
        ui.defaultExtensionsTextarea.value = currentDefaultExtensions.join('\n');
    }
}

/**
 * Gets the currently active list of default extensions.
 * @returns {string[]} Array of extensions (e.g., ['.js', '.py']).
 */
export function getCurrentDefaultExtensions() {
    // Ensure extensions are loaded if not already
    if (currentDefaultExtensions.length === 0) {
        loadExtensions();
    }
    return currentDefaultExtensions;
}

/**
 * Initializes the default extensions functionality.
 * Loads data and sets up event listeners.
 */
export function initializeDefaultExtensions() {
    loadExtensions(); // Load on init

    if (ui.saveDefaultExtensionsBtn) {
        ui.saveDefaultExtensionsBtn.addEventListener('click', saveExtensions);
    }
    if (ui.resetDefaultExtensionsBtn) {
        ui.resetDefaultExtensionsBtn.addEventListener('click', resetToAppDefaults);
    }
    console.log("Default Extensions Initialized.");
}