// File: code_llm/js/uiElements.js
export const directoryPicker = document.getElementById('directoryPicker');
export const zipPicker = document.getElementById('zipPicker');
export const directoryStructureDiv = document.getElementById('directoryStructure');
export const generateTextButton = document.getElementById('generateTextButton');
export const outputText = document.getElementById('outputText');
export const tokenCountDiv = document.getElementById('tokenCount');
export const lineCountDiv = document.getElementById('lineCount');
export const charCountDiv = document.getElementById('charCount');
export const tokenLimitWarningDiv = document.getElementById('tokenLimitWarning');
export const copyButton = document.getElementById('copyButton');
export const downloadButton = document.getElementById('downloadButton');
export const treeControlsDiv = document.getElementById('treeControls');
export const expandAllBtn = document.getElementById('expandAllBtn');
export const collapseAllBtn = document.getElementById('collapseAllBtn');
export const selectAllBtn = document.getElementById('selectAllBtn');
export const deselectAllBtn = document.getElementById('deselectAllBtn');
export const resetSettingsBtn = document.getElementById('resetSettingsBtn');
export const loadingIndicator = document.getElementById('loadingIndicator');
export const loadingMessage = document.getElementById('loadingMessage');
export const inputMessageDiv = document.getElementById('inputMessage');
export const dropZone = document.getElementById('dropZone');
export const generateBtnSpinner = generateTextButton.querySelector('.spinner');
export const generateBtnIcon = generateTextButton.querySelector('.icon');
export const generateBtnText = generateTextButton.querySelector('.button-text');

// Tree Control Additions
export const showExcludedFilesCheckbox = document.getElementById('showExcludedFilesCheckbox');
export const patternInput = document.getElementById('patternInput');
export const selectPatternBtn = document.getElementById('selectPatternBtn');
export const deselectPatternBtn = document.getElementById('deselectPatternBtn');


export const presetsSection = document.getElementById('presetsSection');
export const presetsContent = document.getElementById('presetsContent');
export const togglePresetsBtn = document.getElementById('togglePresets');
export const filterPresetsSelect = document.getElementById('filterPresetsSelect');
export const savePresetBtn = document.getElementById('savePresetBtn');
export const loadConfigBtn = document.getElementById('loadConfigBtn');
export const loadConfigFileInput = document.getElementById('loadConfigFileInput');
export const deletePresetContainer = document.getElementById('deletePresetContainer');
export const deletePresetBtn = document.getElementById('deletePresetBtn');

export const filterPatternsSection = document.getElementById('filterPatternsSection');
export const filterPatternsContent = document.getElementById('filterPatternsContent');
export const toggleFilterPatternsBtn = document.getElementById('toggleFilterPatterns');
export const customExclusionInput = document.getElementById('customExclusionInput');
export const addCustomExclusionBtn = document.getElementById('addCustomExclusionBtn');
export const customExclusionsListDiv = document.getElementById('customExclusionsList');
export const customIncludeInput = document.getElementById('customIncludeInput');
export const addCustomIncludeBtn = document.getElementById('addCustomIncludeBtn');
export const customInclusionsListDiv = document.getElementById('customInclusionsList');

export const commonExclusionsSection = document.getElementById('commonExclusionsSection');
export const commonExclusionsContent = document.getElementById('commonExclusionsContent');
export const toggleCommonExclusionsBtn = document.getElementById('toggleCommonExclusions');
export const commonExclusionCheckboxes = Array.from(document.querySelectorAll('.common-exclusion-checkbox'));

export const sizeFiltersSection = document.getElementById('sizeFiltersSection');
export const sizeFiltersContent = document.getElementById('sizeFiltersContent');
export const toggleSizeFiltersBtn = document.getElementById('toggleSizeFilters');
export const minSizeInput = document.getElementById('minSizeInput');
export const maxSizeInput = document.getElementById('maxSizeInput');

export const extensionFiltersSection = document.getElementById('extensionFiltersSection');
export const extensionFiltersContent = document.getElementById('extensionFiltersContent');
export const toggleExtensionFiltersBtn = document.getElementById('toggleExtensionFilters');
export const outputOptionsSection = document.getElementById('outputOptionsSection');
export const outputOptionsContent = document.getElementById('outputOptionsContent');
export const toggleOutputOptionsBtn = document.getElementById('toggleOutputOptions');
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