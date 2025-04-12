// File: js/ui/commandPalette.js

import * as ui from '../uiElements.js';
import * as panelOps from './panels.js';
import * as treeOps from './treeView.js';
import * as settingsOps from '../config/settings.js';
import * as presetOps from '../config/presets.js';
import { handleGenerateText } from '../core/textGeneration.js';
import { handleCopyText, handleDownloadText } from '../core/clipboardDownload.js';
import { getCurrentConfig } from '../config/settings.js'; // Import getCurrentConfig

let isOpen = false;
let commands = [];
let selectedIndex = -1;
let filteredCommands = [];

/**
 * Defines the available commands for the palette.
 * Actions should be functions that perform the desired operation.
 */
function defineCommands() {
    // Helper to check if a button/element is currently visible and enabled
    const isActionAvailable = (element) => element && !element.classList.contains('hidden') && !element.disabled;

    const commandList = [
        // Panel Toggles/Openers
        { name: "Open: Presets & Config", action: () => panelOps.openPanel('panelPresetsConfig', true), category: "Panels", icon: "settings-2", condition: () => isActionAvailable(ui.presetsConfigBtn) },
        { name: "Open: Common Exclusions", action: () => panelOps.openPanel('panelCommonExclusions', true), category: "Panels", icon: "list-minus", condition: () => isActionAvailable(ui.commonExclusionsBtn) },
        { name: "Open: Custom Patterns", action: () => panelOps.openPanel('panelCustomPatterns', true), category: "Panels", icon: "filter", condition: () => isActionAvailable(ui.customPatternsBtn) },
        { name: "Open: Size Filters", action: () => panelOps.openPanel('panelSizeFilters', true), category: "Panels", icon: "ruler", condition: () => isActionAvailable(ui.sizeFiltersBtn) },
        { name: "Open: Formatting Options", action: () => panelOps.openPanel('panelOutputOptions', true), category: "Panels", icon: "align-left", condition: () => isActionAvailable(ui.outputOptionsBtn) },
        { name: "Open: Extension Filters", action: () => panelOps.openPanel('panelExtensionFilters', true), category: "Panels", icon: "list-filter", condition: () => isActionAvailable(ui.extensionFiltersBtn) },
        { name: "Open: Size Optimizer", action: () => panelOps.openPanel('panelSizeOptimizer', true), category: "Panels", icon: "scissors", condition: () => isActionAvailable(ui.sizeOptimizerBtn) },
        { name: "Open: Initial Selection", action: () => panelOps.openPanel('panelDefaultSelection', true), category: "Panels", icon: "check-check", condition: () => isActionAvailable(ui.defaultSelectionBtn) },

        // Core Actions
        { name: "Action: Generate Output", action: handleGenerateText, category: "Actions", icon: "file-text", condition: () => isActionAvailable(ui.generateTextButton) },
        { name: "Action: Copy Output", action: handleCopyText, category: "Actions", icon: "copy", condition: () => isActionAvailable(ui.copyButton) },
        { name: "Action: Download Output", action: handleDownloadText, category: "Actions", icon: "download", condition: () => isActionAvailable(ui.downloadButton) },
        { name: "Action: Reset All Settings", action: settingsOps.handleResetSettings, category: "Actions", icon: "rotate-ccw", condition: () => isActionAvailable(ui.resetSettingsBtn) },

        // Tree View Actions
        { name: "Tree: Expand All", action: () => treeOps.toggleAllFolders(true), category: "Tree", icon: "chevron-down-square", condition: () => isActionAvailable(ui.expandAllBtn) },
        { name: "Tree: Collapse All", action: () => treeOps.toggleAllFolders(false), category: "Tree", icon: "chevron-up-square", condition: () => isActionAvailable(ui.collapseAllBtn) },
        { name: "Tree: Select All Files", action: () => treeOps.toggleSelectAllFiles(true), category: "Tree", icon: "check-square", condition: () => isActionAvailable(ui.selectAllBtn) },
        { name: "Tree: Deselect All Files", action: () => treeOps.toggleSelectAllFiles(false), category: "Tree", icon: "square", condition: () => isActionAvailable(ui.deselectAllBtn) },
        { name: "Tree: Filter Select Pattern...", action: () => { promptAndExecuteTreePattern(true); }, category: "Tree", icon: "check-circle-2", condition: () => isActionAvailable(ui.selectPatternBtn) },
        { name: "Tree: Filter Deselect Pattern...", action: () => { promptAndExecuteTreePattern(false); }, category: "Tree", icon: "x-circle", condition: () => isActionAvailable(ui.deselectPatternBtn) },

        // Presets (Dynamic commands could be added here later if needed)
        { name: "Preset: Save Current...", action: () => presetOps.handleSavePreset(getCurrentConfig), category: "Presets", icon: "save", condition: () => isActionAvailable(ui.savePresetBtn) },
        { name: "Preset: Load from File...", action: () => presetOps.handleLoadConfigClick(), category: "Presets", icon: "folder-open", condition: () => isActionAvailable(ui.loadConfigBtn) },

        // Meta Actions
        { name: "Palette: Close", action: closePalette, category: "Palette", icon: "x" },
    ];

    // Filter out commands whose conditions are not met
    commands = commandList.filter(cmd => !cmd.condition || cmd.condition());
    console.log(`Defined ${commands.length} available commands.`);
}


/**
 * Prompts the user for a pattern and executes the tree selection/deselection.
 * @param {boolean} selectState - True to select, false to deselect.
 */
function promptAndExecuteTreePattern(selectState) {
    closePalette(); // Close palette before prompt
    setTimeout(() => { // Timeout to allow palette closing animation
        const pattern = prompt(`Enter pattern to ${selectState ? 'select' : 'deselect'}:`, "*.js");
        if (pattern !== null && pattern.trim() !== "") {
            if (ui.patternInput) {
                ui.patternInput.value = pattern.trim();
                treeOps.handleSelectByPattern(selectState);
            }
        }
    }, 100);
}


/**
 * Opens the command palette modal.
 */
function openPalette() {
    if (!ui.commandPaletteModal || isOpen) return;
    console.log("Opening Command Palette");
    defineCommands(); // Redefine commands each time to check conditions
    isOpen = true;
    ui.commandPaletteModal.classList.remove('hidden');
    ui.commandPaletteInput.value = '';
    filterCommands('');
    renderResults();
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
    ui.commandPaletteInput.value = ''; // Clear input on close
    ui.commandPaletteResults.innerHTML = ''; // Clear results
    selectedIndex = -1;
    filteredCommands = [];
}

/**
 * Filters the available commands based on the search query.
 * @param {string} query - The search query from the input field.
 */
function filterCommands(query) {
    const lowerQuery = query.toLowerCase().trim();
    if (!lowerQuery) {
        filteredCommands = [...commands];
        selectedIndex = -1;
        return;
    }

    filteredCommands = commands.filter(cmd => {
        const nameMatch = cmd.name.toLowerCase().includes(lowerQuery);
        const categoryMatch = cmd.category?.toLowerCase().includes(lowerQuery);
        const keywordMatch = cmd.keywords?.some(kw => kw.toLowerCase().includes(lowerQuery));
        return nameMatch || categoryMatch || keywordMatch;
    });
    selectedIndex = -1; // Reset selection on new filter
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
        icon.setAttribute('data-lucide', cmd.icon || 'zap'); // Default icon if none provided
        li.appendChild(icon);

        const nameSpan = document.createElement('span');
        nameSpan.className = 'item-name';
        // Basic highlighting (can be improved)
        const lowerQuery = ui.commandPaletteInput.value.toLowerCase().trim();
        if (lowerQuery) {
            const regex = new RegExp(`(${lowerQuery.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi');
            nameSpan.innerHTML = cmd.name.replace(regex, '<mark>$1</mark>');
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

    updateSelection(selectedIndex); // Highlight the initial selection (or none)

    // Render icons after adding elements to DOM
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
    if (selectedIndex >= 0 && selectedIndex < items.length) {
        items[selectedIndex].classList.remove('selected');
        items[selectedIndex].setAttribute('aria-selected', 'false');
    }

    selectedIndex = newIndex;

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
 * Executes the command at the specified index.
 * @param {number} index - The index of the command in the filtered list.
 */
function executeCommand(index) {
    if (index < 0 || index >= filteredCommands.length) return;

    const command = filteredCommands[index];
    console.log(`Executing command: ${command.name}`);
    try {
        command.action();
        // Optionally close palette unless the action is 'Close Palette' itself
        if (command.action !== closePalette) {
            closePalette();
        }
    } catch (error) {
        console.error(`Error executing command "${command.name}":`, error);
        // Maybe show an error message to the user
    }
}


/**
 * Handles keydown events for the command palette input and globally.
 * @param {KeyboardEvent} event - The keyboard event.
 */
function handleKeyDown(event) {
    // Global listener for Ctrl+K (or Cmd+K on Mac)
    if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
        event.preventDefault();
        if (isOpen) {
            closePalette();
        } else {
            openPalette();
        }
        return;
    }

    // Handle keys only when the palette is open
    if (!isOpen) return;

    switch (event.key) {
        case 'Escape':
            event.preventDefault();
            closePalette();
            break;
        case 'ArrowDown':
            event.preventDefault();
            if (filteredCommands.length > 0) {
                const nextIndex = (selectedIndex + 1) % filteredCommands.length;
                updateSelection(nextIndex);
            }
            break;
        case 'ArrowUp':
            event.preventDefault();
            if (filteredCommands.length > 0) {
                const prevIndex = (selectedIndex - 1 + filteredCommands.length) % filteredCommands.length;
                updateSelection(prevIndex);
            }
            break;
        case 'Enter':
            event.preventDefault();
            executeCommand(selectedIndex);
            break;
        case 'Tab':
            // Prevent tabbing out of the modal when it's open
            event.preventDefault();
            // Basic focus trapping (can be improved)
            if (event.shiftKey) {
                // Shift+Tab - potentially move focus backward, but for now just stay on input
                ui.commandPaletteInput.focus();
            } else {
                // Tab - potentially move focus forward, but for now just stay on input
                ui.commandPaletteInput.focus();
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

    document.addEventListener('keydown', handleKeyDown);
    ui.commandPaletteInput.addEventListener('input', handleInput);

    // Close palette if backdrop is clicked
    const backdrop = ui.commandPaletteModal.querySelector('.command-palette-backdrop');
    if (backdrop) {
        backdrop.addEventListener('click', closePalette);
    }

    // Ensure initial lucide render for search icon etc.
    if (typeof lucide !== 'undefined') {
        try {
            const wrapper = ui.commandPaletteModal.querySelector('.command-palette-input-wrapper');
            if (wrapper) lucide.createIcons({ nodes: [wrapper] });
        } catch (e) {
            console.error("Lucide error initializing command palette search icon:", e);
        }
    }

    console.log("Command Palette Initialized.");
}