// File: code_llm/js/config/patterns.js - UPDATED

import { setState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
import { invalidatePresetSelection } from './settings.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import * as ui from '../uiElements.js';

export function handleAddCustomExclusion() {
    if (!ui.customExclusionInput) return;
    const pattern = ui.customExclusionInput.value.trim();
    if (!pattern) return;
    addCustomPattern(pattern, 'exclude');
    ui.customExclusionInput.value = '';
}

export function handleAddCustomInclude() {
    if (!ui.customIncludeInput) return;
    const pattern = ui.customIncludeInput.value.trim();
    if (!pattern) return;
    addCustomPattern(pattern, 'include');
    ui.customIncludeInput.value = '';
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
}

function removeCustomPattern(patternToRemove, type) {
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

// Helper to render list of pattern pills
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
            e.stopPropagation(); // Prevent potential event bubbling issues
            removeCustomPattern(pattern, type);
        };
        itemDiv.appendChild(removeBtn);

        listDiv.appendChild(itemDiv);
    });
}