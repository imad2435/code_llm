// File: code_llm/js/config/patterns.js

import { setState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
import { invalidatePresetSelection } from './settings.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import { playSound } from '../core/audioManager.js';
import * as ui from '../uiElements.js';


/**
 * Handles adding a custom exclusion pattern from the input field.
 * @returns {void}
 */
export function handleAddCustomExclusion() {
    if (!ui.customExclusionInput) return;
    const pattern = ui.customExclusionInput.value.trim();
    if (!pattern) return;
    if (addCustomPattern(pattern, 'exclude')) playSound('pattern_add', 0.6);
    ui.customExclusionInput.value = '';
}

/**
 * Handles adding a custom inclusion pattern from the input field.
 * @returns {void}
 */
export function handleAddCustomInclude() {
    if (!ui.customIncludeInput) return;
    const pattern = ui.customIncludeInput.value.trim();
    if (!pattern) return;
    if (addCustomPattern(pattern, 'include')) playSound('pattern_add', 0.6);
    ui.customIncludeInput.value = '';
}

/**
 * Adds a custom pattern to either the inclusion or exclusion list in the state.
 * Updates the UI and triggers a tree re-filter if the pattern was added.
 * @param {string} pattern - The pattern string to add.
 * @param {'include' | 'exclude'} type - The type of pattern to add.
 * @returns {boolean} True if the pattern was added, false otherwise.
 */
export function addCustomPattern(pattern, type) {
    let patterns;
    let changed = false;
    if (type === 'include') {
        patterns = getCustomIncludePatterns();
        if (!patterns.includes(pattern)) {
            patterns.push(pattern);
            patterns.sort();
            setState({ customIncludePatterns: patterns });
            changed = true;
        }
    } else {
        patterns = getCustomExclusionPatterns();
        if (!patterns.includes(pattern)) {
            patterns.push(pattern);
            patterns.sort();
            setState({ customExclusionPatterns: patterns });
            changed = true;
        }
    }

    if (changed) {
        invalidatePresetSelection();
        renderCustomPatterns();
        reFilterCurrentTree();
    } else {
        console.log(`Pattern "${pattern}" already exists in ${type} list.`);
        // Optional: Provide visual feedback that pattern already exists
    }
    return changed;
}

/**
 * Removes a specified custom pattern from the state and updates the UI.
 * @param {string} patternToRemove - The pattern string to remove.
 * @param {'include' | 'exclude'} type - The type of pattern to remove.
 * @returns {void}
 */
function removeCustomPattern(patternToRemove, type) {
    playSound('click_subtle', 0.5);
    let patterns;
    if (type === 'include') {
        patterns = getCustomIncludePatterns().filter(p => p !== patternToRemove);
        setState({ customIncludePatterns: patterns });
    } else {
        patterns = getCustomExclusionPatterns().filter(p => p !== patternToRemove);
        setState({ customExclusionPatterns: patterns });
    }
    invalidatePresetSelection();
    renderCustomPatterns();
    reFilterCurrentTree();
}

/**
 * Renders the current custom inclusion and exclusion patterns as pills in their respective UI containers.
 * @returns {void}
 */
export function renderCustomPatterns() {
    const exclusionListDiv = ui.customExclusionsListDiv;
    const inclusionListDiv = ui.customInclusionsListDiv;

    if (exclusionListDiv) {
        renderPatternList(exclusionListDiv, getCustomExclusionPatterns(), 'exclude');
    } else {
        console.warn("Exclusion list container not found for rendering patterns.");
    }

    if (inclusionListDiv) {
        renderPatternList(inclusionListDiv, getCustomIncludePatterns(), 'include');
    } else {
        console.warn("Inclusion list container not found for rendering patterns.");
    }

    const panel = ui.panelCustomPatterns;
    if (panel && typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({
                nodes: [panel],
                attrs: { 'stroke-width': 1.5 }
            });
        } catch (e) { console.error("Lucide error in patterns panel:", e) }
    }
}

/**
 * Renders a list of pattern pills into a specified container div.
 * @param {HTMLElement} listDiv - The container element to render into.
 * @param {string[]} patterns - An array of pattern strings.
 * @param {'include' | 'exclude'} type - The type of patterns being rendered.
 * @returns {void}
 */
function renderPatternList(listDiv, patterns, type) {
    listDiv.innerHTML = '';
    if (!Array.isArray(patterns) || patterns.length === 0) {
        // Optional: Show placeholder text
        // listDiv.innerHTML = `<p class="text-xs text-gray-500">No ${type} patterns added.</p>`;
        return;
    }
    patterns.forEach(pattern => {
        const itemDiv = document.createElement('div');
        itemDiv.className = `pattern-pill ${type}`;

        const patternCode = document.createElement('span');
        patternCode.textContent = pattern;
        itemDiv.appendChild(patternCode);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.title = `Remove ${type}: ${pattern}`;
        removeBtn.className = 'remove-pattern-btn';
        removeBtn.innerHTML = '<i data-lucide="x" class="w-3 h-3"></i>';
        removeBtn.onclick = (e) => {
            e.stopPropagation();
            removeCustomPattern(pattern, type);
        };
        itemDiv.appendChild(removeBtn);

        listDiv.appendChild(itemDiv);
    });
}