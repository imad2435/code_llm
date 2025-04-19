/* eslint-disable no-undef */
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
const USER_PROMPT_TEMPLATE_PREFIX = 'CodeLLM_prompt_template_'; // New
let promptTemplates = {}; // New: Will hold { id: { name: '', content: '' } }
let activePromptTemplateId = ''; // New: ID of the selected template
let promptTemplateVariables = {}; // New: { variableName: value }
let defaultEditorFontSize = 13;
let previousPaneSizes = null;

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
        previousPaneSizes, // Added
        defaultEditorFontSize,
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
    if (newState.previousPaneSizes !== undefined) previousPaneSizes = newState.previousPaneSizes; // Added
    if (newState.defaultEditorFontSize !== undefined) defaultEditorFontSize = newState.defaultEditorFontSize;
}

export function getPathZipMap() {
    return pathZipMap;
}

export function getDroppedFileObjects() {
    return droppedFileObjects;
}

export function getCurrentRawTree() {
    return currentRawTree;
}

export function getCustomExclusionPatterns() {
    return customExclusionPatterns;
}

export function getCustomIncludePatterns() {
    return customIncludePatterns;
}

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