// File: code_llm/js/uiElements.js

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
export const loadConfigFileInput = document.getElementById('loadConfigFileInput');

// --- Panes ---
export const paneNavigator = document.getElementById('pane-navigator');
export const paneCommandCenter = document.getElementById('pane-command-center');
export const panePreview = document.getElementById('pane-preview');
export const paneVisualizer = document.getElementById('pane-visualizer');
export const visualizationContainer = document.getElementById('visualizationContainer');
export const vizControls = document.getElementById('vizControls');
export const vizTooltip = document.getElementById('vizTooltip');
export const vizEmptyState = visualizationContainer?.querySelector('.viz-empty-state');
export const toggleVizPaneBtn = document.getElementById('toggleVizPaneBtn');
export const toggleVizLegendBtn = document.getElementById('toggleVizLegendBtn');
export const vizLegendContainer = document.getElementById('vizLegendContainer');

// --- Navigator Pane Elements ---
export const navigatorQuickFilter = document.getElementById('navigatorQuickFilter');
export const directoryStructureDiv = document.getElementById('directoryStructure');
export const treeControlsDiv = document.getElementById('treeControls');
export const expandAllBtn = document.getElementById('expandAllBtn');
export const collapseAllBtn = document.getElementById('collapseAllBtn');
export const selectAllBtn = document.getElementById('selectAllBtn');
export const deselectAllBtn = document.getElementById('deselectAllBtn');
export const invertSelectionBtn = document.getElementById('invertSelectionBtn');
export const patternInput = document.getElementById('patternInput');
export const selectPatternBtn = document.getElementById('selectPatternBtn');
export const deselectPatternBtn = document.getElementById('deselectPatternBtn');
export const copyPathsBtn = document.getElementById('copyPathsBtn');
export const selectLargerBtn = document.getElementById('selectLargerBtn');
export const selectSmallerBtn = document.getElementById('selectSmallerBtn');
export const sizeSelectThresholdInput = document.getElementById('sizeSelectThresholdInput');
export const deselectEmptyBtn = document.getElementById('deselectEmptyBtn');
export const toggleShowExcludedBtn = document.getElementById('toggleShowExcludedBtn');

// --- Command Center Elements ---
export const commandActionsDiv = document.getElementById('commandActions');
export const generateTextButton = document.getElementById('generateTextButton');
export const generateBtnSpinner = generateTextButton.querySelector('.spinner');
export const generateBtnIcon = generateTextButton.querySelector('.icon');
export const generateBtnText = generateTextButton.querySelector('.button-text');
export const presetsConfigBtn = document.getElementById('presetsConfigBtn');
export const exportConfigBtn = document.getElementById('exportConfigBtn');
export const resetLayoutBtn = document.getElementById('resetLayoutBtn');
export const resetSettingsBtn = document.getElementById('resetSettingsBtn');
export const clearProjectBtn = document.getElementById('clearProjectBtn');

export const configHubDiv = document.getElementById('configHub');
// Config Hub Trigger "Cards"
export const commonExclusionsBtn = document.getElementById('commonExclusionsBtn');
export const customPatternsBtn = document.getElementById('customPatternsBtn');
export const sizeFiltersBtn = document.getElementById('sizeFiltersBtn');
export const outputOptionsBtn = document.getElementById('outputOptionsBtn');
export const extensionFiltersBtn = document.getElementById('extensionFiltersBtn');
export const defaultSelectionBtn = document.getElementById('defaultSelectionBtn');
export const sizeOptimizerBtn = document.getElementById('sizeOptimizerBtn');

export const countsDisplayDiv = document.getElementById('countsDisplay');
export const tokenCountDiv = document.getElementById('tokenCount');
export const lineCountDiv = document.getElementById('lineCount');
export const charCountDiv = document.getElementById('charCount');
export const tokenLimitWarningDiv = document.getElementById('tokenLimitWarning');

// Header Buttons
export const commandPaletteBtn = document.getElementById('commandPaletteBtn');
export const versionInfoBtn = document.getElementById('versionInfoBtn');
export const versionInfoNewIndicator = document.getElementById('versionInfoNewIndicator');
export const shortcutsHelpBtn = document.getElementById('shortcutsHelpBtn');

// --- Preview Pane Elements ---
export const monacoEditorContainer = document.getElementById('monacoEditorContainer');
export const previewActionsDiv = document.getElementById('previewActions');
export const copyButton = document.getElementById('copyButton');
export const downloadButton = document.getElementById('downloadButton');

// --- Config Panels ---
export const configPanelsContainer = document.getElementById('configPanelsContainer');
export const panelPresetsConfig = document.getElementById('panelPresetsConfig');
export const panelCommonExclusions = document.getElementById('panelCommonExclusions');
export const panelCustomPatterns = document.getElementById('panelCustomPatterns');
export const panelSizeFilters = document.getElementById('panelSizeFilters');
export const panelOutputOptions = document.getElementById('panelOutputOptions');
export const panelDefaultSelection = document.getElementById('panelDefaultSelection');
export const panelExtensionFilters = document.getElementById('panelExtensionFilters');
export const panelSizeOptimizer = document.getElementById('panelSizeOptimizer');

// --- Elements INSIDE Config Panels ---

// Presets Panel
export const filterPresetsSelect = document.getElementById('filterPresetsSelect');
export const deletePresetBtn = document.getElementById('deletePresetBtn');
export const savePresetBtn = document.getElementById('savePresetBtn');
export const loadConfigBtn = document.getElementById('loadConfigBtn');

// Common Exclusions Panel
export const commonExclusionCheckboxes = Array.from(document.querySelectorAll('.common-exclusion-checkbox'));

// Custom Patterns Panel
export const customExclusionInput = document.getElementById('customExclusionInput');
export const addCustomExclusionBtn = document.getElementById('addCustomExclusionBtn');
export const customExclusionsListDiv = document.getElementById('customExclusionsList');
export const customIncludeInput = document.getElementById('customIncludeInput');
export const addCustomIncludeBtn = document.getElementById('addCustomIncludeBtn');
export const customInclusionsListDiv = document.getElementById('customInclusionsList');
export const gitIgnoreExclusionsContainer = document.getElementById('gitIgnoreExclusionsContainer');
export const gitIgnoreRulesDisplayArea = document.getElementById('gitIgnoreRulesDisplayArea');

// Size Filters Panel
export const minSizeInput = document.getElementById('minSizeInput');
export const maxSizeInput = document.getElementById('maxSizeInput');

// Output Formatting Panel
export const includeIndexCheckbox = document.getElementById('includeIndex');
export const addLineNumbersCheckbox = document.getElementById('addLineNumbers');
export const wrapCodeBlocksCheckbox = document.getElementById('wrapCodeBlocks');
export const skipBinaryContentCheckbox = document.getElementById('skipBinaryContent');
export const injectLanguageHintCheckbox = document.getElementById('injectLanguageHint');
export const injectLineCountCheckbox = document.getElementById('injectLineCount');
export const injectCharCountCheckbox = document.getElementById('injectCharCount');
export const injectTokenCountCheckbox = document.getElementById('injectTokenCount');
export const metadataCommentStyleSelect = document.getElementById('metadataCommentStyleSelect');
export const fileSeparatorPresetSelect = document.getElementById('fileSeparatorPresetSelect');
export const fileSeparatorInput = document.getElementById('fileSeparator');
export const includeSizeMetadataCheckbox = document.getElementById('includeSizeMetadata');
export const indexFormatSelect = document.getElementById('indexFormatSelect');
export const indexOptionsContainer = document.getElementById('indexOptionsContainer');
export const indexCharsContainer = document.getElementById('indexCharsContainer');
export const indexBranchInput = document.getElementById('indexBranch');
export const indexEndInput = document.getElementById('indexEnd');
export const indexPipeInput = document.getElementById('indexPipe');
export const indexSpaceInput = document.getElementById('indexSpace');
export const tokenLimitInput = document.getElementById('tokenLimitInput');
export const optimizeSizeLimitKBInput = document.getElementById('optimizeSizeLimitKB');
export const applySizeLimitBtn = document.getElementById('applySizeLimitBtn');
export const revertIndexOnlyBtn = document.getElementById('revertIndexOnlyBtn');

// Transformation Checkboxes (inside Output Formatting Panel)
export const stripCommentsCheckbox = document.getElementById('stripComments');
export const minifyCodeCheckbox = document.getElementById('minifyCode');

// Default Extensions Panel (Initial Selection Panel)
export const defaultExtensionsTextarea = document.getElementById('defaultExtensionsTextarea');
export const saveDefaultExtensionsBtn = document.getElementById('saveDefaultExtensionsBtn');
export const resetDefaultExtensionsBtn = document.getElementById('resetDefaultExtensionsBtn');

// --- Changelog Modal Elements ---
export const changelogModal = document.getElementById('changelogModal');
export const changelogCloseBtn = document.getElementById('changelogCloseBtn');
export const changelogCurrentVersion = document.getElementById('changelogCurrentVersion');
export const changelogCurrentDate = document.getElementById('changelogCurrentDate');
export const changelogTimeline = document.getElementById('changelogTimeline');

// Extension Filters Panel
export const extensionFiltersContent = document.getElementById('extensionFiltersContent');

// --- Command Palette Elements ---
export const commandPaletteModal = document.getElementById('commandPaletteModal');
export const commandPaletteInput = document.getElementById('commandPaletteInput');
export const commandPaletteResults = document.getElementById('commandPaletteResults');
export const commandPaletteShortcut = document.getElementById('commandPaletteShortcut');


// --- Command Echo Elements ---
export const commandEcho = document.getElementById('commandEcho');
export const commandEchoIcon = document.getElementById('commandEchoIcon');
export const commandEchoText = document.getElementById('commandEchoText');
export const commandAura = document.getElementById('commandAura');

// --- Prompt Studio Elements ---
export const promptStudioBtn = document.getElementById('promptStudioBtn');
export const panelPromptStudio = document.getElementById('panelPromptStudio');
export const promptTemplateSelectWrapper = document.getElementById('promptTemplateSelectWrapper');
export const promptTemplateSelectDisplay = document.getElementById('promptTemplateSelectDisplay');
export const promptTemplateSelectOptions = document.getElementById('promptTemplateSelectOptions');
export const promptTemplateEditorContainer = document.getElementById('promptTemplateEditorContainer');
export const savePromptTemplateBtn = document.getElementById('savePromptTemplateBtn');
export const updatePromptTemplateBtn = document.getElementById('updatePromptTemplateBtn');
export const deletePromptTemplateBtn = document.getElementById('deletePromptTemplateBtn');
// Note: These buttons are now referenced directly where needed, no need for global uiElement vars
// export const importPromptTemplateBtn = document.getElementById('importPromptTemplateBtn');
// export const exportPromptTemplateBtn = document.getElementById('exportPromptTemplateBtn');
export const promptVariableInputsDiv = document.getElementById('promptVariableInputs');

export const toggleVariableReferenceBtn = document.getElementById('toggleVariableReferenceBtn');
export const variableReferenceContent = document.getElementById('variableReferenceContent');

// --- Tree View Enhancements ---
export const filePreviewPopup = document.getElementById('filePreviewPopup');
export const promptTemplateImportInput = document.getElementById('promptTemplateImportInput');

// --- Markdown Viewer ---
export const markdownViewerBtn = document.getElementById('markdownViewerBtn');
export const markdownViewerModal = document.getElementById('markdownViewerModal');
export const markdownViewerCloseBtn = document.getElementById('markdownViewerCloseBtn');
export const markdownInputArea = document.getElementById('markdownInputArea');
export const markdownOutputArea = document.getElementById('markdownOutputArea');

// --- Diff Viewer ---
export const diffViewerBtn = document.getElementById('diffViewerBtn');
export const diffViewerModal = document.getElementById('diffViewerModal');
export const diffViewerCloseBtn = document.getElementById('diffViewerCloseBtn');
export const diffInputA = document.getElementById('diffInputA');
export const diffInputB = document.getElementById('diffInputB');
export const diffOutputArea = document.getElementById('diffOutputArea'); 