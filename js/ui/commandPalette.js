// File: js/ui/commandPalette.js

import * as ui from '../uiElements.js';
import * as panelOps from './panels.js';
import * as treeOps from './treeView.js';
import * as settingsOps from '../config/settings.js';
import * as presetOps from '../config/presets.js';
import { handleGenerateText, resetCountsAndWarning } from '../core/textGeneration.js'; // Import resetCountsAndWarning
import { handleCopyText, handleDownloadText, copyToClipboard } from '../core/clipboardDownload.js';
import { getCurrentConfig, exportConfigToFile } from '../config/settings.js';
import { getState, setState } from '../state.js';
import { updateToggleShowExcludedButton } from '../handlers/eventListeners.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { toggleVisualizerPane, toggleLegend, updateVisualization } from './visualizer.js';
import { openChangelogModal } from './changelog.js';
import { optimizeSelectionByKB } from '../core/selectionOptimizer.js';
import { resetPaneLayout } from './resizablePanes.js';
import { resetUI } from './helpers.js';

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
 * @param {HTMLElement | null} element - The element to focus.
 * @param {string} [fallbackSelector] - Optional selector for a child element to focus if the main target isn't focusable.
 */
function focusElement(element, fallbackSelector = 'input, button, select, [tabindex]') {
    if (!element) return;
    if (typeof element.focus === 'function') {
        element.focus();
    } else if (fallbackSelector) {
        // If the element itself isn't focusable, try focusing the first focusable child
        const focusableChild = element.querySelector(fallbackSelector);
        if (focusableChild && typeof focusableChild.focus === 'function') {
            focusableChild.focus();
        } else {
            console.warn("Could not find focusable element:", element);
        }
    }
}


/**
 * Gets the current display name for a toggle command *before* execution.
 * @param {string} commandId - A unique identifier for the command.
 * @returns {string} The dynamically generated command name.
 */
function getDynamicCommandName(commandId) {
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
        default:
            const cmd = commands.find(c => c.id === commandId);
            return cmd ? cmd.name : "Unknown Command";
    }
}

/**
 * Gets the confirmation text for the echo *after* a toggle action.
 * @param {string} commandId - A unique identifier for the command.
 * @returns {string} The dynamically generated confirmation text.
 */
function getConfirmationText(commandId) {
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
        default:
            const cmd = commands.find(c => c.id === commandId);
            return cmd ? cmd.name : "Action Completed";
    }
}

/**
 * Helper function to show shortcuts (exported for external use).
 */
export function showShortcutsHelp() {
    const message = `Common Shortcuts:\n\n` +
        `- Open/Close Command Palette: Ctrl+K / Cmd+K\n` +
        `- Close Modals/Palette: Escape`;
    console.info("CodeLLM Shortcuts:\n", message);
    alert(message); // Simple alert for now
}

/**
 * Helper function to clear the output preview.
 */
function clearOutput() {
    const editor = getState().monacoEditorInstance;
    if (editor) {
        editor.setValue('');
    }
    resetCountsAndWarning();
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
    const outputPanelExists = () => !!ui.panelOutputOptions; // Check if the panel exists

    const commandList = [
        // Core Actions
        { id: "generateOutput", name: "Action: Generate Output", action: handleGenerateText, category: "Actions", icon: "file-text", condition: () => isActionAvailable(ui.generateTextButton) },
        { id: "copyOutput", name: "Action: Copy Output", action: handleCopyText, category: "Actions", icon: "copy", condition: () => isActionAvailable(ui.copyButton) },
        { id: "downloadOutput", name: "Action: Download Output", action: handleDownloadText, category: "Actions", icon: "download", condition: () => isActionAvailable(ui.downloadButton) },
        { id: "clearOutput", name: "Action: Clear Output Preview", action: clearOutput, category: "Actions", icon: "eraser", condition: () => isActionAvailable(ui.monacoEditorContainer) }, // New Clear Output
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

        // Tree View Actions
        { id: "treeExpandAll", name: "Tree: Expand All", action: () => treeOps.toggleAllFolders(true), category: "Tree", icon: "chevron-down-square", condition: () => isActionAvailable(ui.expandAllBtn) && isTreeLoaded() },
        { id: "treeCollapseAll", name: "Tree: Collapse All", action: () => treeOps.toggleAllFolders(false), category: "Tree", icon: "chevron-up-square", condition: () => isActionAvailable(ui.collapseAllBtn) && isTreeLoaded() },
        { id: "treeSelectAll", name: "Tree: Select All Files", action: () => treeOps.toggleSelectAllFiles(true), category: "Tree", icon: "check-square", condition: () => isActionAvailable(ui.selectAllBtn) && isTreeLoaded() },
        { id: "treeDeselectAll", name: "Tree: Deselect All Files", action: () => treeOps.toggleSelectAllFiles(false), category: "Tree", icon: "square", condition: () => isActionAvailable(ui.deselectAllBtn) && isTreeLoaded() },
        { id: "treeInvertSelection", name: "Tree: Invert Selection", action: treeOps.invertSelection, category: "Tree", icon: "shuffle", condition: () => isTreeLoaded() },
        { id: "treeSelectPattern", name: "Tree: Filter Select Pattern...", action: () => { promptAndExecuteTreePattern(true); }, category: "Tree", icon: "check-circle-2", condition: () => isActionAvailable(ui.selectPatternBtn) && isTreeLoaded() },
        { id: "treeDeselectPattern", name: "Tree: Filter Deselect Pattern...", action: () => { promptAndExecuteTreePattern(false); }, category: "Tree", icon: "x-circle", condition: () => isActionAvailable(ui.deselectPatternBtn) && isTreeLoaded() },
        {
            id: 'toggleShowExcluded',
            name: getDynamicCommandName('toggleShowExcluded'),
            action: () => {
                const newState = !getState().showExcludedFiles;
                setState({ showExcludedFiles: newState });
                updateToggleShowExcludedButton(newState);
                reFilterCurrentTree();
            },
            category: "Tree",
            icon: getState().showExcludedFiles ? "eye-off" : "eye",
            condition: () => isActionAvailable(ui.toggleShowExcludedBtn) && isTreeLoaded()
        },

        // Presets & Config
        { id: "presetSave", name: "Preset: Save Current...", action: () => presetOps.handleSavePreset(getCurrentConfig), category: "Presets", icon: "save", condition: () => isActionAvailable(ui.savePresetBtn) },
        { id: "presetLoadFile", name: "Preset: Load from File...", action: () => presetOps.handleLoadConfigClick(), category: "Presets", icon: "folder-open", condition: () => isActionAvailable(ui.loadConfigBtn) },
        { id: "exportConfig", name: "Config: Export Current Settings...", action: exportConfigToFile, category: "Config", icon: "download-cloud", condition: () => isTreeLoaded() },

        // View/Meta Actions
        {
            id: 'toggleVizPane',
            name: getDynamicCommandName('toggleVizPane'),
            action: () => {
                toggleVisualizerPane(!getState().isVisualizerVisible);
            },
            category: "View",
            icon: "pie-chart",
            condition: () => isActionAvailable(ui.toggleVizPaneBtn)
        },
        { id: "toggleVizLegend", name: "View: Toggle Visualization Legend", action: toggleLegend, category: "View", icon: "layers", condition: () => isActionAvailable(ui.toggleVizLegendBtn) && isVizVisible() },
        { id: "showChangelog", name: "View: Show Changelog", action: openChangelogModal, category: "View", icon: "history", condition: () => isActionAvailable(ui.versionInfoBtn) },
        { id: "resetLayout", name: "UI: Reset Pane Layout", action: resetPaneLayout, category: "View", icon: "layout-template" },
        { id: "focusNavigator", name: "Focus: Navigator Pane", action: () => focusElement(ui.navigatorQuickFilter), category: "Focus", icon: "folder-tree", condition: () => isActionAvailable(ui.paneNavigator) }, // New Focus
        { id: "focusCommandCenter", name: "Focus: Command Center Pane", action: () => focusElement(ui.generateTextButton), category: "Focus", icon: "sliders-horizontal", condition: () => isActionAvailable(ui.paneCommandCenter) }, // New Focus
        { id: "focusPreview", name: "Focus: Preview Pane", action: () => focusElement(getState().monacoEditorInstance), category: "Focus", icon: "monitor", condition: () => isActionAvailable(ui.panePreview) }, // Updated Focus
        { id: "focusVisualizer", name: "Focus: Visualizer Pane", action: () => focusElement(ui.visualizationContainer), category: "Focus", icon: "pie-chart", condition: () => isActionAvailable(ui.paneVisualizer) && !ui.paneVisualizer.classList.contains('hidden') }, // New Focus (conditional)


        // Quick Toggles (Output Formatting)
        {
            id: 'toggleAddLineNumbers',
            name: getDynamicCommandName('toggleAddLineNumbers'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="addLineNumbers"]')),
            category: "Toggle",
            icon: "list-ordered",
            condition: () => outputPanelExists() && !!ui.addLineNumbersCheckbox
        },
        {
            id: 'toggleSkipBinary',
            name: getDynamicCommandName('toggleSkipBinary'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="skipBinaryContent"]')),
            category: "Toggle",
            icon: "ban",
            condition: () => outputPanelExists() && !!ui.skipBinaryContentCheckbox
        },
        {
            id: 'toggleStripComments',
            name: getDynamicCommandName('toggleStripComments'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="stripComments"]')),
            category: "Toggle",
            icon: "message-square-x",
            condition: () => outputPanelExists() && !!ui.stripCommentsCheckbox
        },
        {
            id: 'toggleWrapCodeBlocks',
            name: getDynamicCommandName('toggleWrapCodeBlocks'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="wrapCodeBlocks"]')),
            category: "Toggle",
            icon: "code-2",
            condition: () => outputPanelExists() && !!ui.wrapCodeBlocksCheckbox
        },
        {
            id: 'toggleIncludeIndex',
            name: getDynamicCommandName('toggleIncludeIndex'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="includeIndex"]')),
            category: "Toggle",
            icon: "list-checks",
            condition: () => outputPanelExists() && !!ui.includeIndexCheckbox
        },
        // New Metadata Toggles
        {
            id: 'toggleInjectLang',
            name: getDynamicCommandName('toggleInjectLang'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="injectLanguageHint"]')),
            category: "Toggle",
            icon: "languages",
            condition: () => outputPanelExists() && !!ui.injectLanguageHintCheckbox
        },
        {
            id: 'toggleInjectLines',
            name: getDynamicCommandName('toggleInjectLines'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="injectLineCount"]')),
            category: "Toggle",
            icon: "pilcrow",
            condition: () => outputPanelExists() && !!ui.injectLineCountCheckbox
        },
        {
            id: 'toggleInjectChars',
            name: getDynamicCommandName('toggleInjectChars'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="injectCharCount"]')),
            category: "Toggle",
            icon: "type",
            condition: () => outputPanelExists() && !!ui.injectCharCountCheckbox
        },
        {
            id: 'toggleInjectTokens',
            name: getDynamicCommandName('toggleInjectTokens'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="injectTokenCount"]')),
            category: "Toggle",
            icon: "hash",
            condition: () => outputPanelExists() && !!ui.injectTokenCountCheckbox
        },
        {
            id: 'toggleInjectSize',
            name: getDynamicCommandName('toggleInjectSize'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="includeSizeMetadata"]')),
            category: "Toggle",
            icon: "ruler",
            condition: () => outputPanelExists() && !!ui.includeSizeMetadataCheckbox
        },


        // Clipboard Actions
        { id: "copyPaths", name: "Clipboard: Copy Selected File Paths", action: treeOps.copySelectedPaths, category: "Clipboard", icon: "clipboard-list", condition: () => areFilesSelected() },

        // Meta / Help
        { id: "showHelp", name: "Help: Show Keyboard Shortcuts", action: showShortcutsHelp, category: "Help", icon: "help-circle" },

        // Palette Actions
        { id: "closePalette", name: "Palette: Close", action: closePalette, category: "Palette", icon: "x" },
    ];

    commands = commandList.filter(cmd => !cmd.condition || cmd.condition());
    console.log(`Defined ${commands.length} available commands.`);
}


/**
 * Prompts the user for a pattern and executes the tree selection/deselection.
 * @param {boolean} selectState - True to select, false to deselect.
 */
function promptAndExecuteTreePattern(selectState) {
    closePalette();
    setTimeout(() => {
        const pattern = prompt(`Enter pattern to ${selectState ? 'select' : 'deselect'}:`, "*.js");
        if (pattern !== null && pattern.trim() !== "") {
            if (ui.patternInput) {
                ui.patternInput.value = pattern.trim();
                treeOps.handleSelectByPattern(selectState);
                triggerEcho({
                    name: `Tree: ${selectState ? 'Selected' : 'Deselected'} pattern "${pattern.trim()}"`,
                    icon: selectState ? 'check-circle-2' : 'x-circle'
                });
            }
        }
    }, 100);
}


/**
 * Opens the command palette modal.
 */
export function openPalette() {
    if (!ui.commandPaletteModal) {
        console.error("Command Palette Modal element not found in openPalette!");
        return;
    }
    if (isOpen) {
        return;
    }
    console.log("Opening Command Palette");
    defineCommands();
    isOpen = true;
    ui.commandPaletteModal.classList.remove('hidden');
    ui.commandPaletteInput.value = '';
    filterCommands('');
    renderResults();
    ui.commandPaletteInput.focus();
    selectedIndex = -1;
}

/**
 * Closes the command palette modal.
 */
function closePalette() {
    if (!ui.commandPaletteModal || !isOpen) return;
    if (isInlinePromptActive) {
        renderResults();
        isInlinePromptActive = false;
    }
    console.log("Closing Command Palette");
    isOpen = false;
    ui.commandPaletteModal.classList.add('hidden');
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
    if (selectedIndex >= 0 && selectedIndex < items.length) {
        items[selectedIndex].classList.remove('selected');
        items[selectedIndex].setAttribute('aria-selected', 'false');
    }

    if (filteredCommands.length === 0) {
        selectedIndex = -1;
    } else {
        selectedIndex = Math.max(-1, Math.min(newIndex, filteredCommands.length - 1));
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
 */
function injectInlinePrompt(listItem, onSubmit) {
    if (!listItem) return;
    isInlinePromptActive = true;
    listItem.classList.add('inline-prompt-active');

    listItem.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.className = 'inline-prompt-wrapper';

    const label = document.createElement('span');
    label.className = 'inline-prompt-label';
    label.textContent = 'Limit:';
    wrapper.appendChild(label);

    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'inline-prompt-input';
    input.placeholder = 'e.g., 1000';
    input.min = '1';
    input.step = '100';
    input.id = 'command-palette-inline-input';
    wrapper.appendChild(input);

    const unit = document.createElement('span');
    unit.className = 'inline-prompt-unit';
    unit.textContent = 'KB';
    wrapper.appendChild(unit);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inline-prompt-button';
    button.title = 'Confirm Limit';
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
        input.removeEventListener('keydown', handleKeyDown);
        button.removeEventListener('click', cleanupAndSubmit);
        onSubmit(input.value);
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
 * Handles standard actions, toggle actions, and the special size optimizer prompt.
 * @param {number} index - The index of the command in the filtered list.
 */
async function executeCommand(index) {
    if (isInlinePromptActive) return;
    if (index < 0 || index >= filteredCommands.length) return;

    const command = filteredCommands[index];
    console.log(`Executing command: ${command.name} (ID: ${command.id})`);

    const originalIcon = command.icon;
    const commandId = command.id;
    let echoOverride = null;

    try {
        // --- Special handling for Size Optimizer ---
        if (commandId === 'applySizeOpt') {
            const limitInput = ui.optimizeSizeLimitKBInput;
            const limitValue = limitInput ? parseInt(limitInput.value, 10) : NaN;

            if (!limitInput || isNaN(limitValue) || limitValue <= 0) {
                console.log("Size limit missing/invalid. Injecting inline prompt.");
                const listItem = ui.commandPaletteResults.children[index];
                if (listItem) {
                    injectInlinePrompt(listItem, (inputValue) => {
                        const newLimit = parseInt(inputValue, 10);
                        if (!isNaN(newLimit) && newLimit > 0) {
                            console.log(`Inline prompt submitted with value: ${newLimit}`);
                            if (ui.optimizeSizeLimitKBInput) {
                                ui.optimizeSizeLimitKBInput.value = newLimit;
                                ui.optimizeSizeLimitKBInput.dispatchEvent(new Event('input', { bubbles: true }));
                            }
                            optimizeSelectionByKB();
                            closePalette();
                            setTimeout(() => {
                                triggerEcho({ name: "Size Limit Applied", icon: "scissors" });
                            }, 50);
                        } else {
                            console.warn("Invalid value entered in inline prompt:", inputValue);
                            restoreListItem(listItem);
                            setTimeout(() => {
                                triggerEcho({ name: "Invalid Limit Entered", icon: "alert-circle" });
                            }, 50);
                        }
                    });
                }
                return;
            }
        }

        // --- Standard Action Execution ---
        let actionResult = command.action();

        // --- Handle potential async actions ---
        if (actionResult instanceof Promise) {
            echoOverride = await actionResult;
        }


        // --- Close Palette (Immediately after action, before echo) ---
        if (command.action !== closePalette && !command.name.includes('Pattern...')) {
            closePalette();
        }

        // --- Trigger Echo Feedback (Allow state changes to settle) ---
        const shouldTriggerStandardEcho = !(commandId === 'applySizeOpt' && (
            !ui.optimizeSizeLimitKBInput || isNaN(parseInt(ui.optimizeSizeLimitKBInput.value, 10)) || parseInt(ui.optimizeSizeLimitKBInput.value, 10) <= 0
        ));

        if (shouldTriggerStandardEcho) {
            setTimeout(() => {
                const confirmationText = echoOverride || (
                    (commandId.startsWith('toggle') || ['toggleShowExcluded', 'toggleVizPane'].includes(commandId))
                        ? getConfirmationText(commandId)
                        : command.name
                );

                let finalIcon = originalIcon;
                if (echoOverride === "Selected Paths Copied") finalIcon = "clipboard-check";
                else if (echoOverride && echoOverride.startsWith("Error")) finalIcon = "alert-circle";


                triggerEcho({ name: confirmationText, icon: finalIcon });
            }, 50);
        }

    } catch (error) {
        console.error(`Error executing command "${command.name}":`, error);
        closePalette();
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

    if (isOpen && event.key === 'Escape') {
        event.preventDefault();
        if (isInlinePromptActive) {
            const activeItem = document.querySelector('.command-palette-item.inline-prompt-active');
            if (activeItem) restoreListItem(activeItem);
        } else {
            closePalette();
        }
        return;
    }

    if (!isOpen || isInlinePromptActive) return;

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
            if (ui.commandAura) { /* Aura doesn't have icons */ }
        } catch (e) {
            console.error("Lucide error initializing command palette elements:", e);
        }
    }

    console.log("Command Palette Initialized.");
}