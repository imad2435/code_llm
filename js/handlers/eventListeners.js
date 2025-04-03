// File: code_llm/js/handlers/eventListeners.js
import * as ui from '../uiElements.js';
import { handleDirectorySelection, handleZipSelection, setupDragDropListeners } from './inputHandlers.js';
import { handleGenerateText, checkTokenLimit } from '../core/textGeneration.js';
import { handleCopyText, handleDownloadText } from '../core/clipboardDownload.js';
import { toggleAllFolders, toggleSelectAllFiles, handleSelectByPattern } from '../ui/treeView.js';
import { handleResetSettings, invalidatePresetSelection } from '../config/settings.js';
import { handlePresetChange, handleSavePreset, handleLoadConfigClick, handleLoadConfigFile, handleDeletePreset } from '../config/presets.js';
import { handleAddCustomExclusion, handleAddCustomInclude } from '../config/patterns.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { getCurrentConfig } from '../config/settings.js';
import { setState } from '../state.js';

export function setupEventListeners() {
    ui.directoryPicker.addEventListener('change', handleDirectorySelection);
    ui.zipPicker.addEventListener('change', (event) => handleZipSelection(event.target.files[0]));
    ui.generateTextButton.addEventListener('click', handleGenerateText);
    ui.copyButton.addEventListener('click', handleCopyText);
    ui.downloadButton.addEventListener('click', handleDownloadText);

    setupDragDropListeners();

    // Tree Controls
    ui.expandAllBtn.addEventListener('click', () => toggleAllFolders(true));
    ui.collapseAllBtn.addEventListener('click', () => toggleAllFolders(false));
    ui.selectAllBtn.addEventListener('click', () => toggleSelectAllFiles(true));
    ui.deselectAllBtn.addEventListener('click', () => toggleSelectAllFiles(false));
    ui.resetSettingsBtn.addEventListener('click', handleResetSettings);
    ui.showExcludedFilesCheckbox.addEventListener('change', (event) => {
        setState({ showExcludedFiles: event.target.checked });
        reFilterCurrentTree(); // Re-filter and display the tree
    });

    // Pattern Selection Controls
    ui.selectPatternBtn.addEventListener('click', () => handleSelectByPattern(true));
    ui.deselectPatternBtn.addEventListener('click', () => handleSelectByPattern(false));
    ui.patternInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleSelectByPattern(true); // Default to select on Enter
        }
    });


    // Presets & Config
    ui.filterPresetsSelect.addEventListener('change', handlePresetChange);
    ui.savePresetBtn.addEventListener('click', () => handleSavePreset(getCurrentConfig));
    ui.loadConfigBtn.addEventListener('click', handleLoadConfigClick);
    ui.loadConfigFileInput.addEventListener('change', handleLoadConfigFile);
    ui.deletePresetBtn.addEventListener('click', handleDeletePreset);

    // Filters & Options (Invalidate preset and re-filter)
    const reFilterOnChange = () => { invalidatePresetSelection(); reFilterCurrentTree(); };

    ui.commonExclusionCheckboxes.forEach(checkbox => checkbox.addEventListener('change', reFilterOnChange));
    ui.addCustomExclusionBtn.addEventListener('click', () => { invalidatePresetSelection(); handleAddCustomExclusion(); });
    ui.customExclusionInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); invalidatePresetSelection(); handleAddCustomExclusion(); }
    });
    ui.addCustomIncludeBtn.addEventListener('click', () => { invalidatePresetSelection(); handleAddCustomInclude(); });
    ui.customIncludeInput.addEventListener('keypress', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); invalidatePresetSelection(); handleAddCustomInclude(); }
    });
    ui.minSizeInput.addEventListener('change', reFilterOnChange);
    ui.maxSizeInput.addEventListener('change', reFilterOnChange);

    // Output options (just invalidate preset)
    [
        ui.includeIndexCheckbox,
        ui.addLineNumbersCheckbox,
        ui.wrapCodeBlocksCheckbox,
        ui.skipBinaryContentCheckbox,
        ui.fileSeparatorInput,
        ui.includeSizeMetadataCheckbox,
        ui.indexBranchInput,
        ui.indexEndInput,
        ui.indexPipeInput,
        ui.indexSpaceInput,
        ui.tokenLimitInput
    ].forEach(el => {
        const eventType = (el.type === 'checkbox' || el.tagName.toLowerCase() === 'select') ? 'change' : 'input';
        el.addEventListener(eventType, invalidatePresetSelection);
    });

    ui.tokenLimitInput.addEventListener('input', checkTokenLimit); // Specific listener for immediate token check
}