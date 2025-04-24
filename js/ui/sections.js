/* eslint-disable no-undef */
// File: code_llm/js/ui/sections.js

import * as ui from '../uiElements.js';

export function setupCollapsibleSections() {
    ui.togglePresetsBtn.addEventListener('click', () => toggleSection(ui.presetsContent, ui.togglePresetsBtn));
    ui.toggleCommonExclusionsBtn.addEventListener('click', () => toggleSection(ui.commonExclusionsContent, ui.toggleCommonExclusionsBtn));
    ui.toggleFilterPatternsBtn.addEventListener('click', () => toggleSection(ui.filterPatternsContent, ui.toggleFilterPatternsBtn));
    ui.toggleSizeFiltersBtn.addEventListener('click', () => toggleSection(ui.sizeFiltersContent, ui.toggleSizeFiltersBtn));
    ui.toggleExtensionFiltersBtn.addEventListener('click', () => toggleSection(ui.extensionFiltersContent, ui.toggleExtensionFiltersBtn));
    ui.toggleOutputOptionsBtn.addEventListener('click', () => toggleSection(ui.outputOptionsContent, ui.toggleOutputOptionsBtn));

    toggleSection(ui.presetsContent, ui.togglePresetsBtn, false);
    toggleSection(ui.commonExclusionsContent, ui.toggleCommonExclusionsBtn, false);
    toggleSection(ui.filterPatternsContent, ui.toggleFilterPatternsBtn, false);
    toggleSection(ui.sizeFiltersContent, ui.toggleSizeFiltersBtn, false);
    toggleSection(ui.extensionFiltersContent, ui.toggleExtensionFiltersBtn, true);
    toggleSection(ui.outputOptionsContent, ui.toggleOutputOptionsBtn, false);
}

export function toggleSection(contentElement, buttonElement, forceCollapse = null) {
    if (!contentElement || !buttonElement) return;
    const icon = buttonElement.querySelector('i[data-lucide]');
    const isCurrentlyCollapsed = contentElement.classList.contains('hidden');
    let collapse = forceCollapse ?? !isCurrentlyCollapsed;

    if (collapse) {
        contentElement.classList.add('hidden');
        buttonElement.classList.add('collapsed');
        if (icon) icon.setAttribute('data-lucide', 'chevron-right');
    } else {
        contentElement.classList.remove('hidden');
        buttonElement.classList.remove('collapsed');
        if (icon) icon.setAttribute('data-lucide', 'chevron-down');
    }
    if (typeof lucide !== 'undefined') lucide.createIcons();
}