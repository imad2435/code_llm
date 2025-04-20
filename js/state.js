// File: code_llm/js/state.js
let pathZipMap = {};
let currentObjectUrls = new Set();
let droppedFileObjects = new Map();
let currentRawTree = [];
let customExclusionPatterns = [];
let customIncludePatterns = [];
let showExcludedFiles = false;
let monacoEditorInstance = null;
let isVisualizerVisible = false;
let latestProcessedContents = [];
const USER_PRESET_PREFIX = 'CodeLLM_preset_';
const USER_PROMPT_TEMPLATE_PREFIX = 'CodeLLM_prompt_template_';
let promptTemplates = {};
let activePromptTemplateId = '';
let promptTemplateVariables = {};
let defaultEditorFontSize = 13;
let previousPaneSizes = null;

// --- NEW Bookmarking State ---
const BOOKMARKS_STORAGE_KEY = 'CodeLLM_bookmarkedPaths_v1';
let bookmarkedPaths = new Set(); // Set stores paths of bookmarked items
let showBookmarksOnly = false;   // Flag to control filtering

// Load bookmarks on initial load
function loadBookmarks() {
    try {
        const savedBookmarks = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
        if (savedBookmarks) {
            const parsed = JSON.parse(savedBookmarks);
            if (Array.isArray(parsed)) { // Load as array, convert to Set
                bookmarkedPaths = new Set(parsed);
                console.log(`Loaded ${bookmarkedPaths.size} bookmarks from localStorage.`);
            } else {
                console.warn("Invalid bookmark format in localStorage. Ignoring.");
                bookmarkedPaths = new Set();
            }
        } else {
            bookmarkedPaths = new Set();
        }
    } catch (error) {
        console.error("Error loading bookmarks from localStorage:", error);
        bookmarkedPaths = new Set();
    }
}
loadBookmarks(); // Load immediately when module is evaluated

function saveBookmarks() {
    try {
        // Convert Set to Array for JSON serialization
        const bookmarksArray = Array.from(bookmarkedPaths);
        localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarksArray));
    } catch (error) {
        console.error("Error saving bookmarks to localStorage:", error);
    }
}
// --- End Bookmarking State ---


export function getState() {
    return {
        pathZipMap,
        currentObjectUrls,
        droppedFileObjects,
        currentRawTree,
        customExclusionPatterns,
        customIncludePatterns,
        showExcludedFiles,
        monacoEditorInstance,
        isVisualizerVisible,
        latestProcessedContents,
        USER_PRESET_PREFIX,
        USER_PROMPT_TEMPLATE_PREFIX,
        promptTemplates,
        activePromptTemplateId,
        promptTemplateVariables,
        previousPaneSizes,
        defaultEditorFontSize,
        bookmarkedPaths, // Exposed
        showBookmarksOnly, // Exposed
    };
}

export function setState(newState) {
    if (newState.pathZipMap !== undefined) pathZipMap = newState.pathZipMap;
    if (newState.currentObjectUrls !== undefined) currentObjectUrls = newState.currentObjectUrls;
    if (newState.droppedFileObjects !== undefined) droppedFileObjects = newState.droppedFileObjects;
    if (newState.currentRawTree !== undefined) currentRawTree = newState.currentRawTree;
    if (newState.customExclusionPatterns !== undefined) customExclusionPatterns = newState.customExclusionPatterns;
    if (newState.customIncludePatterns !== undefined) customIncludePatterns = newState.customIncludePatterns;
    if (newState.showExcludedFiles !== undefined) showExcludedFiles = newState.showExcludedFiles;
    if (newState.monacoEditorInstance !== undefined) monacoEditorInstance = newState.monacoEditorInstance;
    if (newState.isVisualizerVisible !== undefined) isVisualizerVisible = newState.isVisualizerVisible;
    if (newState.latestProcessedContents !== undefined) latestProcessedContents = newState.latestProcessedContents;
    if (newState.promptTemplates !== undefined) promptTemplates = newState.promptTemplates;
    if (newState.activePromptTemplateId !== undefined) activePromptTemplateId = newState.activePromptTemplateId;
    if (newState.promptTemplateVariables !== undefined) promptTemplateVariables = newState.promptTemplateVariables;
    if (newState.previousPaneSizes !== undefined) previousPaneSizes = newState.previousPaneSizes;
    if (newState.defaultEditorFontSize !== undefined) defaultEditorFontSize = newState.defaultEditorFontSize;
    if (newState.bookmarkedPaths !== undefined) bookmarkedPaths = newState.bookmarkedPaths; // Allow direct setting if needed
    if (newState.showBookmarksOnly !== undefined) showBookmarksOnly = newState.showBookmarksOnly; // Allow setting filter state
}

// --- Bookmark Helper Functions ---
export function isBookmarked(path) {
    return bookmarkedPaths.has(path);
}

export function addBookmark(path) {
    if (!bookmarkedPaths.has(path)) {
        bookmarkedPaths.add(path);
        saveBookmarks();
        return true;
    }
    return false;
}

export function removeBookmark(path) {
    if (bookmarkedPaths.has(path)) {
        bookmarkedPaths.delete(path);
        saveBookmarks();
        return true;
    }
    return false;
}

export function toggleBookmark(path) {
    let isNowBookmarked;
    if (bookmarkedPaths.has(path)) {
        bookmarkedPaths.delete(path);
        isNowBookmarked = false;
    } else {
        bookmarkedPaths.add(path);
        isNowBookmarked = true;
    }
    saveBookmarks();
    return isNowBookmarked;
}

/**
 * Adds multiple paths to the bookmark set.
 * @param {string[]} paths - Array of paths to bookmark.
 * @returns {number} Count of paths actually added (were not already bookmarked).
 */
export function addBookmarkBulk(paths) {
    let addedCount = 0;
    paths.forEach(path => {
        if (!bookmarkedPaths.has(path)) {
            bookmarkedPaths.add(path);
            addedCount++;
        }
    });
    if (addedCount > 0) {
        saveBookmarks();
    }
    return addedCount;
}

/**
 * Removes multiple paths from the bookmark set.
 * @param {string[]} paths - Array of paths to unbookmark.
 * @returns {number} Count of paths actually removed.
 */
export function removeBookmarkBulk(paths) {
    let removedCount = 0;
    paths.forEach(path => {
        if (bookmarkedPaths.has(path)) {
            bookmarkedPaths.delete(path);
            removedCount++;
        }
    });
    if (removedCount > 0) {
        saveBookmarks();
    }
    return removedCount;
}
// --- End Bookmark Helpers ---

/**
 * Cleans stale bookmarks by removing paths that no longer exist
 * in the currently loaded raw file tree.
 */
export function cleanStaleBookmarks() {
    const { currentRawTree, bookmarkedPaths: currentBookmarks } = getState();
    const removedPaths = [];

    if (!currentRawTree || currentRawTree.length === 0 || currentBookmarks.size === 0) {
        return removedPaths;
    }

    console.log(`[Bookmarks] Cleaning stale bookmarks. Current count: ${currentBookmarks.size}`);

    const allValidPaths = new Set();
    const allDirectoryPrefixes = new Set();

    currentRawTree.forEach(item => {
        if (!item || !item.path) return;
        const path = item.path;
        allValidPaths.add(path);
        const parts = path.split('/');
        let currentPrefix = '';
        for (let i = 0; i < parts.length - 1; i++) {
            currentPrefix = currentPrefix ? `${currentPrefix}/${parts[i]}` : parts[i];
            allDirectoryPrefixes.add(currentPrefix);
        }
    });

    const validBookmarks = new Set();

    currentBookmarks.forEach(bookmarkedPath => {
        if (allValidPaths.has(bookmarkedPath) || allDirectoryPrefixes.has(bookmarkedPath)) {
            validBookmarks.add(bookmarkedPath);
        } else {
            removedPaths.push(bookmarkedPath);
        }
    });

    if (removedPaths.length > 0) {
        console.log(`[Bookmarks] Removed ${removedPaths.length} stale bookmark(s):`, removedPaths);
        bookmarkedPaths = validBookmarks;
        saveBookmarks();
    } else {
        console.log("[Bookmarks] No stale bookmarks found.");
    }

    return removedPaths;
}

// --- Getters for existing state ---
export function getPathZipMap() { return pathZipMap; }
export function getDroppedFileObjects() { return droppedFileObjects; }
export function getCurrentRawTree() { return currentRawTree; }
export function getCustomExclusionPatterns() { return customExclusionPatterns; }
export function getCustomIncludePatterns() { return customIncludePatterns; }

// --- URL/Object Management ---
export function cleanupObjectUrls() {
    currentObjectUrls.forEach(URL.revokeObjectURL);
    currentObjectUrls.clear();
    setState({ currentObjectUrls });
}
export function addObjectUrl(url) {
    currentObjectUrls.add(url);
    setState({ currentObjectUrls });
}
export function cleanupDroppedFileObjects() {
    droppedFileObjects.clear();
    setState({ droppedFileObjects });
}
export function addDroppedFileObject(path, file) {
    droppedFileObjects.set(path, file);
    setState({ droppedFileObjects });
}