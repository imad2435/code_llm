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
let echoTimeoutId = null; // Timeout ID for echo fade-out
let echoHideTimeoutId = null; // Timeout ID for echo hiding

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
 * Gets the current display name for a toggle command based on the application state.
 * @param {string} commandId - A unique identifier for the command (e.g., 'toggleStripComments').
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
            return "Unknown Command";
    }
}

/**
 * Defines the available commands for the palette.
 * Actions should be functions that perform the desired operation.
 */
function defineCommands() {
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
            id: 'toggleShowExcluded', // Static ID
            name: getDynamicCommandName('toggleShowExcluded'), // Dynamic Name
            action: () => {
                const newState = !getState().showExcludedFiles;
                setState({ showExcludedFiles: newState });
                updateToggleShowExcludedButton(newState);
                reFilterCurrentTree();
                // No defineCommands needed here, handled by triggerEcho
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
            id: 'toggleVizPane', // Static ID
            name: getDynamicCommandName('toggleVizPane'), // Dynamic Name
            action: () => {
                toggleVisualizerPane(!getState().isVisualizerVisible);
                // No defineCommands needed here, handled by triggerEcho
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


        // Quick Toggles (Simulate clicking the card)
        {
            id: 'toggleStripComments', // Static ID
            name: getDynamicCommandName('toggleStripComments'), // Dynamic Name
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="stripComments"]')),
            category: "Toggle",
            icon: "message-square-x",
            condition: () => !!ui.stripCommentsCheckbox // Just check existence
        },
        {
            id: 'toggleWrapCodeBlocks', // Static ID
            name: getDynamicCommandName('toggleWrapCodeBlocks'), // Dynamic Name
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="wrapCodeBlocks"]')),
            category: "Toggle",
            icon: "code-2",
            condition: () => !!ui.wrapCodeBlocksCheckbox // Just check existence
        },
        {
            id: 'toggleIncludeIndex', // Static ID
            name: getDynamicCommandName('toggleIncludeIndex'), // Dynamic Name
            action: () => simulateClick(ui.panelOutputOptions?.querySelector('.toggle-card[data-target="includeIndex"]')),
            category: "Toggle",
            icon: "list-checks",
            condition: () => !!ui.includeIndexCheckbox // Just check existence
        },

        // Palette Actions
        { id: "closePalette", name: "Palette: Close", action: closePalette, category: "Palette", icon: "x" },
    ];

    // Filter out commands whose conditions are not met *at the time of definition*
    commands = commandList.filter(cmd => !cmd.condition || cmd.condition());
    console.log(`Defined ${commands.length} available commands.`);
}


/**
 * Prompts the user for a pattern and executes the tree selection/deselection.
 * @param {boolean} selectState - True to select, false to deselect.
 */
function promptAndExecuteTreePattern(selectState) {
    closePalette(); // Close palette first
    // Timeout to allow palette closing animation before prompt blocks rendering
    setTimeout(() => {
        const pattern = prompt(`Enter pattern to ${selectState ? 'select' : 'deselect'}:`, "*.js");
        if (pattern !== null && pattern.trim() !== "") {
            if (ui.patternInput) {
                ui.patternInput.value = pattern.trim();
                treeOps.handleSelectByPattern(selectState);
                // Trigger echo manually after prompt interaction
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
    defineCommands(); // Define/refresh commands *before* opening
    isOpen = true;
    ui.commandPaletteModal.classList.remove('hidden');
    ui.commandPaletteInput.value = '';
    filterCommands(''); // Filter with empty query initially
    renderResults(); // Render all available commands
    ui.commandPaletteInput.focus();
    selectedIndex = -1; // Reset selection
}

/**
 * Closes the command palette modal.
 */
function closePalette() {
    if (!ui.commandPaletteModal || !isOpen) return;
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
    const lowerQuery = query.toLowerCase().trim();
    // Use the *currently defined* `commands` list for filtering
    if (!lowerQuery) {
        filteredCommands = [...commands];
    } else {
        filteredCommands = commands.filter(cmd => {
            const nameMatch = cmd.name.toLowerCase().includes(lowerQuery);
            const categoryMatch = cmd.category?.toLowerCase().includes(lowerQuery);
            // Simple keyword matching could be added here if needed
            // const keywordMatch = cmd.keywords?.some(kw => kw.toLowerCase().includes(lowerQuery));
            return nameMatch || categoryMatch; // || keywordMatch;
        });
    }
    selectedIndex = -1; // Reset selection after filtering
}

/**
 * Renders the filtered command results into the results list.
 */
function renderResults() {
    if (!ui.commandPaletteResults) return;
    ui.commandPaletteResults.innerHTML = ''; // Clear previous results

    filteredCommands.forEach((cmd, index) => {
        const li = document.createElement('li');
        li.className = 'command-palette-item';
        li.role = 'option';
        li.id = `cmd-item-${index}`;
        li.setAttribute('aria-selected', 'false');
        li.dataset.index = index;

        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', cmd.icon || 'zap');
        li.appendChild(icon);

        const nameSpan = document.createElement('span');
        nameSpan.className = 'item-name';
        // Basic highlighting
        const lowerQuery = ui.commandPaletteInput.value.toLowerCase().trim();
        if (lowerQuery) {
            try {
                // Escape regex special characters in the query
                const escapedQuery = lowerQuery.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
                const regex = new RegExp(`(${escapedQuery})`, 'gi');
                // Use textContent to prevent potential XSS if cmd.name could ever contain HTML
                const text = cmd.name;
                nameSpan.innerHTML = text.replace(regex, '<mark>$1</mark>');
            } catch (e) {
                console.warn("Highlighting regex error:", e);
                nameSpan.textContent = cmd.name; // Fallback to plain text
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
            updateSelection(index);
        });

        li.addEventListener('click', () => {
            executeCommand(index);
        });

        ui.commandPaletteResults.appendChild(li);
    });

    updateSelection(selectedIndex); // Apply initial selection (usually -1)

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
    const items = ui.commandPaletteResults.children;
    // Deselect previous item
    if (selectedIndex >= 0 && selectedIndex < items.length) {
        items[selectedIndex].classList.remove('selected');
        items[selectedIndex].setAttribute('aria-selected', 'false');
    }

    // Calculate new valid index
    if (filteredCommands.length === 0) {
        selectedIndex = -1;
    } else {
        selectedIndex = Math.max(-1, Math.min(newIndex, filteredCommands.length - 1));
    }

    // Select new item
    if (selectedIndex >= 0 && selectedIndex < items.length) {
        items[selectedIndex].classList.add('selected');
        items[selectedIndex].setAttribute('aria-selected', 'true');
        // Ensure item is visible
        items[selectedIndex].scrollIntoView({ block: 'nearest' });
        // Update ARIA for accessibility
        ui.commandPaletteInput.setAttribute('aria-activedescendant', items[selectedIndex].id);
    } else {
        ui.commandPaletteInput.removeAttribute('aria-activedescendant');
    }
}

/**
 * Displays the ephemeral command echo feedback.
 * * @param {{name: string, icon: string}} commandInfo - Info about the executed command.
 */
function triggerEcho(commandInfo) {
    // --- Central Echo Logic ---
    if (!ui.commandEcho || !ui.commandEchoIcon || !ui.commandEchoText) {
        console.error("Command Echo elements not found.");
        // Continue to potentially show Aura even if central echo fails
    } else {
        if (echoTimeoutId) clearTimeout(echoTimeoutId);
        if (echoHideTimeoutId) clearTimeout(echoHideTimeoutId);

        ui.commandEchoText.textContent = commandInfo.name;
        ui.commandEchoIcon.setAttribute('data-lucide', commandInfo.icon || 'check');
        if (typeof lucide !== 'undefined') {
            try { lucide.createIcons({ nodes: [ui.commandEchoIcon] }); } catch (e) { console.error("Lucide echo icon error:", e); }
        }

        ui.commandEcho.classList.remove('hidden', 'burst-out');
        void ui.commandEcho.offsetWidth;

        const holdDuration = 750;
        const burstAnimationDuration = 600;

        echoTimeoutId = setTimeout(() => {
            ui.commandEcho.classList.add('burst-out');
            echoHideTimeoutId = setTimeout(() => {
                if (ui.commandEcho) { // Check if element still exists
                    ui.commandEcho.classList.add('hidden');
                    ui.commandEcho.classList.remove('burst-out');
                }
                echoTimeoutId = null;
                echoHideTimeoutId = null;
            }, burstAnimationDuration);
        }, holdDuration);
    }

    // --- Ambient Aura Logic ---
    if (!ui.commandAura) {
        console.error("Command Aura element not found.");
        return; // Exit if aura element is missing
    }

    const auraAnimationDuration = 700; // Matches CSS animation duration

    // 1. Explicitly remove the animation class and hide
    ui.commandAura.classList.remove('aura-active');
    ui.commandAura.style.display = 'none'; // Ensure it's hidden initially

    // 2. Use a minimal timeout (or requestAnimationFrame) to ensure the removal is processed
    //    before re-adding the class. setTimeout(0) is often sufficient.
    setTimeout(() => {
        if (!ui.commandAura) return; // Check element exists before proceeding

        // 3. Make it visible *before* adding the animation class
        ui.commandAura.style.display = 'block';

        // 4. Force reflow - Crucial step after display change and before adding class
        void ui.commandAura.offsetWidth;

        // 5. Add class to trigger animation
        ui.commandAura.classList.add('aura-active');

        // 6. Event listener for cleanup (using {once: true} is efficient)
        const handleAuraEnd = () => {
            if (ui.commandAura) { // Check element exists before cleanup
                ui.commandAura.classList.remove('aura-active');
                ui.commandAura.style.display = 'none'; // Hide after animation
            }
            // No need to explicitly remove the listener due to {once: true}
        };
        ui.commandAura.removeEventListener('animationend', handleAuraEnd); // Remove any potentially lingering listener first
        ui.commandAura.addEventListener('animationend', handleAuraEnd, { once: true });

        // Fallback timeout remains a good idea
        setTimeout(() => {
            if (ui.commandAura && ui.commandAura.classList.contains('aura-active')) {
                console.warn("Aura animationend event fallback triggered.");
                handleAuraEnd();
            }
        }, auraAnimationDuration + 100); // Add a small buffer
    }, 0); // Timeout 0 pushes execution to the next event loop cycle
}

/**
 * Executes the command at the specified index.
 * @param {number} index - The index of the command in the filtered list.
 */
function executeCommand(index) {
    if (index < 0 || index >= filteredCommands.length) return;

    const command = filteredCommands[index];
    console.log(`Executing command: ${command.name} (ID: ${command.id})`);

    const originalIcon = command.icon;
    const commandId = command.id;

    try {
        command.action();

        if (command.action !== closePalette && !command.name.includes('Pattern...')) {
            closePalette();
        }

        const finalName = commandId.startsWith('toggle') || commandId === 'toggleShowExcluded' || commandId === 'toggleVizPane'
            ? getDynamicCommandName(commandId)
            : command.name;

        const finalIcon = command.category === 'Actions' ? 'check' : originalIcon;

        setTimeout(() => {
            triggerEcho({ name: finalName, icon: finalIcon });
        }, 50);

    } catch (error) {
        console.error(`Error executing command "${command.name}":`, error);
        closePalette();
        triggerEcho({ name: `Error: ${command.name}`, icon: 'alert-circle' });
    }
}


/**
 * Handles keydown events for the command palette input and globally.
 * @param {KeyboardEvent} event - The keyboard event.
 */
function handleKeyDown(event) {
    // Ctrl+K (or Cmd+K on Mac)
    if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
        event.preventDefault();
        if (isOpen) {
            closePalette();
        } else {
            openPalette();
        }
        return;
    }

    if (!isOpen) return; // Only handle specific keys if palette is open

    switch (event.key) {
        case 'Escape':
            event.preventDefault();
            closePalette();
            break;
        case 'ArrowDown':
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
        case 'Tab': // Treat Tab like ArrowDown for cycling
            event.preventDefault();
            if (filteredCommands.length > 0) {
                const nextIndex = (selectedIndex + 1) % filteredCommands.length;
                updateSelection(nextIndex);
            }
            break;
    }
}

/**
 * Handles input events on the command palette input field.
 * @param {Event} event - The input event.
 */
function handleInput(event) {
    if (!isOpen) return;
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

    // Global listener for shortcut key
    document.addEventListener('keydown', handleKeyDown);

    // Input listener
    ui.commandPaletteInput.addEventListener('input', handleInput);

    // Backdrop click listener
    const backdrop = ui.commandPaletteModal.querySelector('.command-palette-backdrop');
    if (backdrop) {
        backdrop.addEventListener('click', closePalette);
    }

    // Initial icon rendering
    if (typeof lucide !== 'undefined') {
        try {
            const wrapper = ui.commandPaletteModal.querySelector('.command-palette-input-wrapper');
            if (wrapper) lucide.createIcons({ nodes: [wrapper] });
            if (ui.commandEchoIcon) lucide.createIcons({ nodes: [ui.commandEchoIcon] });
        } catch (e) {
            console.error("Lucide error initializing command palette elements:", e);
        }
    }

    console.log("Command Palette Initialized.");
}