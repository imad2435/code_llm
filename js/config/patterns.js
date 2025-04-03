/* eslint-disable no-undef */
// File: code_llm/js/config/patterns.js
import { setState, getCustomExclusionPatterns, getCustomIncludePatterns } from '../state.js';
import { invalidatePresetSelection } from './settings.js';
import { reFilterCurrentTree } from '../core/filtering.js';
import * as ui from '../uiElements.js';

export function handleAddCustomExclusion() {
    const pattern = ui.customExclusionInput.value.trim();
    if (!pattern) return;
    addCustomPattern(pattern, 'exclude');
    ui.customExclusionInput.value = '';
}

export function handleAddCustomInclude() {
    const pattern = ui.customIncludeInput.value.trim();
    if (!pattern) return;
    addCustomPattern(pattern, 'include');
    ui.customIncludeInput.value = '';
}

function addCustomPattern(pattern, type) {
    let patterns;
    if (type === 'include') {
        patterns = getCustomIncludePatterns();
        if (!patterns.includes(pattern)) {
            patterns.push(pattern);
            patterns.sort();
            setState({ customIncludePatterns: patterns });
            renderCustomPatterns();
            reFilterCurrentTree();
        }
    } else {
        patterns = getCustomExclusionPatterns();
        if (!patterns.includes(pattern)) {
            patterns.push(pattern);
            patterns.sort();
            setState({ customExclusionPatterns: patterns });
            renderCustomPatterns();
            reFilterCurrentTree();
        }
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

export function renderCustomPatterns() {
    renderPatternList(ui.customExclusionsListDiv, getCustomExclusionPatterns(), 'exclude');
    renderPatternList(ui.customInclusionsListDiv, getCustomIncludePatterns(), 'include');
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

function renderPatternList(listDiv, patterns, type) {
    listDiv.innerHTML = '';
    patterns.forEach(pattern => {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'custom-pattern-item';

        const patternCode = document.createElement('code');
        patternCode.textContent = pattern;
        itemDiv.appendChild(patternCode);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.title = `Remove ${type}: ${pattern}`;
        removeBtn.className = `remove-pattern-btn ${type}`;
        removeBtn.innerHTML = '<i data-lucide="x-circle" class="w-4 h-4"></i>';
        removeBtn.onclick = () => removeCustomPattern(pattern, type);
        itemDiv.appendChild(removeBtn);

        listDiv.appendChild(itemDiv);
    });
}