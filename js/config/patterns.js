// File: code_llm/js/config/patterns.js - UPDATED

import { setState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
import { invalidatePresetSelection } from './settings.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import * as ui from '../uiElements.js'; // uiElements should now point to panel elements

export function handleAddCustomExclusion() {
    if (!ui.customExclusionInput) return;
    const pattern = ui.customExclusionInput.value.trim();
    if (!pattern) return;
    addCustomPattern(pattern, 'exclude');
    ui.customExclusionInput.value = ''; // Clear input field
}

export function handleAddCustomInclude() {
    if (!ui.customIncludeInput) return;
    const pattern = ui.customIncludeInput.value.trim();
    if (!pattern) return;
    addCustomPattern(pattern, 'include');
    ui.customIncludeInput.value = ''; // Clear input field
}

function addCustomPattern(pattern, type) {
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
    } else { // exclude
        patterns = getCustomExclusionPatterns();
        if (!patterns.includes(pattern)) {
            patterns.push(pattern);
            patterns.sort();
            setState({ customExclusionPatterns: patterns });
            changed = true;
        }
    }

    if (changed) {
        invalidatePresetSelection(); // Mark config as modified
        renderCustomPatterns();      // Re-render the pills in the panel
        reFilterCurrentTree();       // Update the file tree view
    } else {
        console.log(`Pattern "${pattern}" already exists in ${type} list.`);
        // Optional: Provide visual feedback that pattern already exists
    }
}

function removeCustomPattern(patternToRemove, type) {
    let patterns;
    if (type === 'include') {
        patterns = getCustomIncludePatterns().filter(p => p !== patternToRemove);
        setState({ customIncludePatterns: patterns });
    } else { // exclude
        patterns = getCustomExclusionPatterns().filter(p => p !== patternToRemove);
        setState({ customExclusionPatterns: patterns });
    }
    invalidatePresetSelection();
    renderCustomPatterns(); // Re-render without the removed pill
    reFilterCurrentTree();
}

// Renders pattern pills inside the Custom Patterns panel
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

    // Re-create icons within the specific panel context if possible
    const panel = ui.panelCustomPatterns;
    if (panel && typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({
                nodes: [panel], // Scope to the panel
                attrs: { 'stroke-width': 1.5 }
            });
        } catch (e) { console.error("Lucide error in patterns panel:", e) }
    }
}

// Helper to render list of pattern pills (no change needed here if uiElements are correct)
function renderPatternList(listDiv, patterns, type) {
    listDiv.innerHTML = ''; // Clear current list
    if (!Array.isArray(patterns) || patterns.length === 0) {
        // Optional: Show placeholder text
        // listDiv.innerHTML = `<p class="text-xs text-gray-500">No ${type} patterns added.</p>`;
        return;
    }
    patterns.forEach(pattern => {
        const itemDiv = document.createElement('div');
        // Use CSS classes defined in the main HTML's <style> block
        itemDiv.className = `pattern-pill ${type}`;

        const patternCode = document.createElement('span'); // Use span instead of code for flexibility
        patternCode.textContent = pattern;
        itemDiv.appendChild(patternCode);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.title = `Remove ${type}: ${pattern}`;
        removeBtn.className = 'remove-pattern-btn'; // CSS handles styling/color
        removeBtn.innerHTML = '<i data-lucide="x" class="w-3 h-3"></i>'; // Adjusted size maybe
        removeBtn.onclick = (e) => {
            e.stopPropagation(); // Prevent potential event bubbling issues
            removeCustomPattern(pattern, type);
        };
        itemDiv.appendChild(removeBtn);

        listDiv.appendChild(itemDiv);
    });
}