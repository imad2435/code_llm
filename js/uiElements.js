// File: code_llm/js/uiElements.js - UPDATED for Quantum Flow UI

// --- Core App Structure ---
export const inputPortalContainer = document.getElementById('inputPortalContainer');
export const inputPortal = document.getElementById('inputPortal');
export const appContainer = document.getElementById('appContainer');
export const loadingIndicator = document.getElementById('loadingIndicator');
export const loadingMessage = document.getElementById('loadingMessage');
export const githubLink = document.getElementById('githubLink');

// --- Input Elements (Hidden) ---
export const directoryPicker = document.getElementById('directoryPicker');
export const zipPicker = document.getElementById('zipPicker');
export const loadConfigFileInput = document.getElementById('loadConfigFileInput'); // Keep for config loading

// --- Panes ---
export const paneNavigator = document.getElementById('pane-navigator');
export const paneCommandCenter = document.getElementById('pane-command-center');
export const panePreview = document.getElementById('pane-preview');

// --- Navigator Pane Elements ---
export const navigatorQuickFilter = document.getElementById('navigatorQuickFilter');
export const directoryStructureDiv = document.getElementById('directoryStructure');
export const treeControlsDiv = document.getElementById('treeControls'); // Container for tree buttons
export const expandAllBtn = document.getElementById('expandAllBtn');
export const collapseAllBtn = document.getElementById('collapseAllBtn');
export const selectAllBtn = document.getElementById('selectAllBtn');
export const deselectAllBtn = document.getElementById('deselectAllBtn');
export const showExcludedFilesCheckbox = document.getElementById('showExcludedFilesCheckbox');
export const patternInput = document.getElementById('patternInput');
export const selectPatternBtn = document.getElementById('selectPatternBtn');
export const deselectPatternBtn = document.getElementById('deselectPatternBtn');

// --- Command Center Elements ---
export const commandActionsDiv = document.getElementById('commandActions');
export const generateTextButton = document.getElementById('generateTextButton');
export const generateBtnSpinner = generateTextButton.querySelector('.spinner');
export const generateBtnIcon = generateTextButton.querySelector('.icon');
export const generateBtnText = generateTextButton.querySelector('.button-text');
export const presetsConfigBtn = document.getElementById('presetsConfigBtn'); // Triggers preset panel
export const resetSettingsBtn = document.getElementById('resetSettingsBtn'); // Now in Command Center

export const configModulesDiv = document.getElementById('configModules');
// Module Trigger Buttons
export const commonExclusionsBtn = document.getElementById('commonExclusionsBtn');
export const customPatternsBtn = document.getElementById('customPatternsBtn');
export const sizeFiltersBtn = document.getElementById('sizeFiltersBtn');
export const outputOptionsBtn = document.getElementById('outputOptionsBtn');
export const extensionFiltersBtn = document.getElementById('extensionFiltersBtn');

export const countsDisplayDiv = document.getElementById('countsDisplay');
export const tokenCountDiv = document.getElementById('tokenCount');
export const lineCountDiv = document.getElementById('lineCount');
export const charCountDiv = document.getElementById('charCount');
export const tokenLimitWarningDiv = document.getElementById('tokenLimitWarning');

// --- Preview Pane Elements ---
export const outputText = document.getElementById('outputText');
export const previewActionsDiv = document.getElementById('previewActions');
export const copyButton = document.getElementById('copyButton');
export const downloadButton = document.getElementById('downloadButton');

// --- Config Panels ---
export const configPanelsContainer = document.getElementById('configPanelsContainer');
// Specific Panels
export const panelPresetsConfig = document.getElementById('panelPresetsConfig');
export const panelCommonExclusions = document.getElementById('panelCommonExclusions');
export const panelCustomPatterns = document.getElementById('panelCustomPatterns');
export const panelSizeFilters = document.getElementById('panelSizeFilters');
export const panelOutputOptions = document.getElementById('panelOutputOptions');
export const panelExtensionFilters = document.getElementById('panelExtensionFilters'); // Added panel
// General Panel Elements (often selected within context)
// e.g., configPanelsContainer.querySelectorAll('.config-panel-close-btn')


// Presets Panel
export const filterPresetsSelect = document.getElementById('filterPresetsSelect');
export const deletePresetBtn = document.getElementById('deletePresetBtn'); // Note: Container logic handled by panel visibility now
export const savePresetBtn = document.getElementById('savePresetBtn');
export const loadConfigBtn = document.getElementById('loadConfigBtn');

// Common Exclusions Panel
// Re-query when needed or assume structure: panelCommonExclusions.querySelectorAll('.common-exclusion-checkbox')
export const commonExclusionCheckboxes = Array.from(document.querySelectorAll('.common-exclusion-checkbox')); // Keep for initial find, might need context query later

// Custom Patterns Panel
export const customExclusionInput = document.getElementById('customExclusionInput');
export const addCustomExclusionBtn = document.getElementById('addCustomExclusionBtn');
export const customExclusionsListDiv = document.getElementById('customExclusionsList');
export const customIncludeInput = document.getElementById('customIncludeInput');
export const addCustomIncludeBtn = document.getElementById('addCustomIncludeBtn');
export const customInclusionsListDiv = document.getElementById('customInclusionsList');

// Size Filters Panel
export const minSizeInput = document.getElementById('minSizeInput');
export const maxSizeInput = document.getElementById('maxSizeInput');

// Output Formatting Panel
export const includeIndexCheckbox = document.getElementById('includeIndex');
export const addLineNumbersCheckbox = document.getElementById('addLineNumbers');
export const wrapCodeBlocksCheckbox = document.getElementById('wrapCodeBlocks');
export const skipBinaryContentCheckbox = document.getElementById('skipBinaryContent');
export const fileSeparatorInput = document.getElementById('fileSeparator');
export const includeSizeMetadataCheckbox = document.getElementById('includeSizeMetadata');
export const indexBranchInput = document.getElementById('indexBranch');
export const indexEndInput = document.getElementById('indexEnd');
export const indexPipeInput = document.getElementById('indexPipe');
export const indexSpaceInput = document.getElementById('indexSpace');
export const tokenLimitInput = document.getElementById('tokenLimitInput');

// Extension Filters Panel
export const extensionFiltersContent = document.getElementById('extensionFiltersContent'); // Content area within the panel

// Default Extensions UI (inside Output Options Panel)
export const defaultExtensionsTextarea = document.getElementById('defaultExtensionsTextarea');
export const saveDefaultExtensionsBtn = document.getElementById('saveDefaultExtensionsBtn');
export const resetDefaultExtensionsBtn = document.getElementById('resetDefaultExtensionsBtn');

export const defaultSelectionBtn = document.getElementById('defaultSelectionBtn'); // New Button
export const panelDefaultSelection = document.getElementById('panelDefaultSelection'); // New Panel

// --- Removed Elements (Previously Sections) ---
// togglePresets, presetsContent, toggleCommonExclusions, commonExclusionsContent, etc. are gone.