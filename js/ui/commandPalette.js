// File: js/ui/commandPalette.js

import * as ui from '../uiElements.js';
import * as panelOps from './panels.js';
import * as treeOps from './treeView.js';
import * as settingsOps from '../config/settings.js';
import * as presetOps from '../config/presets.js';
import { handleGenerateText } from '../core/textGeneration.js';
import { handleCopyText, handleDownloadText } from '../core/clipboardDownload.js';
import { getCurrentConfig } from '../config/settings.js';
import { getState, setState } from '../state.js';
import { updateToggleShowExcludedButton } from '../handlers/eventListeners.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { toggleVisualizerPane, toggleLegend, updateVisualization } from './visualizer.js';
import { openChangelogModal } from './changelog.js';
import { optimizeSelectionByKB } from '../core/selectionOptimizer.js';

let isOpen = false;
let commands = [];
let selectedIndex = -1;
let filteredCommands = [];
let echoTimeoutId = null;
let echoHideTimeoutId = null;
let isInlinePromptActive = false; // Flag to track inline prompt state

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
        default:
            const cmd = commands.find(c => c.id === commandId);
            return cmd ? cmd.name : "Action Completed";
    }
}


/**
 * Defines the available commands for the palette.
 */
function defineCommands() {
    // Reset prompt flag when redefining commands
    isInlinePromptActive = false;
    const isActionAvailable = (element) => element && !element.classList.contains('hidden') && !element.disabled;
    const isVizVisible = () => getState().isVisualizerVisible;
    const isTreeLoaded = () => (getState().currentRawTree || []).length > 0;

    const commandList = [
        // Core Actions
        { id: "generateOutput", name: "Action: Generate Output", action: handleGenerateText, category: "Actions", icon: "file-text", condition: () => isActionAvailable(ui.generateTextButton) },
        { id: "copyOutput", name: "Action: Copy Output", action: handleCopyText, category: "Actions", icon: "copy", condition: () => isActionAvailable(ui.copyButton) },
        { id: "downloadOutput", name: "Action: Download Output", action: handleDownloadText, category: "Actions", icon: "download", condition: () => isActionAvailable(ui.downloadButton) },
        { id: "resetSettings", name: "Action: Reset All Settings", action: settingsOps.handleResetSettings, category: "Actions", icon: "rotate-ccw", condition: () => isActionAvailable(ui.resetSettingsBtn) },
        { id: "applySizeOpt", name: "Action: Apply Size Limit Optimization", action: optimizeSelectionByKB, category: "Actions", icon: "scissors", condition: () => isActionAvailable(ui.applySizeLimitBtn) },
        { id: "revertSizeOpt", name: "Action: Revert Size Optimizer Changes", action: treeOps.revertIndexOnlyForSelected, category: "Actions", icon: "rotate-ccw", condition: () => isActionAvailable(ui.revertIndexOnlyBtn) },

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

        // Presets
        { id: "presetSave", name: "Preset: Save Current...", action: () => presetOps.handleSavePreset(getCurrentConfig), category: "Presets", icon: "save", condition: () => isActionAvailable(ui.savePresetBtn) },
        { id: "presetLoadFile", name: "Preset: Load from File...", action: () => presetOps.handleLoadConfigClick(), category: "Presets", icon: "folder-open", condition: () => isActionAvailable(ui.loadConfigBtn) },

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
        { id: "focusFilterInput", name: "Focus: File Filter Input", action: () => ui.navigatorQuickFilter?.focus(), category: "Focus", icon: "search", condition: () => isActionAvailable(ui.navigatorQuickFilter) },
        { id: "focusPatternInput", name: "Focus: Tree Pattern Input", action: () => ui.patternInput?.focus(), category: "Focus", icon: "type", condition: () => isActionAvailable(ui.patternInput) },
        { id: "focusOutput", name: "Focus: Output Preview", action: () => getState().monacoEditorInstance?.focus(), category: "Focus", icon: "monitor", condition: () => isActionAvailable(ui.monacoEditorContainer) },


        // Quick Toggles
        {
            id: 'toggleStripComments',
            name: getDynamicCommandName('toggleStripComments'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="stripComments"]')),
            category: "Toggle",
            icon: "message-square-x",
            condition: () => !!ui.stripCommentsCheckbox
        },
        {
            id: 'toggleWrapCodeBlocks',
            name: getDynamicCommandName('toggleWrapCodeBlocks'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="wrapCodeBlocks"]')),
            category: "Toggle",
            icon: "code-2",
            condition: () => !!ui.wrapCodeBlocksCheckbox
        },
        {
            id: 'toggleIncludeIndex',
            name: getDynamicCommandName('toggleIncludeIndex'),
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="includeIndex"]')),
            category: "Toggle",
            icon: "list-checks",
            condition: () => !!ui.includeIndexCheckbox
        },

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
    // If an inline prompt was active, cancel it by re-rendering
    if (isInlinePromptActive) {
        renderResults(); // Restore original items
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
    if (isInlinePromptActive) return; // Don't filter when prompt is active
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
    // Store scroll position before clearing
    const scrollTop = ui.commandPaletteResults.scrollTop;
    ui.commandPaletteResults.innerHTML = ''; // Clear previous results

    filteredCommands.forEach((cmd, index) => {
        const li = document.createElement('li');
        li.className = 'command-palette-item';
        li.role = 'option';
        li.id = `cmd-item-${index}`;
        li.setAttribute('aria-selected', 'false');
        li.dataset.index = index;
        // Store original content data for potential restoration
        li.dataset.originalName = cmd.name;
        li.dataset.originalIcon = cmd.icon || 'zap';
        li.dataset.originalCategory = cmd.category || '';

        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', cmd.icon || 'zap');
        li.appendChild(icon);

        const nameSpan = document.createElement('span');
        nameSpan.className = 'item-name';
        const lowerQuery = ui.commandPaletteInput.value.toLowerCase().trim();
        if (lowerQuery && !isInlinePromptActive) { // Don't highlight during prompt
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

    // Restore scroll position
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
    if (isInlinePromptActive) return; // Don't change selection during prompt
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
    isInlinePromptActive = true; // Set flag
    listItem.classList.add('inline-prompt-active'); // Add specific styling class

    // Clear existing content (icons, spans)
    listItem.innerHTML = '';

    // Create wrapper
    const wrapper = document.createElement('div');
    wrapper.className = 'inline-prompt-wrapper';

    // Add label
    const label = document.createElement('span');
    label.className = 'inline-prompt-label';
    label.textContent = 'Limit:';
    wrapper.appendChild(label);

    // Add input field
    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'inline-prompt-input';
    input.placeholder = 'e.g., 1000';
    input.min = '1'; // Require a positive number
    input.step = '100';
    input.id = 'command-palette-inline-input'; // Unique ID
    wrapper.appendChild(input);

    // Add unit
    const unit = document.createElement('span');
    unit.className = 'inline-prompt-unit';
    unit.textContent = 'KB';
    wrapper.appendChild(unit);

    // Add confirm button
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inline-prompt-button';
    button.title = 'Confirm Limit';
    button.innerHTML = '<i data-lucide="check"></i>'; // Use Lucide check icon
    wrapper.appendChild(button);

    // Append wrapper to list item
    listItem.appendChild(wrapper);

    // Render Lucide icon for the button
    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ nodes: [button] }); } catch (e) { }
    }

    // Focus the input field
    input.focus();
    input.select();

    // Add event listeners
    const handleKeyDown = (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation(); // Prevent palette's default Enter action
            cleanupAndSubmit();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation(); // Prevent palette's default Escape action
            restoreListItem(listItem); // Restore original item on Escape
        }
    };

    const cleanupAndSubmit = () => {
        input.removeEventListener('keydown', handleKeyDown);
        button.removeEventListener('click', cleanupAndSubmit);
        onSubmit(input.value); // Pass the input value to the callback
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

    isInlinePromptActive = false; // Reset flag
    listItem.classList.remove('inline-prompt-active');
    listItem.innerHTML = ''; // Clear prompt elements

    // Recreate original content using stored data attributes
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

    // Re-render icons
    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ nodes: [listItem] }); } catch (e) { }
    }
    // Restore focus to main palette input
    ui.commandPaletteInput.focus();
}


/**
 * Executes the command at the specified index.
 * @param {number} index - The index of the command in the filtered list.
 */
function executeCommand(index) {
    if (isInlinePromptActive) return; // Prevent execution if prompt is active
    if (index < 0 || index >= filteredCommands.length) return;

    const command = filteredCommands[index];
    console.log(`Executing command: ${command.name} (ID: ${command.id})`);

    const originalIcon = command.icon;
    const commandId = command.id;

    try {
        // --- Special handling for Size Optimizer ---
        if (commandId === 'applySizeOpt') {
            const limitInput = ui.optimizeSizeLimitKBInput;
            const limitValue = limitInput ? parseInt(limitInput.value, 10) : NaN;

            if (!limitInput || isNaN(limitValue) || limitValue <= 0) {
                // Limit is missing or invalid - Inject Prompt
                console.log("Size limit missing/invalid. Injecting inline prompt.");
                const listItem = ui.commandPaletteResults.children[index];
                if (listItem) {
                    injectInlinePrompt(listItem, (inputValue) => {
                        // This callback runs when the inline prompt is submitted
                        const newLimit = parseInt(inputValue, 10);
                        if (!isNaN(newLimit) && newLimit > 0) {
                            console.log(`Inline prompt submitted with value: ${newLimit}`);
                            if (ui.optimizeSizeLimitKBInput) {
                                ui.optimizeSizeLimitKBInput.value = newLimit; // Update the actual input
                                // Trigger change event on the main input if needed by other parts of app
                                ui.optimizeSizeLimitKBInput.dispatchEvent(new Event('input', { bubbles: true }));
                            }
                            optimizeSelectionByKB(); // Now run the actual optimization
                            closePalette(); // Close after successful submission
                            // Trigger success echo (using original command name)
                            setTimeout(() => {
                                triggerEcho({ name: command.name, icon: originalIcon });
                            }, 50);
                        } else {
                            console.warn("Invalid value entered in inline prompt:", inputValue);
                            restoreListItem(listItem); // Restore on invalid input
                            // Optionally show an error echo or focus main input again
                            setTimeout(() => {
                                triggerEcho({ name: "Invalid Limit Entered", icon: "alert-circle" });
                            }, 50);
                        }
                    });
                }
                return; // Stop further execution for this command TURN
            }
            // If limit is valid, fall through to normal execution
        }

        // --- Standard Action Execution ---
        command.action(); // Execute the optimization or other action

        // --- Close Palette (Immediately after action, before echo) ---
        // Close unless it's the close command itself or a command that uses an external prompt
        if (command.action !== closePalette && !command.name.includes('Pattern...')) {
            closePalette();
        }

        // --- Trigger Echo Feedback (Allow state changes to settle) ---
        // Trigger echo for all commands except the one that opens the inline prompt
        // (the inline prompt callback handles its own echo)
        const shouldTriggerStandardEcho = !(commandId === 'applySizeOpt' && (
            !ui.optimizeSizeLimitKBInput || isNaN(parseInt(ui.optimizeSizeLimitKBInput.value, 10)) || parseInt(ui.optimizeSizeLimitKBInput.value, 10) <= 0
        ));

        if (shouldTriggerStandardEcho) {
            setTimeout(() => {
                // Get confirmation text based on the NEW state, WITHOUT the checkmark
                const confirmationText = (commandId.startsWith('toggle') || ['toggleShowExcluded', 'toggleVizPane'].includes(commandId))
                    ? getConfirmationText(commandId)
                    : command.name; // Use original name for non-toggles

                const finalIcon = originalIcon; // Default to original icon

                triggerEcho({ name: confirmationText, icon: finalIcon });
            }, 50);
        }


    } catch (error) {
        console.error(`Error executing command "${command.name}":`, error);
        closePalette(); // Ensure palette closes on error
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
            // If inline prompt is active, Escape within handleKeyDown for the input handles it.
            // Otherwise, Ctrl+K closes the palette.
            if (!isInlinePromptActive) {
                closePalette();
            }
        } else {
            openPalette();
        }
        return;
    }

    if (!isOpen || isInlinePromptActive) return; // Only handle specific keys if palette is open AND no inline prompt

    switch (event.key) {
        case 'Escape':
            event.preventDefault();
            closePalette();
            break;
        case 'ArrowDown':
        case 'Tab': // Treat Tab like ArrowDown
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
    if (!isOpen || isInlinePromptActive) return; // Don't filter while prompt is active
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