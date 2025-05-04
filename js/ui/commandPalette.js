// File: js/ui/commandPalette.js

import * as ui from '../uiElements.js';
import * as panelOps from './panels.js';
import * as treeOps from './treeView.js';
import * as settingsOps from '../config/settings.js';
import * as presetOps from '../config/presets.js';
import { handleGenerateText, resetCountsAndWarning } from '../core/textGeneration.js';
import { handleCopyText, handleDownloadText, copyToClipboard } from '../core/clipboardDownload.js';
import { getCurrentConfig, exportConfigToFile, applyLoadedConfig, setMaxFileSizeKB } from '../config/settings.js';
import { addCustomPattern } from '../config/patterns.js';
import { getState, setState } from '../state.js';
import { updateToggleShowExcludedButton } from '../handlers/eventListeners.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { toggleVisualizerPane, toggleLegend, updateVisualization } from './visualizer.js';
import { openChangelogModal } from './changelog.js';
import { optimizeSelectionByKB } from '../core/selectionOptimizer.js';
import { resetPaneLayout } from './resizablePanes.js';
import { resetUI, resetOutputArea } from './helpers.js';
import { builtInPresets } from '../config/presetsData.js';
import { playSound } from '../core/audioManager.js';

let isOpen = false;
let commands = [];
let selectedIndex = -1;
let filteredCommands = [];
let echoTimeoutId = null;
let echoHideTimeoutId = null;
let isInlinePromptActive = false;

/**
 * Simulates a click on a UI element if it exists.
 * @param {HTMLElement | null} element - The element to click.
 */
function simulateClick(element) {
    if (element && typeof element.click === 'function') {
        element.click();
    } else {
        console.warn("Attempted to simulate click on non-existent or non-clickable element:", element);
    }
}

/**
 * Helper to focus an element, handling potential non-focusable targets.
 * @param {HTMLElement | null | MonacoEditorInstance} element - The element or editor instance to focus.
 * @param {string} [fallbackSelector] - Optional selector for a child element to focus if the main target isn't focusable.
 */
function focusElement(element, fallbackSelector = 'input, button, select, [tabindex]') {
    if (!element) return;
    if (element && typeof element.focus === 'function') {
        element.focus();
    }
    else if (element instanceof HTMLElement) {
        if (typeof element.focus === 'function') {
            element.focus();
        } else if (fallbackSelector) {
            const focusableChild = element.querySelector(fallbackSelector);
            if (focusableChild && typeof focusableChild.focus === 'function') {
                focusableChild.focus();
            } else {
                console.warn("Could not find focusable element inside:", element);
            }
        }
    } else {
        console.warn("Element provided to focusElement is not focusable:", element);
    }
}

/**
 * Gets the current display name for a toggle command *before* execution.
 * @param {string} commandId - A unique identifier for the command.
 * @returns {string} The dynamically generated command name.
 */
function getDynamicCommandName(commandId) {
    const editor = getState().monacoEditorInstance;
    switch (commandId) {
        case 'toggleShowExcluded':
            return `Tree: ${getState().showExcludedFiles ? "Hide" : "Show"} Excluded Files`;
        case 'toggleVizPane':
            return `View: ${getState().isVisualizerVisible ? "Hide" : "Show"} Quantum Canvas`;
        case 'toggleStripComments':
            return `Toggle: ${ui.stripCommentsCheckbox?.checked ? "Keep" : "Strip"} Comments`;
        case 'toggleWrapCodeBlocks':
            return `Toggle: ${ui.wrapCodeBlocksCheckbox?.checked ? "Don't Wrap" : "Wrap"} Code Blocks`;
        case 'toggleIncludeIndex':
            return `Toggle: ${ui.includeIndexCheckbox?.checked ? "Exclude" : "Include"} Index`;
        case 'toggleAddLineNumbers':
            return `Toggle: ${ui.addLineNumbersCheckbox?.checked ? "Remove" : "Add"} Line Numbers`;
        case 'toggleSkipBinary':
            return `Toggle: ${ui.skipBinaryContentCheckbox?.checked ? "Include" : "Skip"} Binary Files`;
        case 'toggleInjectLang':
            return `Toggle: ${ui.injectLanguageHintCheckbox?.checked ? "Don't Add" : "Add"} Language Hint`;
        case 'toggleInjectLines':
            return `Toggle: ${ui.injectLineCountCheckbox?.checked ? "Don't Add" : "Add"} Line Count`;
        case 'toggleInjectChars':
            return `Toggle: ${ui.injectCharCountCheckbox?.checked ? "Don't Add" : "Add"} Char Count`;
        case 'toggleInjectTokens':
            return `Toggle: ${ui.injectTokenCountCheckbox?.checked ? "Don't Add" : "Add"} Token Count`;
        case 'toggleInjectSize':
            return `Toggle: ${ui.includeSizeMetadataCheckbox?.checked ? "Don't Add" : "Add"} Size Separator`;
        case 'toggleAllMetadata':
            const anyMetadataChecked = [
                ui.injectLanguageHintCheckbox, ui.injectLineCountCheckbox,
                ui.injectCharCountCheckbox, ui.injectTokenCountCheckbox,
                ui.includeSizeMetadataCheckbox
            ].some(cb => cb && cb.checked);
            return `Toggle: ${anyMetadataChecked ? "Disable" : "Enable"} All Metadata Injection`;
        case 'toggleEditorWrap':
            const currentWrapping = editor?.getOption(monaco.editor.EditorOption.wordWrap) || 'off';
            return `Output: ${currentWrapping === 'on' ? 'Disable' : 'Enable'} Line Wrapping`;
        default:
            const cmd = commands.find(c => c.id === commandId);
            return cmd ? cmd.name : "Unknown Command";
    }
}

/**
 * Gets the confirmation text for the echo *after* a toggle action.
 * @param {string} commandId - A unique identifier for the command.
 * @param {any} [resultData] - Optional data returned by the action for more specific confirmation.
 * @returns {string} The dynamically generated confirmation text.
 */
function getConfirmationText(commandId, resultData = null) {
    const editor = getState().monacoEditorInstance;
    switch (commandId) {
        case 'toggleShowExcluded':
            return `Excluded Files ${getState().showExcludedFiles ? "Shown" : "Hidden"}`;
        case 'toggleVizPane':
            return `Quantum Canvas ${getState().isVisualizerVisible ? "Shown" : "Hidden"}`;
        case 'toggleStripComments':
            return `Comments ${ui.stripCommentsCheckbox?.checked ? "Stripped" : "Kept"}`;
        case 'toggleWrapCodeBlocks':
            return `Code Blocks ${ui.wrapCodeBlocksCheckbox?.checked ? "Wrapped" : "Not Wrapped"}`;
        case 'toggleIncludeIndex':
            return `Index ${ui.includeIndexCheckbox?.checked ? "Included" : "Excluded"}`;
        case 'toggleAddLineNumbers':
            return `Line Numbers ${ui.addLineNumbersCheckbox?.checked ? "Added" : "Removed"}`;
        case 'toggleSkipBinary':
            return `Binary Files ${ui.skipBinaryContentCheckbox?.checked ? "Skipped" : "Included"}`;
        case 'toggleInjectLang':
            return `Language Hint ${ui.injectLanguageHintCheckbox?.checked ? "Added" : "Removed"}`;
        case 'toggleInjectLines':
            return `Line Count ${ui.injectLineCountCheckbox?.checked ? "Added" : "Removed"}`;
        case 'toggleInjectChars':
            return `Char Count ${ui.injectCharCountCheckbox?.checked ? "Added" : "Removed"}`;
        case 'toggleInjectTokens':
            return `Token Count ${ui.injectTokenCountCheckbox?.checked ? "Added" : "Removed"}`;
        case 'toggleInjectSize':
            return `Separator Size ${ui.includeSizeMetadataCheckbox?.checked ? "Included" : "Excluded"}`;
        case 'toggleAllMetadata':
            const anyMetadataNowChecked = [
                ui.injectLanguageHintCheckbox, ui.injectLineCountCheckbox,
                ui.injectCharCountCheckbox, ui.injectTokenCountCheckbox,
                ui.includeSizeMetadataCheckbox
            ].some(cb => cb && cb.checked);
            return `All Metadata Injection ${anyMetadataNowChecked ? "Enabled" : "Disabled"}`;
        case 'toggleEditorWrap':
            const newWrapping = editor?.getOption(monaco.editor.EditorOption.wordWrap) || 'off';
            return `Line Wrapping ${newWrapping === 'on' ? 'Enabled' : 'Disabled'}`;
        case 'selectFilesLarger':
        case 'selectFilesSmaller':
            return resultData && resultData.changed > 0 ? `Selection updated (${resultData.changed} files)` : 'No files matched size criteria';
        case 'deselectEmpty':
            return resultData && resultData.changed > 0 ? `Deselected ${resultData.changed} empty files` : 'No empty files selected';
        case 'gotoLine':
            return resultData && resultData.success ? `Scrolled to Line ${resultData.line}` : 'Go To Line Failed';
        case 'findText':
            return 'Find Widget Triggered';
        case 'setConfigMaxSize':
            return resultData && resultData.success ? `Max File Size ${resultData.value === '' ? 'Cleared' : 'Set to ' + resultData.value + ' KB'}` : 'Max File Size Not Changed';
        case 'addExclusion':
            return `Exclusion Pattern Added: ${resultData?.pattern || 'N/A'}`;
        case 'addInclusion':
            return `Inclusion Pattern Added: ${resultData?.pattern || 'N/A'}`;
        case 'treeSelectPattern':
            return `Tree: Selected pattern "${resultData?.pattern || 'N/A'}"`;
        case 'treeDeselectPattern':
            return `Tree: Deselected pattern "${resultData?.pattern || 'N/A'}"`;
        default:
            const cmd = commands.find(c => c.id === commandId);
            if (commandId === 'editorIncFont') return 'Editor Font Size Increased';
            if (commandId === 'editorDecFont') return 'Editor Font Size Decreased';
            if (commandId === 'editorResetFont') return 'Editor Font Size Reset';
            if (commandId === 'selectInverseCommon') return 'Selected All Except Common';
            if (commandId === 'openGithub') return 'Opened GitHub Repository';
            return cmd ? cmd.name : "Action Completed";
    }
}

/**
 * Helper function to show shortcuts (exported for external use).
 */
export function showShortcutsHelp() {
    const modal = document.getElementById('shortcutHelpModal');
    const content = document.getElementById('shortcutHelpContent');
    const closeBtn = document.getElementById('shortcutHelpCloseBtn');
    if (!modal || !content || !closeBtn) {
        console.error("Shortcut help modal elements not found!");
        alert("Shortcut Help UI is missing. Check console.");
        return;
    }

    const shortcuts = [
        { category: 'Global', keys: ['Ctrl', 'K'], description: 'Open/Close Command Palette' },
        { category: 'Global', keys: ['Escape'], description: 'Close Palette / Modal' },
        { category: 'Navigation', keys: ['ArrowUp'], description: 'Navigate Up (Palette)' },
        { category: 'Navigation', keys: ['ArrowDown'], description: 'Navigate Down (Palette)' },
        { category: 'Navigation', keys: ['Enter'], description: 'Execute Selected (Palette)' },
    ];

    const groupedShortcuts = shortcuts.reduce((acc, sc) => {
        acc[sc.category] = acc[sc.category] || [];
        acc[sc.category].push(sc);
        return acc;
    }, {});

    content.innerHTML = '';
    for (const category in groupedShortcuts) {
        const categoryDiv = document.createElement('div');
        categoryDiv.className = 'shortcut-category';

        const categoryTitle = document.createElement('h4');
        categoryTitle.textContent = category;
        categoryDiv.appendChild(categoryTitle);

        const list = document.createElement('ul');
        groupedShortcuts[category].forEach(sc => {
            const li = document.createElement('li');
            li.className = 'shortcut-item';

            const keysSpan = document.createElement('span');
            keysSpan.className = 'shortcut-keys';
            sc.keys.forEach((key, index) => {
                const keycap = document.createElement('kbd');
                keycap.className = 'keycap';
                if (['Ctrl', 'Cmd', 'Shift', 'Alt', 'Escape'].includes(key)) {
                    keycap.classList.add('keycap-modifier');
                }
                keycap.textContent = key;
                keysSpan.appendChild(keycap);
                if (index < sc.keys.length - 1) {
                    keysSpan.appendChild(document.createTextNode(' + '));
                }
            });

            const descSpan = document.createElement('span');
            descSpan.className = 'shortcut-desc';
            descSpan.textContent = sc.description;

            li.appendChild(keysSpan);
            li.appendChild(descSpan);
            list.appendChild(li);
        });
        categoryDiv.appendChild(list);
        content.appendChild(categoryDiv);
    }

    const closeModal = () => {
        playSound('modal_close');
        modal.classList.remove('visible');
        document.removeEventListener('keydown', handleEscKey);
        modal.removeEventListener('click', handleBackdropClick);
    };

    const handleEscKey = (event) => {
        if (event.key === 'Escape') {
            closeModal();
        }
    };

    const handleBackdropClick = (event) => {
        if (event.target === modal) {
            closeModal();
        }
    };

    closeBtn.onclick = closeModal;
    document.addEventListener('keydown', handleEscKey);
    modal.addEventListener('click', handleBackdropClick);

    modal.classList.add('visible');

    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({ nodes: [content, closeBtn] });
        } catch (e) {
            console.error("Lucide error rendering shortcut help icons:", e);
        }
    }
}

/**
 * Helper to toggle all metadata injection checkboxes.
 */
function toggleAllMetadataInjection() {
    const checkboxes = [
        ui.injectLanguageHintCheckbox, ui.injectLineCountCheckbox,
        ui.injectCharCountCheckbox, ui.injectTokenCountCheckbox,
        ui.includeSizeMetadataCheckbox
    ];
    const turnOn = checkboxes.every(cb => !cb || !cb.checked);
    checkboxes.forEach(cb => {
        if (cb) {
            const card = ui.panelOutputOptions?.querySelector(`.toggle-card[data-target="${cb.id}"]`);
            if (card && cb.checked !== turnOn) {
                simulateClick(card); // Clicks play their own sounds
            }
        }
    });
    settingsOps.invalidatePresetSelection();
}

/**
 * Helper to adjust Monaco editor font size.
 * @param {number} delta - Amount to change font size by (+1, -1). 0 resets.
 */
function adjustEditorFontSize(delta) {
    const editor = getState().monacoEditorInstance;
    if (!editor || typeof editor.getOption !== 'function' || typeof editor.updateOptions !== 'function') return;

    if (delta === 0) {
        editor.updateOptions({ fontSize: getState().defaultEditorFontSize });
        console.log(`Editor font size reset to ${getState().defaultEditorFontSize}`);
        playSound('click_subtle', 0.6);
    } else {
        const currentSize = editor.getOption(monaco.editor.EditorOption.fontSize);
        const newSize = Math.max(8, Math.min(30, currentSize + delta));
        if (newSize !== currentSize) {
            editor.updateOptions({ fontSize: newSize });
            console.log(`Editor font size changed to ${newSize}`);
            playSound('click_subtle', 0.6);
        } else {
            playSound('ui_error', 0.5); // Play error if already at limit
        }
    }
}

/** Helper function to toggle word wrap in Monaco editor */
function toggleEditorWrap() {
    const editor = getState().monacoEditorInstance;
    if (!editor || typeof editor.getOption !== 'function' || typeof editor.updateOptions !== 'function') return;
    const currentWrapping = editor.getOption(monaco.editor.EditorOption.wordWrap);
    const newWrapping = currentWrapping === 'on' ? 'off' : 'on';
    editor.updateOptions({ wordWrap: newWrapping });
    playSound(newWrapping === 'on' ? 'toggle_on' : 'toggle_off');
    console.log(`Editor word wrap set to: ${newWrapping}`);
}

/** Helper function to go to a specific line in Monaco editor */
function gotoEditorLine(lineNumber) {
    const editor = getState().monacoEditorInstance;
    if (!editor || typeof editor.revealLineInCenter !== 'function') return { success: false };
    const lineNum = parseInt(lineNumber, 10);
    if (!isNaN(lineNum) && lineNum > 0) {
        editor.revealLineInCenter(lineNum, monaco.editor.ScrollType.Smooth);
        editor.setPosition({ lineNumber: lineNum, column: 1 });
        editor.focus();
        console.log(`Editor scrolled to line: ${lineNum}`);
        return { success: true, line: lineNum };
    }
    console.warn(`Invalid line number for Go To: ${lineNumber}`);
    return { success: false };
}

/** Helper function to trigger find widget in Monaco editor */
function findInEditor(searchText) {
    const editor = getState().monacoEditorInstance;
    if (!editor || typeof editor.getAction !== 'function') return { success: false };
    const findAction = editor.getAction('actions.find');
    if (findAction) {
        if (searchText && typeof searchText === 'string' && searchText.trim()) {
            editor.trigger('keyboard', 'actions.find', null);
            setTimeout(() => {
                const findController = editor.getContribution('editor.contrib.findController');
                if (findController && findController.getState()) {
                    findController.getState().change({ searchString: searchText }, false);
                    findController.start({ forceRevealReplace: false });
                }
            }, 100);
        } else {
            editor.trigger('keyboard', 'actions.find', null);
        }
        editor.focus();
        console.log(`Find action triggered ${searchText ? 'with text: "' + searchText + '"' : ''}`);
        return { success: true, text: searchText };
    }
    console.warn("Could not trigger editor find action.");
    return { success: false };
}

/**
 * Defines the available commands for the palette.
 */
function defineCommands() {
    isInlinePromptActive = false;
    const isActionAvailable = (element) => element && !element.classList.contains('hidden') && !element.disabled;
    const isVizVisible = () => getState().isVisualizerVisible;
    const isTreeLoaded = () => (getState().currentRawTree || []).length > 0;
    const areFilesSelected = () => treeOps.getSelectedFiles().length > 0;
    const outputPanelExists = () => !!ui.panelOutputOptions;
    const isEditorAvailable = () => !!getState().monacoEditorInstance;

    const commandList = [
        // Core Actions
        { id: "generateOutput", name: "Action: Generate Output", action: handleGenerateText, category: "Actions", icon: "file-text", condition: () => isActionAvailable(ui.generateTextButton) },
        { id: "copyOutput", name: "Action: Copy Output", action: handleCopyText, category: "Actions", icon: "copy", condition: () => isActionAvailable(ui.copyButton) },
        { id: "downloadOutput", name: "Action: Download Output", action: handleDownloadText, category: "Actions", icon: "download", condition: () => isActionAvailable(ui.downloadButton) },
        { id: "clearOutput", name: "Action: Clear Output Preview", action: () => resetOutputArea(), category: "Actions", icon: "eraser", condition: () => isEditorAvailable() },
        { id: "resetSettings", name: "Action: Reset All Settings", action: settingsOps.handleResetSettings, category: "Actions", icon: "rotate-ccw", condition: () => isActionAvailable(ui.resetSettingsBtn) },
        { id: "applySizeOpt", name: "Action: Apply Size Limit Optimization", action: optimizeSelectionByKB, category: "Actions", icon: "scissors", condition: () => isActionAvailable(ui.applySizeLimitBtn) && isTreeLoaded() },
        { id: "revertSizeOpt", name: "Action: Revert Size Optimizer Changes", action: treeOps.revertIndexOnlyForSelected, category: "Actions", icon: "rotate-ccw", condition: () => isActionAvailable(ui.revertIndexOnlyBtn) && isTreeLoaded() },
        { id: "clearProject", name: "App: Clear Project & Reset All", action: resetUI, category: "App", icon: "trash-2", condition: () => isTreeLoaded() },

        // Panel Toggles/Openers
        { id: "openPresets", name: "Open: Presets & Config", action: () => panelOps.openPanel('panelPresetsConfig', true), category: "Panels", icon: "settings-2", condition: () => isActionAvailable(ui.presetsConfigBtn) },
        { id: "openCommonExclusions", name: "Open: Common Exclusions", action: () => panelOps.openPanel('panelCommonExclusions', true), category: "Panels", icon: "list-minus", condition: () => isActionAvailable(ui.commonExclusionsBtn) },
        { id: "openCustomPatterns", name: "Open: Custom Patterns", action: () => panelOps.openPanel('panelCustomPatterns', true), category: "Panels", icon: "filter", condition: () => isActionAvailable(ui.customPatternsBtn) },
        { id: "openSizeFilters", name: "Open: Size Filters", action: () => panelOps.openPanel('panelSizeFilters', true), category: "Panels", icon: "ruler", condition: () => isActionAvailable(ui.sizeFiltersBtn) },
        { id: "openFormatting", name: "Open: Formatting Options", action: () => panelOps.openPanel('panelOutputOptions', true), category: "Panels", icon: "align-left", condition: () => isActionAvailable(ui.outputOptionsBtn) },
        { id: "openExtensions", name: "Open: Extension Filters", action: () => panelOps.openPanel('panelExtensionFilters', true), category: "Panels", icon: "list-filter", condition: () => isActionAvailable(ui.extensionFiltersBtn) },
        { id: "openSizeOptimizer", name: "Open: Size Optimizer", action: () => panelOps.openPanel('panelSizeOptimizer', true), category: "Panels", icon: "scissors", condition: () => isActionAvailable(ui.sizeOptimizerBtn) },
        { id: "openInitialSelection", name: "Open: Initial Selection", action: () => panelOps.openPanel('panelDefaultSelection', true), category: "Panels", icon: "check-check", condition: () => isActionAvailable(ui.defaultSelectionBtn) },
        { id: "openPromptStudio", name: "Open: Prompt Studio", action: () => panelOps.openPanel('panelPromptStudio', true), category: "Panels", icon: "terminal-square", condition: () => isActionAvailable(ui.promptStudioBtn) },

        // Tree View / Selection Actions
        { id: "treeExpandAll", name: "Tree: Expand All", action: () => treeOps.toggleAllFolders(true), category: "Tree", icon: "chevron-down-square", condition: () => isActionAvailable(ui.expandAllBtn) && isTreeLoaded() },
        { id: "treeCollapseAll", name: "Tree: Collapse All", action: () => treeOps.toggleAllFolders(false), category: "Tree", icon: "chevron-up-square", condition: () => isActionAvailable(ui.collapseAllBtn) && isTreeLoaded() },
        { id: "treeSelectAll", name: "Tree: Select All Files", action: () => treeOps.toggleSelectAllFiles(true), category: "Tree", icon: "check-square", condition: () => isActionAvailable(ui.selectAllBtn) && isTreeLoaded() },
        { id: "treeDeselectAll", name: "Tree: Deselect All Files", action: () => treeOps.toggleSelectAllFiles(false), category: "Tree", icon: "square", condition: () => isActionAvailable(ui.deselectAllBtn) && isTreeLoaded() },
        { id: "treeInvertSelection", name: "Tree: Invert Selection", action: treeOps.invertSelection, category: "Tree", icon: "shuffle", condition: () => isTreeLoaded() },
        { id: "selectInverseCommon", name: "Select: All Except Common Exclusions", action: treeOps.selectInverseCommonExclusions, category: "Tree", icon: "list-checks", condition: () => isTreeLoaded() },
        { id: "deselectEmpty", name: "Deselect: Empty Files", action: treeOps.deselectEmptyFiles, category: "Tree", icon: "file-x", condition: () => isTreeLoaded() },
        // Updated actions using inline prompts
        { id: "selectFilesLarger", name: "Select: Files Larger Than...", action: 'inlinePrompt', category: "Tree", icon: "scaling", condition: () => isTreeLoaded() },
        { id: "selectFilesSmaller", name: "Select: Files Smaller Than...", action: 'inlinePrompt', category: "Tree", icon: "shrink", condition: () => isTreeLoaded() },
        { id: "treeSelectPattern", name: "Tree: Filter Select Pattern...", action: 'inlinePrompt', category: "Tree", icon: "check-circle-2", condition: () => isActionAvailable(ui.selectPatternBtn) && isTreeLoaded() },
        { id: "treeDeselectPattern", name: "Tree: Filter Deselect Pattern...", action: 'inlinePrompt', category: "Tree", icon: "x-circle", condition: () => isActionAvailable(ui.deselectPatternBtn) && isTreeLoaded() },
        {
            id: 'toggleShowExcluded', name: getDynamicCommandName('toggleShowExcluded'), action: () => { const newState = !getState().showExcludedFiles; setState({ showExcludedFiles: newState }); updateToggleShowExcludedButton(newState); reFilterCurrentTree(); }, category: "Tree", icon: getState().showExcludedFiles ? "eye-off" : "eye", condition: () => isActionAvailable(ui.toggleShowExcludedBtn) && isTreeLoaded()
        },

        // Presets & Config
        { id: "presetSave", name: "Preset: Save Current...", action: () => presetOps.handleSavePreset(getCurrentConfig), category: "Presets", icon: "save", condition: () => isActionAvailable(ui.savePresetBtn) },
        { id: "presetLoadFile", name: "Preset: Load from File...", action: () => presetOps.handleLoadConfigClick(), category: "Presets", icon: "folder-open", condition: () => isActionAvailable(ui.loadConfigBtn) },
        { id: "exportConfig", name: "Config: Export Current Settings...", action: exportConfigToFile, category: "Config", icon: "download-cloud", condition: () => isTreeLoaded() },
        // Updated actions using inline prompts
        { id: "setConfigMaxSize", name: "Config: Set Max File Size...", action: 'inlinePrompt', category: "Config", icon: "scissors", condition: () => isActionAvailable(ui.maxSizeInput) },
        { id: "addExclusion", name: "Config: Add Custom Exclusion...", action: 'inlinePrompt', category: "Config", icon: "list-minus", condition: () => isActionAvailable(ui.customExclusionInput) },
        { id: "addInclusion", name: "Config: Add Custom Inclusion...", action: 'inlinePrompt', category: "Config", icon: "list-plus", condition: () => isActionAvailable(ui.customIncludeInput) },


        // View/Meta Actions
        { id: 'toggleVizPane', name: getDynamicCommandName('toggleVizPane'), action: () => { toggleVisualizerPane(!getState().isVisualizerVisible); }, category: "View", icon: "pie-chart", condition: () => isActionAvailable(ui.toggleVizPaneBtn) },
        { id: "toggleVizLegend", name: "View: Toggle Visualization Legend", action: toggleLegend, category: "View", icon: "layers", condition: () => isActionAvailable(ui.toggleVizLegendBtn) && isVizVisible() },
        { id: "showChangelog", name: "View: Show Changelog", action: openChangelogModal, category: "View", icon: "history", condition: () => isActionAvailable(ui.versionInfoBtn) },
        { id: "resetLayout", name: "UI: Reset Pane Layout", action: resetPaneLayout, category: "View", icon: "layout-template" },
        { id: "focusNavigator", name: "Focus: Navigator Pane", action: () => focusElement(ui.navigatorQuickFilter), category: "Focus", icon: "folder-tree", condition: () => isActionAvailable(ui.paneNavigator) },
        { id: "focusCommandCenter", name: "Focus: Command Center Pane", action: () => focusElement(ui.generateTextButton), category: "Focus", icon: "sliders-horizontal", condition: () => isActionAvailable(ui.paneCommandCenter) },
        { id: "focusPreview", name: "Focus: Preview Pane", action: () => focusElement(getState().monacoEditorInstance), category: "Focus", icon: "monitor", condition: () => isActionAvailable(ui.panePreview) },
        { id: "focusVisualizer", name: "Focus: Visualizer Pane", action: () => focusElement(ui.visualizationContainer), category: "Focus", icon: "pie-chart", condition: () => isActionAvailable(ui.paneVisualizer) && !ui.paneVisualizer.classList.contains('hidden') },
        { id: "openGithub", name: "Open: GitHub Repository", action: () => window.open('https://github.com/AssabTigleG', '_blank'), category: "Links", icon: "github" },

        // Editor Controls
        { id: "toggleEditorWrap", name: getDynamicCommandName('toggleEditorWrap'), action: toggleEditorWrap, category: "Editor", icon: "wrap-text", condition: isEditorAvailable },
        { id: "gotoLine", name: "Output: Go To Line...", action: 'inlinePrompt', category: "Editor", icon: "locate-fixed", condition: isEditorAvailable },
        { id: "findText", name: "Output: Find in Output...", action: 'inlinePrompt', category: "Editor", icon: "search", condition: isEditorAvailable },
        { id: "editorIncFont", name: "Editor: Increase Font Size", action: () => adjustEditorFontSize(1), category: "Editor", icon: "zoom-in", condition: isEditorAvailable },
        { id: "editorDecFont", name: "Editor: Decrease Font Size", action: () => adjustEditorFontSize(-1), category: "Editor", icon: "zoom-out", condition: isEditorAvailable },
        { id: "editorResetFont", name: "Editor: Reset Font Size", action: () => adjustEditorFontSize(0), category: "Editor", icon: "refresh-cw", condition: isEditorAvailable },

        // Quick Toggles (Output Formatting)
        { id: 'toggleAddLineNumbers', name: getDynamicCommandName('toggleAddLineNumbers'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="addLineNumbers"]')), category: "Toggle", icon: "list-ordered", condition: () => outputPanelExists() && !!ui.addLineNumbersCheckbox },
        { id: 'toggleSkipBinary', name: getDynamicCommandName('toggleSkipBinary'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="skipBinaryContent"]')), category: "Toggle", icon: "ban", condition: () => outputPanelExists() && !!ui.skipBinaryContentCheckbox },
        { id: 'toggleStripComments', name: getDynamicCommandName('toggleStripComments'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="stripComments"]')), category: "Toggle", icon: "message-square-x", condition: () => outputPanelExists() && !!ui.stripCommentsCheckbox },
        { id: 'toggleWrapCodeBlocks', name: getDynamicCommandName('toggleWrapCodeBlocks'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="wrapCodeBlocks"]')), category: "Toggle", icon: "code-2", condition: () => outputPanelExists() && !!ui.wrapCodeBlocksCheckbox },
        { id: 'toggleIncludeIndex', name: getDynamicCommandName('toggleIncludeIndex'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="includeIndex"]')), category: "Toggle", icon: "list-checks", condition: () => outputPanelExists() && !!ui.includeIndexCheckbox },
        // Metadata Toggles
        { id: 'toggleAllMetadata', name: getDynamicCommandName('toggleAllMetadata'), action: toggleAllMetadataInjection, category: "Toggle", icon: "settings", condition: () => outputPanelExists() && [ui.injectLanguageHintCheckbox, ui.injectLineCountCheckbox, ui.injectCharCountCheckbox, ui.injectTokenCountCheckbox, ui.includeSizeMetadataCheckbox].some(cb => !!cb) },
        { id: 'toggleInjectLang', name: getDynamicCommandName('toggleInjectLang'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="injectLanguageHint"]')), category: "Toggle", icon: "languages", condition: () => outputPanelExists() && !!ui.injectLanguageHintCheckbox },
        { id: 'toggleInjectLines', name: getDynamicCommandName('toggleInjectLines'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="injectLineCount"]')), category: "Toggle", icon: "pilcrow", condition: () => outputPanelExists() && !!ui.injectLineCountCheckbox },
        { id: 'toggleInjectChars', name: getDynamicCommandName('toggleInjectChars'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="injectCharCount"]')), category: "Toggle", icon: "type", condition: () => outputPanelExists() && !!ui.injectCharCountCheckbox },
        { id: 'toggleInjectTokens', name: getDynamicCommandName('toggleInjectTokens'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="injectTokenCount"]')), category: "Toggle", icon: "hash", condition: () => outputPanelExists() && !!ui.injectTokenCountCheckbox },
        { id: 'toggleInjectSize', name: getDynamicCommandName('toggleInjectSize'), action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="includeSizeMetadata"]')), category: "Toggle", icon: "ruler", condition: () => outputPanelExists() && !!ui.includeSizeMetadataCheckbox },


        // Clipboard Actions
        { id: "copyPaths", name: "Clipboard: Copy Selected File Paths", action: treeOps.copySelectedPaths, category: "Clipboard", icon: "clipboard-list", condition: () => areFilesSelected() },

        // Prompt Studio Actions
        { id: "promptExport", name: "Prompt: Export Selected Template", action: () => import('../ui/promptStudio.js').then(mod => mod.exportSelectedTemplate()), category: "Prompt", icon: "upload-cloud", condition: () => !!getState().activePromptTemplateId && !getState().activePromptTemplateId.startsWith('builtin_') && !ui.exportPromptTemplateBtn?.disabled },
        { id: "promptImport", name: "Prompt: Import Template from File...", action: () => import('../ui/promptStudio.js').then(mod => mod.triggerImportTemplate()), category: "Prompt", icon: "download-cloud" },

        // Meta / Help
        { id: "showHelp", name: "Help: Show Keyboard Shortcuts", action: showShortcutsHelp, category: "Help", icon: "help-circle" },

        // Palette Actions
        { id: "closePalette", name: "Palette: Close", action: closePalette, category: "Palette", icon: "x" },
    ];

    commands = commandList.filter(cmd => !cmd.condition || cmd.condition());
    console.log(`Defined ${commands.length} available commands.`);
}

/**
 * Opens the command palette modal.
 */
export function openPalette() {
    if (!ui.commandPaletteModal) {
        console.error("Command Palette Modal element not found in openPalette!");
        return;
    }
    if (isOpen) return;

    console.log("Opening Command Palette");
    playSound('modal_open');
    defineCommands();
    isOpen = true;

    ui.commandPaletteModal.classList.add('modal-visible');

    ui.commandPaletteInput.value = '';
    filterCommands('');
    renderResults();
    selectedIndex = -1;

    requestAnimationFrame(() => {
        ui.commandPaletteInput.focus();
    });
}

/**
 * Closes the command palette modal.
 */
function closePalette() {
    if (!ui.commandPaletteModal || !isOpen) return;

    if (isInlinePromptActive) {
        const activeItem = document.querySelector('.command-palette-item.inline-prompt-active');
        if (activeItem) restoreListItem(activeItem);
        isInlinePromptActive = false;
    }

    console.log("Closing Command Palette");
    playSound('modal_close');
    isOpen = false;

    ui.commandPaletteModal.classList.remove('modal-visible');

    ui.commandPaletteInput.value = '';
    ui.commandPaletteResults.innerHTML = '';
    selectedIndex = -1;
    filteredCommands = [];
}

/**
 * Filters the available commands based on the search query.
 * @param {string} query - The search query from the input field.
 */
function filterCommands(query) {
    if (isInlinePromptActive) return;
    const lowerQuery = query.toLowerCase().trim();
    if (!lowerQuery) {
        filteredCommands = [...commands];
    } else {
        filteredCommands = commands.filter(cmd => {
            const nameMatch = cmd.name.toLowerCase().includes(lowerQuery);
            const categoryMatch = cmd.category?.toLowerCase().includes(lowerQuery);
            return nameMatch || categoryMatch;
        });
    }
    selectedIndex = -1;
}

/**
 * Renders the filtered command results into the results list.
 */
function renderResults() {
    if (!ui.commandPaletteResults) return;
    const scrollTop = ui.commandPaletteResults.scrollTop;
    ui.commandPaletteResults.innerHTML = '';

    filteredCommands.forEach((cmd, index) => {
        const li = document.createElement('li');
        li.className = 'command-palette-item';
        li.role = 'option';
        li.id = `cmd-item-${index}`;
        li.setAttribute('aria-selected', 'false');
        li.dataset.index = index;
        li.dataset.originalName = cmd.name;
        li.dataset.originalIcon = cmd.icon || 'zap';
        li.dataset.originalCategory = cmd.category || '';

        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', cmd.icon || 'zap');
        li.appendChild(icon);

        const nameSpan = document.createElement('span');
        nameSpan.className = 'item-name';
        const lowerQuery = ui.commandPaletteInput.value.toLowerCase().trim();
        if (lowerQuery && !isInlinePromptActive) {
            try {
                const escapedQuery = lowerQuery.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
                const regex = new RegExp(`(${escapedQuery})`, 'gi');
                const text = cmd.name;
                nameSpan.innerHTML = text.replace(regex, '<mark>$1</mark>');
            } catch (e) {
                console.warn("Highlighting regex error:", e);
                nameSpan.textContent = cmd.name;
            }
        } else {
            nameSpan.textContent = cmd.name;
        }
        li.appendChild(nameSpan);

        if (cmd.category) {
            const categorySpan = document.createElement('span');
            categorySpan.className = 'item-category';
            categorySpan.textContent = cmd.category;
            li.appendChild(categorySpan);
        }

        li.addEventListener('mouseenter', () => {
            if (!isInlinePromptActive) updateSelection(index);
        });

        li.addEventListener('click', () => {
            if (!isInlinePromptActive) executeCommand(index);
        });

        ui.commandPaletteResults.appendChild(li);
    });

    ui.commandPaletteResults.scrollTop = scrollTop;

    updateSelection(selectedIndex);

    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({ nodes: ui.commandPaletteResults.querySelectorAll('[data-lucide]') });
        } catch (e) {
            console.error("Lucide error rendering command palette icons:", e);
        }
    }
}

/**
 * Updates the visual selection in the results list.
 * @param {number} newIndex - The index of the item to select.
 */
function updateSelection(newIndex) {
    if (isInlinePromptActive) return;
    const items = ui.commandPaletteResults.children;
    const oldIndex = selectedIndex;

    if (selectedIndex >= 0 && selectedIndex < items.length) {
        items[selectedIndex].classList.remove('selected');
        items[selectedIndex].setAttribute('aria-selected', 'false');
    }

    if (filteredCommands.length === 0) {
        selectedIndex = -1;
    } else {
        selectedIndex = Math.max(-1, Math.min(newIndex, filteredCommands.length - 1));
    }

    if (selectedIndex !== oldIndex && selectedIndex !== -1) {
        playSound('command_navigate', 0.4); // Play sound on selection change
    }

    if (selectedIndex >= 0 && selectedIndex < items.length) {
        items[selectedIndex].classList.add('selected');
        items[selectedIndex].setAttribute('aria-selected', 'true');
        items[selectedIndex].scrollIntoView({ block: 'nearest' });
        ui.commandPaletteInput.setAttribute('aria-activedescendant', items[selectedIndex].id);
    } else {
        ui.commandPaletteInput.removeAttribute('aria-activedescendant');
    }
}

/**
 * Displays the ephemeral command echo feedback.
 * @param {{name: string, icon: string}} commandInfo - Info about the executed command.
 */
function triggerEcho(commandInfo) {
    if (!ui.commandEcho || !ui.commandEchoIcon || !ui.commandEchoText) {
        console.error("Command Echo elements not found.");
    } else {
        if (echoTimeoutId) clearTimeout(echoTimeoutId);
        if (echoHideTimeoutId) clearTimeout(echoHideTimeoutId);

        ui.commandEchoText.textContent = commandInfo.name;
        ui.commandEchoIcon.setAttribute('data-lucide', commandInfo.icon || 'info');
        if (typeof lucide !== 'undefined') {
            try { lucide.createIcons({ nodes: [ui.commandEchoIcon] }); } catch (e) { console.error("Lucide echo icon error:", e); }
        }

        ui.commandEcho.classList.remove('hidden', 'receipt-hiding');
        ui.commandEcho.classList.add('receipt-visible');

        const holdDuration = 1200;
        const hideAnimationDuration = 400;

        echoTimeoutId = setTimeout(() => {
            if (ui.commandEcho) {
                ui.commandEcho.classList.remove('receipt-visible');
                ui.commandEcho.classList.add('receipt-hiding');
            }

            echoHideTimeoutId = setTimeout(() => {
                if (ui.commandEcho) {
                    ui.commandEcho.classList.add('hidden');
                    ui.commandEcho.classList.remove('receipt-hiding');
                }
                echoTimeoutId = null;
                echoHideTimeoutId = null;
            }, hideAnimationDuration);

        }, holdDuration);
    }

    if (!ui.commandAura) {
        console.error("Command Aura element not found.");
        return;
    }
    const auraAnimationDuration = 700;
    ui.commandAura.classList.remove('aura-active');
    ui.commandAura.style.display = 'none';
    setTimeout(() => {
        if (!ui.commandAura) return;
        ui.commandAura.style.display = 'block';
        void ui.commandAura.offsetWidth;
        ui.commandAura.classList.add('aura-active');
        const handleAuraEnd = () => {
            if (ui.commandAura) {
                ui.commandAura.classList.remove('aura-active');
                ui.commandAura.style.display = 'none';
            }
        };
        ui.commandAura.removeEventListener('animationend', handleAuraEnd);
        ui.commandAura.addEventListener('animationend', handleAuraEnd, { once: true });
        setTimeout(() => {
            if (ui.commandAura && ui.commandAura.classList.contains('aura-active')) {
                console.warn("Aura animationend event fallback triggered.");
                handleAuraEnd();
            }
        }, auraAnimationDuration + 100);
    }, 0);
}

/**
 * Injects the inline input prompt into a command palette list item.
 * @param {HTMLElement} listItem - The <li> element to modify.
 * @param {Function} onSubmit - Callback function when the prompt is submitted.
 * @param {object} [options={}] - Options for the prompt (type, placeholder, label, unit, min, step, buttonTitle).
 */
function injectInlinePrompt(listItem, onSubmit, options = {}) {
    if (!listItem) return;
    isInlinePromptActive = true;
    playSound('click_subtle', 0.6); // Sound for opening inline prompt
    listItem.classList.add('inline-prompt-active');
    listItem.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.className = 'inline-prompt-wrapper';

    const label = document.createElement('span');
    label.className = 'inline-prompt-label';
    label.textContent = options.label || 'Enter Value:';
    wrapper.appendChild(label);

    const input = document.createElement('input');
    input.type = options.type || 'text';
    input.className = 'inline-prompt-input';
    input.placeholder = options.placeholder || '';
    if (options.type === 'number') {
        if (options.min !== undefined) input.min = options.min;
        if (options.step !== undefined) input.step = options.step;
    }
    input.id = 'command-palette-inline-input';
    wrapper.appendChild(input);

    if (options.unit) {
        const unit = document.createElement('span');
        unit.className = 'inline-prompt-unit';
        unit.textContent = options.unit;
        wrapper.appendChild(unit);
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inline-prompt-button';
    button.title = options.buttonTitle || 'Confirm';
    button.innerHTML = '<i data-lucide="check"></i>';
    wrapper.appendChild(button);

    listItem.appendChild(wrapper);

    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ nodes: [button] }); } catch (e) { }
    }

    input.focus();
    input.select();

    const handleKeyDown = (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            cleanupAndSubmit();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            restoreListItem(listItem);
        }
    };

    const cleanupAndSubmit = () => {
        playSound('click_confirm', 0.7); // Sound for submitting inline prompt
        input.removeEventListener('keydown', handleKeyDown);
        button.removeEventListener('click', cleanupAndSubmit);
        onSubmit(input.value); // Pass the raw input value
    };

    input.addEventListener('keydown', handleKeyDown);
    button.addEventListener('click', cleanupAndSubmit);
}


/**
 * Restores a list item to its original state after an inline prompt.
 * @param {HTMLElement} listItem - The list item to restore.
 */
function restoreListItem(listItem) {
    if (!listItem || !listItem.dataset.originalName) return;

    isInlinePromptActive = false;
    playSound('click_subtle', 0.5); // Sound for cancelling inline prompt
    listItem.classList.remove('inline-prompt-active');
    listItem.innerHTML = '';

    const icon = document.createElement('i');
    icon.setAttribute('data-lucide', listItem.dataset.originalIcon);
    listItem.appendChild(icon);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'item-name';
    nameSpan.textContent = listItem.dataset.originalName;
    listItem.appendChild(nameSpan);

    if (listItem.dataset.originalCategory) {
        const categorySpan = document.createElement('span');
        categorySpan.className = 'item-category';
        categorySpan.textContent = listItem.dataset.originalCategory;
        listItem.appendChild(categorySpan);
    }

    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ nodes: [listItem] }); } catch (e) { }
    }
    ui.commandPaletteInput.focus();
}


/**
 * Executes the command at the specified index.
 * Handles standard actions, toggle actions, and inline prompts.
 * @param {number} index - The index of the command in the filtered list.
 */
async function executeCommand(index) {
    if (isInlinePromptActive) return;
    if (index < 0 || index >= filteredCommands.length) return;

    const command = filteredCommands[index];
    console.log(`Executing command: ${command.name} (ID: ${command.id})`);
    playSound('command_execute');

    const originalIcon = command.icon;
    const commandId = command.id;
    let echoOverride = null;
    let requiresInlinePrompt = command.action === 'inlinePrompt';

    try {
        if (requiresInlinePrompt) {
            const listItem = ui.commandPaletteResults.children[index];
            if (!listItem) return;

            let promptOptions = {};
            let submitCallback = (inputValue) => { };

            switch (commandId) {
                case 'selectFilesLarger':
                    promptOptions = { label: 'Select Larger Than:', type: 'number', unit: 'KB', placeholder: '100', min: 0, step: 100, buttonTitle: 'Select' };
                    submitCallback = (inputValue) => {
                        const sizeNum = parseInt(inputValue, 10);
                        if (!isNaN(sizeNum) && sizeNum >= 0) {
                            const changed = treeOps.selectFilesBySize('greater', sizeNum);
                            closePalette();
                            triggerEcho({ name: getConfirmationText(commandId, { changed }), icon: originalIcon });
                        } else {
                            restoreListItem(listItem);
                            triggerEcho({ name: "Invalid Size Entered", icon: "alert-circle" });
                            playSound('ui_error');
                        }
                    };
                    break;
                case 'selectFilesSmaller':
                    promptOptions = { label: 'Select Smaller Than:', type: 'number', unit: 'KB', placeholder: '10', min: 0, step: 10, buttonTitle: 'Select' };
                    submitCallback = (inputValue) => {
                        const sizeNum = parseInt(inputValue, 10);
                        if (!isNaN(sizeNum) && sizeNum >= 0) {
                            const changed = treeOps.selectFilesBySize('less', sizeNum);
                            closePalette();
                            triggerEcho({ name: getConfirmationText(commandId, { changed }), icon: originalIcon });
                        } else {
                            restoreListItem(listItem);
                            triggerEcho({ name: "Invalid Size Entered", icon: "alert-circle" });
                            playSound('ui_error');
                        }
                    };
                    break;
                case 'gotoLine':
                    promptOptions = { label: 'Go To Line:', type: 'number', placeholder: 'Line #', min: 1, step: 1, buttonTitle: 'Go' };
                    submitCallback = (inputValue) => {
                        const result = gotoEditorLine(inputValue);
                        if (result.success) {
                            closePalette();
                            triggerEcho({ name: getConfirmationText(commandId, result), icon: originalIcon });
                        } else {
                            restoreListItem(listItem);
                            triggerEcho({ name: "Invalid Line Number", icon: "alert-circle" });
                            playSound('ui_error');
                        }
                    };
                    break;
                case 'findText':
                    promptOptions = { label: 'Find Text:', type: 'text', placeholder: 'Search term...', buttonTitle: 'Find' };
                    submitCallback = (inputValue) => {
                        const result = findInEditor(inputValue);
                        if (result.success) {
                            closePalette();
                            triggerEcho({ name: getConfirmationText(commandId, result), icon: originalIcon });
                        } else {
                            restoreListItem(listItem);
                            triggerEcho({ name: "Find Action Failed", icon: "alert-circle" });
                            playSound('ui_error');
                        }
                    };
                    break;
                case 'setConfigMaxSize':
                    promptOptions = { label: 'Set Max Size:', type: 'number', unit: 'KB', placeholder: 'KB (Empty=Clear)', min: 0, step: 100, buttonTitle: 'Set' };
                    submitCallback = (inputValue) => {
                        if (inputValue === '' || (!isNaN(parseInt(inputValue, 10)) && parseInt(inputValue, 10) >= 0)) {
                            const success = setMaxFileSizeKB(inputValue);
                            closePalette();
                            triggerEcho({ name: getConfirmationText(commandId, { success: true, value: inputValue }), icon: originalIcon });
                        } else {
                            restoreListItem(listItem);
                            triggerEcho({ name: "Invalid Size Entered", icon: "alert-circle" });
                            playSound('ui_error');
                        }
                    };
                    break;
                case 'addExclusion':
                    promptOptions = { label: 'Exclude Pattern:', type: 'text', placeholder: '*.log or temp/', buttonTitle: 'Add' };
                    submitCallback = (inputValue) => {
                        const pattern = inputValue.trim();
                        if (pattern) {
                            addCustomPattern(pattern, 'exclude');
                            closePalette();
                            triggerEcho({ name: getConfirmationText(commandId, { pattern }), icon: originalIcon });
                        } else {
                            restoreListItem(listItem);
                            triggerEcho({ name: "Pattern cannot be empty", icon: "alert-circle" });
                            playSound('ui_error');
                        }
                    };
                    break;
                case 'addInclusion':
                    promptOptions = { label: 'Include Pattern:', type: 'text', placeholder: '*.js or src/', buttonTitle: 'Add' };
                    submitCallback = (inputValue) => {
                        const pattern = inputValue.trim();
                        if (pattern) {
                            addCustomPattern(pattern, 'include');
                            closePalette();
                            triggerEcho({ name: getConfirmationText(commandId, { pattern }), icon: originalIcon });
                        } else {
                            restoreListItem(listItem);
                            triggerEcho({ name: "Pattern cannot be empty", icon: "alert-circle" });
                            playSound('ui_error');
                        }
                    };
                    break;
                case 'treeSelectPattern':
                case 'treeDeselectPattern':
                    const selectState = commandId === 'treeSelectPattern';
                    promptOptions = { label: `${selectState ? 'Select' : 'Deselect'} Pattern:`, type: 'text', placeholder: '*.js', buttonTitle: selectState ? 'Select' : 'Deselect' };
                    submitCallback = (inputValue) => {
                        const pattern = inputValue.trim();
                        if (pattern) {
                            if (ui.patternInput) ui.patternInput.value = pattern;
                            treeOps.handleSelectByPattern(selectState);
                            closePalette();
                            triggerEcho({ name: getConfirmationText(commandId, { pattern }), icon: originalIcon });
                        } else {
                            restoreListItem(listItem);
                            triggerEcho({ name: "Pattern cannot be empty", icon: "alert-circle" });
                            playSound('ui_error');
                        }
                    };
                    break;
                case 'applySizeOpt':
                    promptOptions = { type: 'number', placeholder: 'e.g., 1000', label: 'Limit:', unit: 'KB', buttonTitle: 'Optimize', min: 1, step: 100 };
                    submitCallback = (inputValue) => {
                        const newLimit = parseInt(inputValue, 10);
                        if (!isNaN(newLimit) && newLimit > 0) {
                            if (ui.optimizeSizeLimitKBInput) {
                                ui.optimizeSizeLimitKBInput.value = newLimit;
                                ui.optimizeSizeLimitKBInput.dispatchEvent(new Event('input', { bubbles: true }));
                            }
                            optimizeSelectionByKB();
                            closePalette();
                            setTimeout(() => triggerEcho({ name: "Size Limit Applied", icon: "scissors" }), 50);
                        } else {
                            restoreListItem(listItem);
                            setTimeout(() => triggerEcho({ name: "Invalid Limit Entered", icon: "alert-circle" }), 50);
                            playSound('ui_error');
                        }
                    };
                    break;

                default:
                    console.error("Unknown command marked for inline prompt:", commandId);
                    return;
            }

            injectInlinePrompt(listItem, submitCallback, promptOptions);
            return;
        }

        let actionResult = command.action();

        if (actionResult instanceof Promise) {
            echoOverride = await actionResult;
        }

        // Play sound based on action type *before* closing palette
        if (commandId.startsWith('open')) playSound('panel_slide_in');
        else if (commandId.startsWith('toggle')) playSound('toggle_on'); // Needs refinement based on actual state change
        else if (commandId.startsWith('tree')) playSound('click_subtle');
        else if (commandId.startsWith('preset') || commandId.startsWith('config')) playSound('click_confirm');
        else if (commandId.startsWith('editor')) playSound('click_subtle');


        if (command.action !== closePalette) {
            closePalette();
        }

        setTimeout(() => {
            const confirmationText = echoOverride || getConfirmationText(commandId);
            let finalIcon = originalIcon;
            if (echoOverride === "Selected Paths Copied") finalIcon = "clipboard-check";
            else if (echoOverride && echoOverride.startsWith("Error")) finalIcon = "alert-circle";

            triggerEcho({ name: confirmationText, icon: finalIcon });
        }, 50);


    } catch (error) {
        console.error(`Error executing command "${command.name}":`, error);
        closePalette();
        playSound('ui_error');
        triggerEcho({ name: `Error: ${command.name}`, icon: 'alert-circle' });
    }
}


/**
 * Handles keydown events globally and for the command palette input.
 * @param {KeyboardEvent} event - The keyboard event.
 */
function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
        event.preventDefault();
        if (isOpen) {
            if (!isInlinePromptActive) {
                closePalette();
            }
        } else {
            openPalette();
        }
        return;
    }

    if (!isOpen) {
        return;
    }

    if (event.key === 'Escape') {
        event.preventDefault();
        if (isInlinePromptActive) {
            const activeItem = document.querySelector('.command-palette-item.inline-prompt-active');
            if (activeItem) restoreListItem(activeItem);
        } else {
            closePalette();
        }
        return;
    }

    if (isInlinePromptActive) {
        // Let inline prompt handler manage Enter/Escape
        return;
    }

    switch (event.key) {
        case 'ArrowDown':
        case 'Tab':
            event.preventDefault();
            if (filteredCommands.length > 0) {
                const nextIndex = selectedIndex >= filteredCommands.length - 1 ? 0 : selectedIndex + 1;
                updateSelection(nextIndex);
            }
            break;
        case 'ArrowUp':
            event.preventDefault();
            if (filteredCommands.length > 0) {
                const prevIndex = selectedIndex <= 0 ? filteredCommands.length - 1 : selectedIndex - 1;
                updateSelection(prevIndex);
            }
            break;
        case 'Enter':
            event.preventDefault();
            executeCommand(selectedIndex);
            break;
    }
}

/**
 * Handles input events on the command palette input field.
 * @param {Event} event - The input event.
 */
function handleInput(event) {
    if (!isOpen || isInlinePromptActive) return;
    filterCommands(event.target.value);
    renderResults();
}


/**
 * Initializes the command palette functionality.
 */
export function initializeCommandPalette() {
    if (!ui.commandPaletteModal || !ui.commandPaletteInput || !ui.commandPaletteResults) {
        console.error("Command Palette elements not found. Aborting initialization.");
        return;
    }

    document.addEventListener('keydown', handleKeyDown);
    ui.commandPaletteInput.addEventListener('input', handleInput);

    const backdrop = ui.commandPaletteModal.querySelector('.command-palette-backdrop');
    if (backdrop) {
        backdrop.addEventListener('click', closePalette);
    }

    if (typeof lucide !== 'undefined') {
        try {
            const wrapper = ui.commandPaletteModal.querySelector('.command-palette-input-wrapper');
            if (wrapper) lucide.createIcons({ nodes: [wrapper] });
            if (ui.commandEchoIcon) lucide.createIcons({ nodes: [ui.commandEchoIcon] });
            if (ui.commandAura) { }
        } catch (e) {
            console.error("Lucide error initializing command palette elements:", e);
        }
    }

    console.log("Command Palette Initialized.");
}