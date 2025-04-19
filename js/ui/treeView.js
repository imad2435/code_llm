// File: code_llm/js/ui/treeView.js

import * as ui from '../uiElements.js';
import { formatBytes, getIconForFile, sortContents, matchesPattern as utilMatchesPattern } from '../utils.js';
import { showElement, hideElement, showTemporaryFeedback } from './helpers.js';
import { getState } from '../state.js';
import { getCurrentDefaultExtensions } from '../config/defaultExtensions.js';
import { updateVisualization } from './visualizer.js';

let currentExtensionData = {};

function matchesPattern(path, pattern) {
    return utilMatchesPattern(path, pattern);
}

/**
 * Updates the visual and ARIA state (icon, classes, aria-checked) of an extension card.
 * @param {string} extension - The file extension.
 */
function updateExtensionCardState(extension) {
    const data = currentExtensionData[extension];
    if (!data || !data.cardElement) return;

    const card = data.cardElement;
    const iconEl = card.querySelector('.state-icon');
    if (!iconEl) return;

    const enabledFileCheckboxes = data.fileCheckboxes.filter(cb => !cb.disabled);
    let isChecked = false; let isIndeterminate = false;
    let ariaCheckedState = 'false';

    if (enabledFileCheckboxes.length > 0) {
        const checkedCount = enabledFileCheckboxes.filter(cb => cb.checked && !cb.indeterminate).length;
        const indeterminateCount = enabledFileCheckboxes.filter(cb => cb.indeterminate).length;
        if (indeterminateCount > 0) {
            isIndeterminate = true;
            ariaCheckedState = 'mixed';
        } else if (checkedCount === 0) {
            isChecked = false;
            ariaCheckedState = 'false';
        } else if (checkedCount === enabledFileCheckboxes.length) {
            isChecked = true;
            ariaCheckedState = 'true';
        } else {
            isIndeterminate = true;
            ariaCheckedState = 'mixed';
        }
        card.classList.remove('disabled');
        card.setAttribute('aria-disabled', 'false');
    } else {
        isChecked = false;
        isIndeterminate = false;
        ariaCheckedState = 'false';
        card.classList.add('disabled');
        card.setAttribute('aria-disabled', 'true');
    }

    let newIcon = 'square';
    card.classList.remove('active', 'indeterminate');
    card.setAttribute('aria-checked', ariaCheckedState);

    if (isIndeterminate) { newIcon = 'minus-square'; card.classList.add('indeterminate'); }
    else if (isChecked) { newIcon = 'check-square'; card.classList.add('active'); }

    if (iconEl.getAttribute('data-lucide') !== newIcon) {
        iconEl.setAttribute('data-lucide', newIcon);
        if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [iconEl], attrs: { 'stroke-width': 2 } }); } catch (e) { console.error("Lucide error updating card icon:", e); } }
    }
}

/**
 * Helper to update an extension card based on a file name change.
 * @param {string} filename - The name of the file that changed state.
 */
function updateExtensionCardStateFromData(filename) {
    const nameParts = filename.split('.');
    const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '[no extension]';
    updateExtensionCardState(extension);
}

/**
 * Helper to update all extension cards.
 */
function updateAllExtensionCardStates() {
    Object.keys(currentExtensionData).forEach(updateExtensionCardState);
}

/**
 * Recursively updates the checked/indeterminate state of parent directory checkboxes.
 * @param {HTMLInputElement} childCheckbox - The checkbox that triggered the update.
 */
function updateParentCheckboxState(childCheckbox) {
    if (!childCheckbox) return;
    const li = childCheckbox.closest('li'); if (!li) return;
    const parentUl = li.parentElement; if (!parentUl?.classList.contains('tree-folder-ul')) return;
    const parentLi = parentUl.closest('li.directory-node'); if (!parentLi) return;
    const parentCheckbox = parentLi.querySelector(':scope > input.directory-checkbox'); if (!parentCheckbox || parentCheckbox.disabled) return;
    const siblingCheckboxes = Array.from(parentUl.querySelectorAll(':scope > li > input[type="checkbox"]:not(:disabled)'));
    if (siblingCheckboxes.length === 0) { const stateChanged = parentCheckbox.checked !== false || parentCheckbox.indeterminate !== false; parentCheckbox.checked = false; parentCheckbox.indeterminate = false; if (stateChanged) { updateParentCheckboxState(parentCheckbox); } return; }
    const checkedCount = siblingCheckboxes.filter(cb => cb.checked && !cb.indeterminate).length; const indeterminateCount = siblingCheckboxes.filter(cb => cb.indeterminate).length; const totalEnabledCount = siblingCheckboxes.length;
    let newCheckedState = false; let newIndeterminateState = false;
    if (indeterminateCount > 0) { newIndeterminateState = true; }
    else if (checkedCount === 0) { newCheckedState = false; }
    else if (checkedCount === totalEnabledCount) { newCheckedState = true; }
    else { newIndeterminateState = true; }
    if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) { parentCheckbox.checked = newCheckedState; parentCheckbox.indeterminate = newIndeterminateState; updateParentCheckboxState(parentCheckbox); }
}

/**
 * Builds the hierarchical structure and calculates directory counts.
 * @param {Array} flatTree - The list of all file/folder items from state.
 * @returns {{structure: object, counts: object}} - Nested structure and path-based counts.
 */
function buildStructureAndCounts(flatTree) {
    const structure = {}; const counts = {}; const { showExcludedFiles } = getState();
    flatTree.forEach(item => { if (!item || !item.path) return; const pathParts = item.path.split('/').filter(Boolean); let currentPath = ''; for (let i = 0; i < pathParts.length - 1; i++) { currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i]; if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0 }; } if (pathParts.length > 0 && counts[""] === undefined) counts[""] = { files: 0, totalSize: 0 }; });
    flatTree.forEach(item => { if (!item || !item.path) return; if (!showExcludedFiles && item.isExcluded) return; const pathParts = item.path.split('/').filter(Boolean); let currentLevel = structure; let currentPath = ''; pathParts.forEach((part, index) => { const isLastPart = index === pathParts.length - 1; currentPath = currentPath ? `${currentPath}/${part}` : part; if (isLastPart) { currentLevel[part] = item; if (item.type === 'blob' && !item.isExcluded) { const parentPath = pathParts.slice(0, -1).join('/'); const targetCountPath = (parentPath === "" && pathParts.length === 1) ? "" : parentPath; if (counts[targetCountPath] !== undefined) { counts[targetCountPath].files += 1; counts[targetCountPath].totalSize += (item.size || 0); } else { console.warn(`Count object missing for parent path: '${targetCountPath}' while processing file: ${item.path}`); } } } else { if (!currentLevel[part] || typeof currentLevel[part] !== 'object' || currentLevel[part].type === 'blob') { const dirItem = flatTree.find(f => f?.path === currentPath && f.type !== 'blob'); currentLevel[part] = dirItem || {}; } if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0 }; currentLevel = currentLevel[part]; } }); });
    const sortedPaths = Object.keys(counts).sort((a, b) => (b.split('/')?.length ?? 0) - (a.split('/')?.length ?? 0));
    sortedPaths.forEach(path => { if (path === "") return; const parts = path.split('/'); if (parts.length > 0) { const parentPath = parts.slice(0, -1).join('/'); if (counts[parentPath] !== undefined) { counts[parentPath].files += counts[path].files; counts[parentPath].totalSize += counts[path].totalSize; } else { console.warn(`Parent count object missing for '${parentPath}' while aggregating from '${path}'`); } } });
    return { structure, counts };
}

/**
 * Renders the directory tree structure into the specified container.
 * @param {Array} tree - The processed tree data.
 * @param {HTMLElement} container - The container element for the tree.
 * @param {HTMLElement} extContainer - The container element for extension filters.
 * @param {object|null} preservedState - Optional state object with expansionState and checkboxState maps.
 */
function renderDirectoryStructureInternal(tree, container, extContainer, preservedState = null) {
    tree = Array.isArray(tree) ? tree : [];
    container.innerHTML = ''; extContainer.innerHTML = ''; currentExtensionData = {};
    const expansionStateMap = preservedState?.expansionState || new Map();
    const checkboxStateMap = preservedState?.checkboxState || new Map();
    if (tree.length === 0) { const { currentRawTree } = getState(); const message = currentRawTree?.length > 0 ? 'No files remaining after filtering.' : 'Load a project to see the file tree.'; container.innerHTML = `<p class="text-sm text-center text-gray-500 p-4">${message}</p>`; extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No extensions found.</p>'; return; }
    const rootUl = document.createElement('ul'); rootUl.className = 'list-none p-0 m-0'; container.appendChild(rootUl);
    const { structure: directoryStructure, counts: dirCounts } = buildStructureAndCounts(tree); const { showExcludedFiles } = getState();

    function createTreeNode(name, item, parentUl, currentPath = '', level = 0) {
        const li = document.createElement('li'); const isDirectory = (typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob')); const fullPath = currentPath ? `${currentPath}/${name}` : name;
        if (isDirectory) { li.dataset.fullPath = fullPath; } li.className = 'py-0.5 relative';
        if (isDirectory) { createDirectoryNode(li, name, item, parentUl, fullPath, level, dirCounts, expansionStateMap, checkboxStateMap); }
        else if (item?.type === 'blob') { createFileNode(li, name, item, level, checkboxStateMap); }
        else { console.warn(`Skipping invalid item: ${name}`); return; }
        if (item?.isExcluded) { li.classList.add('excluded-node'); li.querySelectorAll('input, button').forEach(el => el.disabled = true); if (item.exclusionReason && showExcludedFiles) { li.title = `Excluded by: ${item.exclusionReason}`; } } else { li.removeAttribute('title'); }
        parentUl.appendChild(li);
    }
    function createDirectoryNode(li, name, item, parentUl, fullPath, level, dirCounts, expansionStateMap, checkboxStateMap) {
        const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0 }; const isEffectivelyEmpty = dirInfo.files === 0; const childrenInStructure = typeof item === 'object' && Object.keys(item).filter(k => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(k)).length > 0; const hasVisibleChildren = childrenInStructure || (showExcludedFiles && item?.isExcluded && childrenInStructure);
        li.classList.add('directory-node');
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.className = 'mr-1.5 directory-checkbox align-middle apex-checkbox'; const preservedCbState = checkboxStateMap.get(fullPath); if (preservedCbState) { checkbox.checked = preservedCbState.checked; checkbox.indeterminate = preservedCbState.indeterminate; } else { checkbox.checked = false; checkbox.indeterminate = false; } checkbox.disabled = item?.isExcluded || dirInfo.files === 0; li.appendChild(checkbox);
        let collapseButton; let ul;
        if (hasVisibleChildren) { collapseButton = createCollapseButton(); li.appendChild(collapseButton); ul = document.createElement('ul'); ul.className = 'list-none m-0 pl-5 mt-1 border-l border-gray-700 tree-folder-ul'; } else { li.insertAdjacentHTML('beforeend', '<span class="inline-block w-5 mr-1"></span>'); }
        appendIcon(li, 'folder', item?.isExcluded ? 'text-gray-500' : 'text-blue-400'); const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'font-medium text-sm text-gray-200 align-middle cursor-default'; li.appendChild(nameSpan); if (!isEffectivelyEmpty) { const countSpan = document.createElement('span'); countSpan.textContent = ` (${dirInfo.files}, ${formatBytes(dirInfo.totalSize)})`; countSpan.className = 'text-xs text-gray-500 align-middle ml-1'; li.appendChild(countSpan); }
        if (hasVisibleChildren && ul) {
            li.appendChild(ul); const children = Object.entries(item).filter(([key, _]) => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(key)); children.sort(([nameA, itemA], [nameB, itemB]) => { const isDirA = typeof itemA === 'object' && !itemA?.type; const isDirB = typeof itemB === 'object' && !itemB?.type; if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); });
            children.forEach(([childName, childItem]) => createTreeNode(childName, childItem, ul, fullPath, level + 1)); addDirectoryCheckboxListener(checkbox, li);
            if (collapseButton) {
                const isPreservedExpanded = expansionStateMap.get(fullPath);
                let startExpanded = false;
                if (isPreservedExpanded === true) { startExpanded = true; }
                else if (isPreservedExpanded === false) { startExpanded = false; }
                else { startExpanded = (level < 1); }
                ul.classList.toggle('hidden', !startExpanded);
                collapseButton.setAttribute('aria-expanded', startExpanded ? 'true' : 'false');
                updateCollapseIcon(collapseButton, !startExpanded);
                addCollapseButtonListener(collapseButton, ul);
            }
            if (!preservedCbState && !checkbox.disabled) { setTimeout(() => updateParentCheckboxState(checkbox), 0); }
        } else { checkbox.checked = false; checkbox.indeterminate = false; checkbox.disabled = true; }
    }
    function createFileNode(li, name, item, level, checkboxStateMap) {
        const isNodeExcluded = item?.isExcluded || false; li.classList.add('file-node');
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.className = 'mr-1.5 file-checkbox align-middle apex-checkbox'; const cleanPath = (item.path || '').replace(/\\/g, '/').replace(/^\//, ''); checkbox.value = JSON.stringify({ path: cleanPath, urlType: item.urlType, url: item.url, size: item.size });
        const indexOnlyControl = document.createElement('span'); indexOnlyControl.className = 'index-only-control ml-2 inline-flex items-center'; const indexOnlyCheckbox = document.createElement('input'); indexOnlyCheckbox.className = 'index-only-checkbox align-middle apex-checkbox';
        const preservedCbState = checkboxStateMap.get(cleanPath);
        if (preservedCbState) { checkbox.checked = preservedCbState.checked; indexOnlyCheckbox.checked = preservedCbState.indexOnly || false; }
        else { const defaultExts = getCurrentDefaultExtensions(); const nameLower = name.toLowerCase(); const parts = nameLower.split('.'); let extOrName = ''; if (nameLower === 'dockerfile') { extOrName = 'dockerfile'; } else if (parts.length > 1) { extOrName = '.' + parts.pop(); } checkbox.checked = !isNodeExcluded && defaultExts.includes(extOrName); indexOnlyCheckbox.checked = false; }
        checkbox.disabled = isNodeExcluded; li.appendChild(checkbox);
        li.insertAdjacentHTML('beforeend', '<span class="inline-block w-5 mr-1"></span>'); const iconName = getIconForFile(name); appendIcon(li, iconName, isNodeExcluded ? 'text-gray-600' : 'text-sky-400');
        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'text-sm text-gray-300 align-middle cursor-default'; li.appendChild(nameSpan);
        const sizeSpan = document.createElement('span'); sizeSpan.textContent = formatBytes(item.size); sizeSpan.className = 'text-xs text-gray-500 align-middle ml-2'; li.appendChild(sizeSpan);
        indexOnlyCheckbox.type = 'checkbox'; const uniqueId = `index-only-${cleanPath.replace(/[^a-zA-Z0-9_-]/g, '-')}`; indexOnlyCheckbox.id = uniqueId; indexOnlyCheckbox.disabled = !checkbox.checked || isNodeExcluded; indexOnlyControl.appendChild(indexOnlyCheckbox);
        const indexOnlyLabel = document.createElement('label'); indexOnlyLabel.htmlFor = uniqueId; indexOnlyLabel.textContent = 'Index Only'; indexOnlyLabel.className = 'ml-1 text-xs text-teal-400 align-middle cursor-pointer'; indexOnlyControl.appendChild(indexOnlyLabel); li.appendChild(indexOnlyControl);
        const updateVisualState = () => { li.classList.toggle('file-selected', checkbox.checked && !isNodeExcluded); indexOnlyCheckbox.disabled = isNodeExcluded || !checkbox.checked; if (indexOnlyCheckbox.disabled) indexOnlyCheckbox.checked = false; }; updateVisualState();
        checkbox.addEventListener('change', function (event) { if (this.disabled) return; updateVisualState(); updateParentCheckboxState(this); updateExtensionCardStateFromData(name); });
        if (!preservedCbState && checkbox.checked && !isNodeExcluded) { setTimeout(() => { updateParentCheckboxState(checkbox); updateExtensionCardStateFromData(name); }, 0); }
        if (!isNodeExcluded) { const extParts = name.split('.'); const extension = extParts.length > 1 ? extParts.pop().toLowerCase() : '[no extension]'; if (!currentExtensionData[extension]) { currentExtensionData[extension] = { count: 0, checkbox: null, fileCheckboxes: [] }; } currentExtensionData[extension].count++; currentExtensionData[extension].fileCheckboxes.push(checkbox); }
    }
    function createCollapseButton() {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'mr-1 p-0 text-gray-500 hover:text-gray-300 focus:outline-none align-middle tree-collapse-btn bg-transparent border-none cursor-pointer';
        button.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>';
        button.setAttribute('aria-expanded', 'true');
        return button;
    }
    function appendIcon(element, iconName, colorClass = '') { const icon = document.createElement('i'); icon.setAttribute('data-lucide', iconName); icon.className = `inline-block w-4 h-4 mr-1.5 align-middle ${colorClass}`; element.appendChild(icon); }
    function updateCollapseIcon(button, isHidden) {
        const icon = button.querySelector('[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down');
        button.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
    }
    function addDirectoryCheckboxListener(checkbox, li) {
        checkbox.addEventListener('change', function (event) {
            if (event.isTrigger || this.disabled) { return; }
            const isChecked = this.checked; const descendantCheckboxes = li.querySelectorAll(':scope > ul input[type="checkbox"]:not(:disabled)');
            descendantCheckboxes.forEach(descendantBox => { if (descendantBox.checked !== isChecked || descendantBox.indeterminate) { descendantBox.checked = isChecked; descendantBox.indeterminate = false; const changeEvent = new Event('change', { bubbles: true }); changeEvent.isTrigger = true; descendantBox.dispatchEvent(changeEvent); } });
            updateParentCheckboxState(this); updateAllExtensionCardStates();
        });
    }
    function addCollapseButtonListener(collapseButton, ul) {
        collapseButton.addEventListener('click', function () {
            const isHidden = ul.classList.toggle('hidden');
            updateCollapseIcon(this, isHidden);
            if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [this], attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide error on collapse:", e) } }
        });
    }

    function createExtensionFilters(extensionData, extContainer) {
        extContainer.innerHTML = '';
        const sortedExtensions = Object.entries(extensionData).filter(([ext, data]) => data.count > 0).sort(([extA, dataA], [extB, dataB]) => { const diff = dataB.count - dataA.count; return diff !== 0 ? diff : extA.localeCompare(extB); });
        if (sortedExtensions.length === 0) { extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No selectable extensions found.</p>'; return; }
        const gridDiv = document.createElement('div'); gridDiv.className = 'extension-grid'; extContainer.appendChild(gridDiv);
        sortedExtensions.forEach(([extension, data]) => {
            const cardDiv = document.createElement('div'); cardDiv.className = 'extension-card'; cardDiv.dataset.extension = extension; cardDiv.role = 'checkbox'; cardDiv.tabIndex = 0; cardDiv.title = `Toggle selection for ${extension} files`; cardDiv.setAttribute('aria-checked', 'false'); // Initialize ARIA checked state
            const stateIconEl = document.createElement('i'); stateIconEl.className = 'state-icon'; stateIconEl.setAttribute('data-lucide', 'square'); cardDiv.appendChild(stateIconEl);
            const fileTypeIconName = getIconForFile(`file.${extension === '[no extension]' ? 'txt' : extension.replace('.', '')}`); const fileTypeIconEl = document.createElement('i'); fileTypeIconEl.className = 'file-type-icon'; fileTypeIconEl.setAttribute('data-lucide', fileTypeIconName); cardDiv.appendChild(fileTypeIconEl);
            const nameSpan = document.createElement('span'); nameSpan.className = 'ext-name'; nameSpan.textContent = extension; if (extension.length > 10) { nameSpan.classList.add('long-extension-name'); }
            nameSpan.id = `ext-name-${extension.replace(/[^a-zA-Z0-9]/g, '-')}`;
            cardDiv.setAttribute('aria-labelledby', nameSpan.id);
            cardDiv.appendChild(nameSpan);
            const countSpan = document.createElement('span'); countSpan.className = 'ext-count'; countSpan.textContent = `(${data.count})`; cardDiv.appendChild(countSpan);
            data.cardElement = cardDiv;
            cardDiv.addEventListener('click', function () { if (this.classList.contains('disabled')) return; const currentStateIsChecked = this.getAttribute('aria-checked') === 'true'; const nextCheckedState = !currentStateIsChecked; data.fileCheckboxes.forEach(fileCheckbox => { if (!fileCheckbox.disabled) { if (fileCheckbox.checked !== nextCheckedState || fileCheckbox.indeterminate) { fileCheckbox.checked = nextCheckedState; fileCheckbox.indeterminate = false; const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; fileCheckbox.dispatchEvent(ev); } } }); updateExtensionCardState(extension); });
            cardDiv.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cardDiv.click(); } });
            gridDiv.appendChild(cardDiv); updateExtensionCardState(extension);
        });
    }

    const rootEntries = Object.entries(directoryStructure).sort(([nameA, itemA], [nameB, itemB]) => { const isDirA = typeof itemA === 'object' && !itemA?.type; const isDirB = typeof itemB === 'object' && !itemB?.type; if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); });
    rootEntries.forEach(([name, item]) => createTreeNode(name, item, rootUl, '', 0));
    createExtensionFilters(currentExtensionData, extContainer);
    if (typeof lucide !== 'undefined') { try { const nodes = [container, extContainer].filter(el => el.hasChildNodes()); lucide.createIcons({ nodes, attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide error during final tree render:", e) } }
}

/**
 * Captures the current expansion and checkbox state of the rendered tree.
 * @returns {object} Object containing expansionState (Map) and checkboxState (Map).
 */
export function captureTreeState() {
    const expansionState = new Map(); const checkboxState = new Map();
    if (ui.directoryStructureDiv) {
        ui.directoryStructureDiv.querySelectorAll('li.directory-node').forEach(dirLi => {
            const path = dirLi.dataset.fullPath; if (path) {
                const collapseButton = dirLi.querySelector(':scope > button.tree-collapse-btn'); const isExpanded = collapseButton ? collapseButton.getAttribute('aria-expanded') === 'true' : true; // Default to expanded if no button? Or check ul? Safer to check button.
                const ul = dirLi.querySelector(':scope > ul.tree-folder-ul');
                const actualIsExpanded = ul ? !ul.classList.contains('hidden') : (collapseButton ? isExpanded : true);
                expansionState.set(path, actualIsExpanded);
            } else { console.warn("Missing path on dir node", dirLi); }
        });
        ui.directoryStructureDiv.querySelectorAll('li > input[type="checkbox"]').forEach(cb => { const li = cb.closest('li'); let key = null; let state = { checked: cb.checked, indeterminate: cb.indeterminate }; if (li.classList.contains('file-node')) { try { const d = JSON.parse(cb.value); key = d.path; const idxCb = li.querySelector('.index-only-checkbox'); state.indexOnly = idxCb ? idxCb.checked : false; } catch (e) { console.warn("Error parsing file cb value", e); } } else if (li.classList.contains('directory-node')) { key = li.dataset.fullPath; } if (key) { checkboxState.set(key, state); } else if (!li.classList.contains('excluded-node')) { console.warn("Cannot find key for cb state", cb); } });
    } return { expansionState, checkboxState };
}

/**
 * Displays the filtered tree structure in the UI.
 * @param {Array} processedTree - The tree data processed by the filtering logic.
 * @param {object|null} [preservedState=null] - Optional state captured before filtering.
 */
export function displayFilteredTree(processedTree, preservedState = null) {
    const treeContainer = ui.directoryStructureDiv; const extContainer = ui.extensionFiltersContent;
    if (!treeContainer || !extContainer) { console.error("Missing containers"); return; }
    treeContainer.innerHTML = ''; extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">Processing...</p>';
    const { showExcludedFiles, currentRawTree } = getState(); const hasFiles = currentRawTree?.length > 0;
    const validProcessedTree = Array.isArray(processedTree) ? processedTree : []; const displayTree = showExcludedFiles ? validProcessedTree : validProcessedTree.filter(item => !item?.isExcluded);
    // if (preservedState) { console.log("[TreeView] Using preserved state"); }
    if (!Array.isArray(displayTree) || displayTree.length === 0) { const msg = hasFiles ? 'No files remaining.' : 'No files loaded.'; treeContainer.innerHTML = `<p class="text-sm text-center p-4">${msg}</p>`; extContainer.innerHTML = '<p class="text-sm p-1">No extensions found.</p>'; hideElement(ui.generateTextButton); hideElement(ui.treeControlsDiv); }
    else { displayTree.sort(sortContents); renderDirectoryStructureInternal(displayTree, treeContainer, extContainer, preservedState); showElement(ui.generateTextButton, 'flex'); showElement(ui.treeControlsDiv); }
    const panelBtns = [ui.commonExclusionsBtn, ui.customPatternsBtn, ui.sizeFiltersBtn, ui.outputOptionsBtn, ui.extensionFiltersBtn, ui.presetsConfigBtn, ui.defaultSelectionBtn];
    panelBtns.forEach(btn => { if (btn) { if (hasFiles) showElement(btn, 'inline-flex'); else hideElement(btn); } });
    if (ui.resetSettingsBtn) showElement(ui.resetSettingsBtn, 'inline-flex');
    if (typeof lucide !== 'undefined' && ui.appContainer) { try { lucide.createIcons({ nodes: [ui.appContainer], attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide final render error:", e) } }
}

/**
 * Updates the checked and indexOnly state of file checkboxes programmatically based on optimizer results.
 * Only modifies files explicitly targeted by the optimizer. Adds a marker for optimizer changes.
 * @param {Set<string>} filesToIncludePaths - Set of paths for files to be fully included.
 * @param {Set<string>} filesToIndexOnlyPaths - Set of paths for files to be marked as index only.
 */
export function updateFileSelectionState(filesToIncludePaths, filesToIndexOnlyPaths) {
    if (!ui.directoryStructureDiv) return;
    console.log(`Updating tree state based on optimizer: Include ${filesToIncludePaths.size}, IndexOnly ${filesToIndexOnlyPaths.size}`);

    const involvedPaths = new Set([...filesToIncludePaths, ...filesToIndexOnlyPaths]);
    const relevantCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)');
    let changed = false;

    relevantCheckboxes.forEach(cb => {
        try {
            const fileData = JSON.parse(cb.value);
            const path = fileData.path;
            const li = cb.closest('li.file-node');
            const indexOnlyCb = li?.querySelector('.index-only-checkbox');

            if (!path || !indexOnlyCb || !li) return;

            // --- Only modify if this path was part of the optimizer's decision ---
            if (involvedPaths.has(path)) {
                let targetChecked = false;
                let targetIndexOnly = false;
                let markedByOptimizer = false;

                if (filesToIncludePaths.has(path)) {
                    targetChecked = true;
                    targetIndexOnly = false;
                } else if (filesToIndexOnlyPaths.has(path)) {
                    targetChecked = true;
                    targetIndexOnly = true;
                    markedByOptimizer = true;
                }
                // No else needed, default is false/false if only in involvedPaths but not include/indexOnly (shouldn't happen with current optimizer logic)

                if (cb.checked !== targetChecked || indexOnlyCb.checked !== targetIndexOnly) {
                    cb.checked = targetChecked;
                    indexOnlyCb.checked = targetIndexOnly;
                    indexOnlyCb.disabled = !targetChecked;
                    li.classList.toggle('file-selected', targetChecked);

                    if (markedByOptimizer) {
                        li.dataset.optimizerIndexed = 'true';
                    } else {
                        delete li.dataset.optimizerIndexed;
                    }

                    updateParentCheckboxState(cb);
                    changed = true;
                }
            }

        } catch (e) {
            console.error("Error updating checkbox state:", e, cb.value);
        }
    });

    if (changed) {
        updateAllExtensionCardStates();
        console.log("Tree state update complete.");
    } else {
        console.log("No tree state changes needed based on optimizer results.");
    }
}

/**
 * Reverts the 'Index Only' status ONLY for files that were marked by the size optimizer.
 * It looks for the `data-optimizer-indexed` attribute.
 */
export function revertIndexOnlyForSelected() {
    if (!ui.directoryStructureDiv) return;
    console.log("Reverting Optimizer-set 'Index Only' status...");

    const optimizerIndexedItems = ui.directoryStructureDiv.querySelectorAll('li.file-node[data-optimizer-indexed="true"]:not(.excluded-node)');
    let changed = false;
    let revertedCount = 0;

    optimizerIndexedItems.forEach(li => {
        const mainCb = li.querySelector(':scope > input.file-checkbox');
        const indexOnlyCb = li.querySelector(':scope .index-only-checkbox');

        if (mainCb && !mainCb.disabled && mainCb.checked && indexOnlyCb && indexOnlyCb.checked) {
            indexOnlyCb.checked = false;
            delete li.dataset.optimizerIndexed;
            changed = true;
            revertedCount++;
            try { console.log(`Reverted Optimizer Index Only for: ${JSON.parse(mainCb.value).path}`); } catch (e) { }
        } else if (mainCb && !mainCb.disabled && !mainCb.checked && indexOnlyCb) {
            delete li.dataset.optimizerIndexed;
        }
    });

    if (changed) {
        // Parent/extension state should not change, as main checked state remains true.
        console.log(`Index Only revert complete. Reverted ${revertedCount} file(s).`);
        if (ui.revertIndexOnlyBtn) showTemporaryFeedback(ui.revertIndexOnlyBtn, `<i data-lucide="check"></i> Reverted ${revertedCount}!`, 1500);
    } else {
        console.log("No files marked by optimizer found with 'Index Only' checked.");
        if (ui.revertIndexOnlyBtn) showTemporaryFeedback(ui.revertIndexOnlyBtn, 'Nothing to revert', 1500);
    }
}

/**
 * Retrieves data for currently selected files in the tree view.
 * @returns {Array<object>} An array of file data objects.
 */
export function getSelectedFiles() {
    if (!ui.directoryStructureDiv) return [];
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:checked');
    return Array.from(checkboxes).map(checkbox => { try { const d = JSON.parse(checkbox.value); const li = checkbox.closest('li.file-node'); const idxCb = li?.querySelector('.index-only-checkbox'); d.indexOnly = idxCb ? idxCb.checked : false; return d; } catch (e) { console.error("Error parsing cb value", e); return null; } }).filter(Boolean);
}

/**
 * Expands or collapses all folders in the tree view.
 * @param {boolean} expand - True to expand, false to collapse.
 */
export function toggleAllFolders(expand) {
    if (!ui.directoryStructureDiv) return;
    const uls = ui.directoryStructureDiv.querySelectorAll('li.directory-node:not(.excluded-node) > ul.tree-folder-ul'); const btns = ui.directoryStructureDiv.querySelectorAll('li.directory-node:not(.excluded-node) > button.tree-collapse-btn');
    function _updIcon(btn, hidden) { const icon = btn.querySelector('[data-lucide]'); if (icon) icon.setAttribute('data-lucide', hidden ? 'chevron-right' : 'chevron-down'); btn.setAttribute('aria-expanded', hidden ? 'false' : 'true'); }
    uls.forEach(ul => ul.classList.toggle('hidden', !expand)); btns.forEach(btn => _updIcon(btn, !expand));
    if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: Array.from(btns), attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide toggle error:", e) } }
}

/**
 * Selects or deselects all eligible files and folders in the tree view.
 * @param {boolean} select - True to select all, false to deselect all.
 */
export function toggleSelectAllFiles(select) {
    if (!ui.directoryStructureDiv) return;
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > input[type="checkbox"]:not(:disabled)'); let changed = false;
    checkboxes.forEach(cb => { if (cb.checked !== select || cb.indeterminate) { cb.checked = select; cb.indeterminate = false; const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; cb.dispatchEvent(ev); changed = true; } });
    if (changed) { updateAllExtensionCardStates(); }
}

/**
 * Selects or deselects files matching a given pattern.
 * @param {boolean} selectState - True to select matching files, false to deselect.
 */
export function handleSelectByPattern(selectState) {
    if (!ui.directoryStructureDiv || !ui.patternInput) return; const pattern = ui.patternInput.value.trim();
    if (!pattern) { console.warn("Empty pattern"); ui.patternInput.focus(); ui.patternInput.placeholder = "Enter pattern!"; setTimeout(() => { if (ui.patternInput) ui.patternInput.placeholder = "Pattern..."; }, 2000); return; }
    // console.log(`${selectState ? 'Selecting' : 'Deselecting'} pattern: ${pattern}`); 
    const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)'); let changed = false;
    fileCheckboxes.forEach(checkbox => { try { const d = JSON.parse(checkbox.value); if (matchesPattern(d.path, pattern)) { if (checkbox.checked !== selectState) { checkbox.checked = selectState; checkbox.indeterminate = false; const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; checkbox.dispatchEvent(ev); changed = true; } } } catch (e) { console.error("Error during pattern selection:", e); } });
    if (!changed) { showTemporaryFeedback(selectState ? ui.selectPatternBtn : ui.deselectPatternBtn, `No changes for "${pattern}"`, 1500); }
    else { updateAllExtensionCardStates(); showTemporaryFeedback(selectState ? ui.selectPatternBtn : ui.deselectPatternBtn, `<i data-lucide="check" class="w-4 h-4"></i> Done`, 1000); }
}

/**
 * Inverts the current file selection in the tree view.
 * Excluded nodes are ignored.
 */
export function invertSelection() {
    if (!ui.directoryStructureDiv) return;
    console.log("Inverting file selection...");
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > input.file-checkbox:not(:disabled)');
    let changed = false;
    checkboxes.forEach(cb => {
        // We only toggle the main checked state, leave indexOnly as is for now
        cb.checked = !cb.checked;
        cb.indeterminate = false;
        const li = cb.closest('li.file-node');
        if (li) {
            li.classList.toggle('file-selected', cb.checked);
            const indexOnlyCb = li.querySelector('.index-only-checkbox');
            if (indexOnlyCb) indexOnlyCb.disabled = !cb.checked;
        }
        // We need to trigger updates, but doing it individually might be slow.
        // Let's rely on a bulk update after the loop.
        changed = true; // Assume change happened
    });

    if (changed) {
        // Update parent states starting from files that *might* have changed parent status
        const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)');
        fileCheckboxes.forEach(updateParentCheckboxState);
        updateAllExtensionCardStates();
        updateVisualization();
        console.log("Selection inversion complete.");
    } else {
        console.log("No eligible files found to invert selection.");
    }
}

/**
 * Helper function to copy selected file paths to the clipboard.
 * @returns {Promise<string>} A promise resolving to a status message for echo feedback.
 */
export async function copySelectedPaths() {
    // Import dynamically or ensure copyToClipboard is globally available/imported elsewhere
    // For simplicity, assuming copyToClipboard is accessible (e.g., imported in eventListeners)
    const { copyToClipboard } = await import('../core/clipboardDownload.js');

    const selectedFiles = getSelectedFiles();
    if (selectedFiles.length === 0) {
        console.log("No files selected to copy paths.");
        return Promise.resolve("No paths copied");
    }
    const paths = selectedFiles.map(f => f.path).sort().join('\n');
    return copyToClipboard(paths)
        .then(() => "Selected Paths Copied")
        .catch(err => {
            console.error("Failed to copy paths:", err);
            alert('Failed to copy paths automatically.');
            return "Error Copying Paths";
        });
}

/**
 * Selects all files EXCEPT those matching default common exclusion patterns.
 */
export function selectInverseCommonExclusions() {
    if (!ui.directoryStructureDiv) return;
    console.log("Selecting all except common exclusions...");

    // Hardcoded common patterns for this specific action
    // Note: This doesn't read from the UI toggles, it uses a fixed common list.
    const commonPatterns = [
        ".git/", ".idea/", ".vscode/", "node_modules/",
        "vendor/", "__pycache__/", "target/", "build/", "dist/"
    ];

    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > input.file-checkbox:not(:disabled)');
    let changed = false;

    checkboxes.forEach(cb => {
        try {
            const fileData = JSON.parse(cb.value);
            const path = fileData.path;
            let shouldBeExcluded = false;
            for (const pattern of commonPatterns) {
                if (utilMatchesPattern(path, pattern)) {
                    shouldBeExcluded = true;
                    break;
                }
            }

            const targetState = !shouldBeExcluded;

            if (cb.checked !== targetState) {
                cb.checked = targetState;
                cb.indeterminate = false;
                const li = cb.closest('li.file-node');
                if (li) {
                    li.classList.toggle('file-selected', cb.checked);
                    const indexOnlyCb = li.querySelector('.index-only-checkbox');
                    if (indexOnlyCb) indexOnlyCb.disabled = !cb.checked;
                }
                changed = true;
            }
        } catch (e) {
            console.error("Error during inverse common selection:", e, cb.value);
        }
    });

    if (changed) {
        // Update parent states starting from files that *might* have changed parent status
        const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)');
        fileCheckboxes.forEach(updateParentCheckboxState);
        updateAllExtensionCardStates();
        updateVisualization();
        console.log("Inverse common exclusion selection complete.");
    } else {
        console.log("No changes made by inverse common exclusion selection.");
    }
}

/**
 * Selects files based on size comparison.
 * @param {'greater' | 'less'} comparison - Whether to select files 'greater' or 'less' than the size.
 * @param {number} sizeKB - The size threshold in KB.
 * @returns {number} Count of files whose selection state changed.
 */
export function selectFilesBySize(comparison, sizeKB) {
    if (!ui.directoryStructureDiv || isNaN(sizeKB) || sizeKB < 0) return 0;
    console.log(`Selecting files ${comparison} than ${sizeKB} KB...`);
    const sizeBytes = sizeKB * 1024;
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)');
    let changedCount = 0;

    checkboxes.forEach(cb => {
        try {
            const fileData = JSON.parse(cb.value);
            const fileSize = fileData.size || 0;
            let shouldBeSelected = false;

            if (comparison === 'greater' && fileSize > sizeBytes) {
                shouldBeSelected = true;
            } else if (comparison === 'less' && fileSize < sizeBytes) {
                shouldBeSelected = true;
            }

            if (cb.checked !== shouldBeSelected) {
                cb.checked = shouldBeSelected;
                cb.indeterminate = false;
                const li = cb.closest('li.file-node');
                if (li) {
                    li.classList.toggle('file-selected', cb.checked);
                    const indexOnlyCb = li.querySelector('.index-only-checkbox');
                    if (indexOnlyCb) indexOnlyCb.disabled = !cb.checked;
                }
                changedCount++;
            }
        } catch (e) {
            console.error("Error during size selection:", e, cb.value);
        }
    });

    if (changedCount > 0) {
        const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)');
        fileCheckboxes.forEach(updateParentCheckboxState);
        updateAllExtensionCardStates();
        updateVisualization();
        console.log(`Size selection complete. Changed ${changedCount} file(s).`);
    } else {
        console.log("No files matched the size criteria for selection change.");
    }
    return changedCount;
}

/**
 * Deselects any currently selected files with a size of 0 bytes.
 * @returns {number} Count of files deselected.
 */
export function deselectEmptyFiles() {
    if (!ui.directoryStructureDiv) return 0;
    console.log("Deselecting empty files...");
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:checked:not(:disabled)'); // Only check selected files
    let changedCount = 0;

    checkboxes.forEach(cb => {
        try {
            const fileData = JSON.parse(cb.value);
            const fileSize = fileData.size || 0;

            if (fileSize === 0) {
                cb.checked = false; // Deselect if empty
                cb.indeterminate = false;
                const li = cb.closest('li.file-node');
                if (li) {
                    li.classList.toggle('file-selected', false);
                    const indexOnlyCb = li.querySelector('.index-only-checkbox');
                    if (indexOnlyCb) {
                        indexOnlyCb.checked = false;
                        indexOnlyCb.disabled = true;
                    }
                }
                changedCount++;
            }
        } catch (e) {
            console.error("Error during empty file deselection:", e, cb.value);
        }
    });

    if (changedCount > 0) {
        const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)');
        fileCheckboxes.forEach(updateParentCheckboxState);
        updateAllExtensionCardStates();
        updateVisualization();
        console.log(`Empty file deselection complete. Deselected ${changedCount} file(s).`);
    } else {
        console.log("No selected empty files found to deselect.");
    }
    return changedCount;
}