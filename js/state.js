// File: js/state.js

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
let gitIgnoreRulesMap = new Map();

export function getState() {
    return {
        pathZipMap,
        currentObjectUrls,
        droppedFileObjects,
        currentRawTree,
        customExclusionPatterns,
        customIncludePatterns,
        gitIgnoreRulesMap,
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
    };
}

export function setState(newState) {
    if (newState.gitIgnoreRulesMap !== undefined) gitIgnoreRulesMap = newState.gitIgnoreRulesMap;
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
}

/**
 * Cleans stale bookmarks by removing paths that no longer exist
 * in the currently loaded raw file tree.
 */
export function cleanStaleBookmarks() {
    // This function is now a no-op but is kept to avoid breaking callsites
    // that were missed during refactoring. It can be fully removed later.
    return [];
}


export function getPathZipMap() { return pathZipMap; }
export function getDroppedFileObjects() { return droppedFileObjects; }
export function getCurrentRawTree() { return currentRawTree; }
export function getCustomExclusionPatterns() { return customExclusionPatterns; }
export function getCustomIncludePatterns() { return customIncludePatterns; }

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