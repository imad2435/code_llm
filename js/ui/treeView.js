// File: code_llm/js/ui/treeView.js - FINAL with Extension Cards

import * as ui from '../uiElements.js';
import { formatBytes, getIconForFile, sortContents, matchesPattern as utilMatchesPattern } from '../utils.js';
import { showElement, hideElement, showTemporaryFeedback } from './helpers.js'; // Import showTemporaryFeedback
import { getState } from '../state.js';
import { getCurrentDefaultExtensions } from '../config/defaultExtensions.js';

// --- Module Scope Variables ---
let currentExtensionData = {}; // Store extension data globally within this module

// --- Module Scope Helper Functions ---

// Wrapper for pattern matching
function matchesPattern(path, pattern) {
    return utilMatchesPattern(path, pattern);
}

/**
 * Updates the visual state (icon, classes) of an extension card.
 * Relies on module-scoped 'currentExtensionData'.
 * @param {string} extension - The file extension (e.g., '.js' or '[no extension]').
 */
function updateExtensionCardState(extension) { // Renamed function
    const data = currentExtensionData[extension];
    if (!data || !data.cardElement) return; // Check for cardElement reference

    const card = data.cardElement;
    const iconEl = card.querySelector('.state-icon');
    if (!iconEl) return;

    // Calculate aggregate state based on associated file checkboxes
    const enabledFileCheckboxes = data.fileCheckboxes.filter(cb => !cb.disabled);
    let isChecked = false;
    let isIndeterminate = false;

    if (enabledFileCheckboxes.length > 0) {
        const checkedCount = enabledFileCheckboxes.filter(cb => cb.checked && !cb.indeterminate).length;
        const indeterminateCount = enabledFileCheckboxes.filter(cb => cb.indeterminate).length;

        if (indeterminateCount > 0) {
            isIndeterminate = true;
        } else if (checkedCount === 0) {
            isChecked = false;
        } else if (checkedCount === enabledFileCheckboxes.length) {
            isChecked = true;
        } else {
            isIndeterminate = true;
        }
        // Ensure card is not disabled if there are enabled files
        card.classList.remove('disabled');

    } else {
        // If no enabled files, treat as unchecked and disable card interaction
        isChecked = false;
        isIndeterminate = false;
        card.classList.add('disabled');
    }

    // Update Icon and Classes
    let newIcon = 'square'; // Default (unchecked)
    card.classList.remove('active', 'indeterminate'); // Remove previous states

    if (isIndeterminate) {
        newIcon = 'minus-square';
        card.classList.add('indeterminate');
    } else if (isChecked) {
        newIcon = 'check-square';
        card.classList.add('active');
    }

    // Only update if icon changed
    if (iconEl.getAttribute('data-lucide') !== newIcon) {
        iconEl.setAttribute('data-lucide', newIcon);
        // Re-render icon only if it changed
        if (typeof lucide !== 'undefined') {
            try { lucide.createIcons({ nodes: [iconEl], attrs: { 'stroke-width': 2 } }); } // Use thicker stroke for clarity?
            catch (e) { console.error("Lucide error updating card icon:", e); }
        }
    }
}


/**
* Helper to update an extension card based on a file name change.
* @param {string} filename - The name of the file that changed state.
*/
function updateExtensionCardStateFromData(filename) { // Renamed
    const nameParts = filename.split('.');
    const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '[no extension]';
    updateExtensionCardState(extension); // Calls updated function
}

/**
 * Helper to update all extension cards. Iterates through module-scoped 'currentExtensionData'.
 */
function updateAllExtensionCardStates() { // Renamed
    Object.keys(currentExtensionData).forEach(updateExtensionCardState); // Calls updated function
}

/**
 * Recursively updates the checked/indeterminate state of parent directory checkboxes.
 * @param {HTMLInputElement} childCheckbox - The checkbox that triggered the update.
 */
function updateParentCheckboxState(childCheckbox) {
    if (!childCheckbox) return;
    const li = childCheckbox.closest('li');
    if (!li) return;
    const parentUl = li.parentElement;
    if (!parentUl?.classList.contains('tree-folder-ul')) return; // Stop at root
    const parentLi = parentUl.closest('li.directory-node');
    if (!parentLi) return;
    const parentCheckbox = parentLi.querySelector(':scope > input.directory-checkbox');
    if (!parentCheckbox || parentCheckbox.disabled) return; // Stop if parent disabled

    // Find DIRECT children checkboxes of the parent UL that are NOT disabled
    const siblingCheckboxes = Array.from(parentUl.querySelectorAll(':scope > li > input[type="checkbox"]:not(:disabled)'));

    if (siblingCheckboxes.length === 0) {
        // If no enabled children, parent cannot be checked or indeterminate
        const stateChanged = parentCheckbox.checked !== false || parentCheckbox.indeterminate !== false;
        parentCheckbox.checked = false;
        parentCheckbox.indeterminate = false;
        if (stateChanged) { updateParentCheckboxState(parentCheckbox); } // Recurse up only if state changed
        return;
    }

    const checkedCount = siblingCheckboxes.filter(cb => cb.checked && !cb.indeterminate).length;
    const indeterminateCount = siblingCheckboxes.filter(cb => cb.indeterminate).length;
    const totalEnabledCount = siblingCheckboxes.length;
    let newCheckedState = false;
    let newIndeterminateState = false;

    if (indeterminateCount > 0) { newIndeterminateState = true; }
    else if (checkedCount === 0) { newCheckedState = false; }
    else if (checkedCount === totalEnabledCount) { newCheckedState = true; }
    else { newIndeterminateState = true; }

    // Only update and recurse if the state actually changed
    if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) {
        parentCheckbox.checked = newCheckedState;
        parentCheckbox.indeterminate = newIndeterminateState;
        updateParentCheckboxState(parentCheckbox); // Recurse up the tree
    }
}


/**
 * Builds the hierarchical structure and calculates directory counts.
 * @param {Array} flatTree - The list of all file/folder items from state.
 * @returns {{structure: object, counts: object}} - Nested structure and path-based counts.
 */
function buildStructureAndCounts(flatTree) {
    const structure = {}; const counts = {};
    const { showExcludedFiles } = getState();

    flatTree.forEach(item => {
        if (!item || !item.path) return;
        const pathParts = item.path.split('/').filter(Boolean);
        let currentPath = '';
        for (let i = 0; i < pathParts.length - 1; i++) {
            currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i];
            if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0 };
        }
        if (pathParts.length > 0 && counts[""] === undefined) counts[""] = { files: 0, totalSize: 0 };
    });

    flatTree.forEach(item => {
        if (!item || !item.path) return;
        if (!showExcludedFiles && item.isExcluded) return;
        const pathParts = item.path.split('/').filter(Boolean);
        let currentLevel = structure; let currentPath = '';
        pathParts.forEach((part, index) => {
            const isLastPart = index === pathParts.length - 1;
            currentPath = currentPath ? `${currentPath}/${part}` : part;
            if (isLastPart) {
                currentLevel[part] = item;
                if (item.type === 'blob' && !item.isExcluded) {
                    const parentPath = pathParts.slice(0, -1).join('/');
                    const targetCountPath = (parentPath === "" && pathParts.length === 1) ? "" : parentPath;
                    if (counts[targetCountPath] !== undefined) {
                        counts[targetCountPath].files += 1; counts[targetCountPath].totalSize += (item.size || 0);
                    } else { console.warn(`Count object missing for parent path: '${targetCountPath}' while processing file: ${item.path}`); }
                }
            } else {
                if (!currentLevel[part] || typeof currentLevel[part] !== 'object' || currentLevel[part].type === 'blob') {
                    const dirItem = flatTree.find(f => f?.path === currentPath && f.type !== 'blob');
                    currentLevel[part] = dirItem || {};
                }
                if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0 };
                currentLevel = currentLevel[part];
            }
        });
    });

    const sortedPaths = Object.keys(counts).sort((a, b) => (b.split('/')?.length ?? 0) - (a.split('/')?.length ?? 0));
    sortedPaths.forEach(path => {
        if (path === "") return;
        const parts = path.split('/');
        if (parts.length > 0) {
            const parentPath = parts.slice(0, -1).join('/');
            if (counts[parentPath] !== undefined) {
                counts[parentPath].files += counts[path].files; counts[parentPath].totalSize += counts[path].totalSize;
            } else { console.warn(`Parent count object missing for '${parentPath}' while aggregating from '${path}'`); }
        }
    });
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
    // console.log(`[TreeView] renderDirectoryStructureInternal called with ${tree.length} items.`);
    tree = Array.isArray(tree) ? tree : [];
    container.innerHTML = '';
    extContainer.innerHTML = '';
    currentExtensionData = {}; // Reset extension data

    const expansionStateMap = preservedState?.expansionState || new Map();
    const checkboxStateMap = preservedState?.checkboxState || new Map();
    // console.log("[TreeView] Rendering with preserved state:", { expansionStateMap, checkboxStateMap });

    if (tree.length === 0) {
        const { currentRawTree } = getState();
        const message = currentRawTree?.length > 0 ? 'No files remaining after filtering.' : 'Load a project to see the file tree.';
        container.innerHTML = `<p class="text-sm text-center text-gray-500 p-4">${message}</p>`;
        extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No extensions found.</p>';
        return;
    }

    const rootUl = document.createElement('ul');
    rootUl.className = 'list-none p-0 m-0';
    container.appendChild(rootUl);

    const { structure: directoryStructure, counts: dirCounts } = buildStructureAndCounts(tree);
    const { showExcludedFiles } = getState();
    // console.log('[TreeView] Built structure:', directoryStructure);

    // --- Tree Node Creation Functions ---
    function createTreeNode(name, item, parentUl, currentPath = '', level = 0) {
        const li = document.createElement('li');
        const isDirectory = (typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob'));
        const fullPath = currentPath ? `${currentPath}/${name}` : name;
        if (isDirectory) { li.dataset.fullPath = fullPath; }
        li.className = 'py-0.5 relative';
        if (isDirectory) { createDirectoryNode(li, name, item, parentUl, fullPath, level, dirCounts, expansionStateMap, checkboxStateMap); }
        else if (item?.type === 'blob') { createFileNode(li, name, item, level, checkboxStateMap); }
        else { console.warn(`Skipping invalid item: ${name}`); return; }
        if (item?.isExcluded) {
            li.classList.add('excluded-node'); li.querySelectorAll('input, button').forEach(el => el.disabled = true);
            if (item.exclusionReason && showExcludedFiles) { li.title = `Excluded by: ${item.exclusionReason}`; }
        } else { li.removeAttribute('title'); }
        parentUl.appendChild(li);
    }
    function createDirectoryNode(li, name, item, parentUl, fullPath, level, dirCounts, expansionStateMap, checkboxStateMap) {
        const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0 };
        const isEffectivelyEmpty = dirInfo.files === 0;
        const childrenInStructure = typeof item === 'object' && Object.keys(item).filter(k => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(k)).length > 0;
        const hasVisibleChildren = childrenInStructure || (showExcludedFiles && item?.isExcluded && childrenInStructure);
        li.classList.add('directory-node');
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.className = 'mr-1.5 directory-checkbox align-middle apex-checkbox'; // Added apex-checkbox
        const preservedCbState = checkboxStateMap.get(fullPath);
        if (preservedCbState) { checkbox.checked = preservedCbState.checked; checkbox.indeterminate = preservedCbState.indeterminate; }
        else { checkbox.checked = false; checkbox.indeterminate = false; }
        checkbox.disabled = item?.isExcluded || dirInfo.files === 0; li.appendChild(checkbox);
        let collapseButton; let ul;
        if (hasVisibleChildren) { collapseButton = createCollapseButton(); li.appendChild(collapseButton); ul = document.createElement('ul'); ul.className = 'list-none m-0 pl-5 mt-1 border-l border-gray-700 tree-folder-ul'; }
        else { li.insertAdjacentHTML('beforeend', '<span class="inline-block w-5 mr-1"></span>'); }
        appendIcon(li, 'folder', item?.isExcluded ? 'text-gray-500' : 'text-blue-400');
        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'font-medium text-sm text-gray-200 align-middle cursor-default'; li.appendChild(nameSpan);
        if (!isEffectivelyEmpty) { const countSpan = document.createElement('span'); countSpan.textContent = ` (${dirInfo.files}, ${formatBytes(dirInfo.totalSize)})`; countSpan.className = 'text-xs text-gray-500 align-middle ml-1'; li.appendChild(countSpan); }
        if (hasVisibleChildren && ul) {
            li.appendChild(ul);
            const children = Object.entries(item).filter(([key, _]) => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(key));
            children.sort(([nameA, itemA], [nameB, itemB]) => { const isDirA = typeof itemA === 'object' && !itemA?.type; const isDirB = typeof itemB === 'object' && !itemB?.type; if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); });
            children.forEach(([childName, childItem]) => createTreeNode(childName, childItem, ul, fullPath, level + 1));
            addDirectoryCheckboxListener(checkbox, li);
            if (collapseButton) {
                addCollapseButtonListener(collapseButton, ul);
                const isPreservedExpanded = expansionStateMap.get(fullPath);
                if (isPreservedExpanded === true) { ul.classList.remove('hidden'); updateCollapseIcon(collapseButton, false); }
                else if (isPreservedExpanded === false) { ul.classList.add('hidden'); updateCollapseIcon(collapseButton, true); }
                else { if (level >= 1) { ul.classList.add('hidden'); updateCollapseIcon(collapseButton, true); } else { ul.classList.remove('hidden'); updateCollapseIcon(collapseButton, false); } }
            }
            if (!preservedCbState && !checkbox.disabled) { setTimeout(() => updateParentCheckboxState(checkbox), 0); }
        } else { checkbox.checked = false; checkbox.indeterminate = false; checkbox.disabled = true; }
    }
    function createFileNode(li, name, item, level, checkboxStateMap) {
        const isNodeExcluded = item?.isExcluded || false; li.classList.add('file-node');
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.className = 'mr-1.5 file-checkbox align-middle apex-checkbox'; // Added apex-checkbox
        const cleanPath = (item.path || '').replace(/\\/g, '/').replace(/^\//, ''); checkbox.value = JSON.stringify({ path: cleanPath, urlType: item.urlType, url: item.url, size: item.size });
        const indexOnlyControl = document.createElement('span'); indexOnlyControl.className = 'index-only-control ml-2 inline-flex items-center'; const indexOnlyCheckbox = document.createElement('input'); indexOnlyCheckbox.className = 'index-only-checkbox align-middle apex-checkbox'; // Added apex-checkbox
        const preservedCbState = checkboxStateMap.get(cleanPath);
        if (preservedCbState) { checkbox.checked = preservedCbState.checked; indexOnlyCheckbox.checked = preservedCbState.indexOnly || false; }
        else { const defaultExts = getCurrentDefaultExtensions(); const nameLower = name.toLowerCase(); const parts = nameLower.split('.'); let extOrName = ''; if (nameLower === 'dockerfile') { extOrName = 'dockerfile'; } else if (parts.length > 1) { extOrName = '.' + parts.pop(); } checkbox.checked = !isNodeExcluded && defaultExts.includes(extOrName); indexOnlyCheckbox.checked = false; }
        checkbox.disabled = isNodeExcluded; li.appendChild(checkbox);
        li.insertAdjacentHTML('beforeend', '<span class="inline-block w-5 mr-1"></span>');
        const iconName = getIconForFile(name); appendIcon(li, iconName, isNodeExcluded ? 'text-gray-600' : 'text-sky-400');
        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'text-sm text-gray-300 align-middle cursor-default'; li.appendChild(nameSpan);
        const sizeSpan = document.createElement('span'); sizeSpan.textContent = formatBytes(item.size); sizeSpan.className = 'text-xs text-gray-500 align-middle ml-2'; li.appendChild(sizeSpan);
        indexOnlyCheckbox.type = 'checkbox'; const uniqueId = `index-only-${cleanPath.replace(/[^a-zA-Z0-9_-]/g, '-')}`; indexOnlyCheckbox.id = uniqueId; indexOnlyCheckbox.disabled = !checkbox.checked || isNodeExcluded; indexOnlyControl.appendChild(indexOnlyCheckbox);
        const indexOnlyLabel = document.createElement('label'); indexOnlyLabel.htmlFor = uniqueId; indexOnlyLabel.textContent = 'Index Only'; indexOnlyLabel.className = 'ml-1 text-xs text-teal-400 align-middle cursor-pointer'; indexOnlyControl.appendChild(indexOnlyLabel); li.appendChild(indexOnlyControl);
        const updateVisualState = () => { li.classList.toggle('file-selected', checkbox.checked && !isNodeExcluded); indexOnlyCheckbox.disabled = isNodeExcluded || !checkbox.checked; if (indexOnlyCheckbox.disabled) indexOnlyCheckbox.checked = false; }; updateVisualState();
        checkbox.addEventListener('change', function (event) { if (this.disabled) return; updateVisualState(); updateParentCheckboxState(this); updateExtensionCardStateFromData(name); }); // Use updated name
        if (!preservedCbState && checkbox.checked && !isNodeExcluded) { setTimeout(() => { updateParentCheckboxState(checkbox); updateExtensionCardStateFromData(name); }, 0); } // Use updated name
        if (!isNodeExcluded) { const extParts = name.split('.'); const extension = extParts.length > 1 ? extParts.pop().toLowerCase() : '[no extension]'; if (!currentExtensionData[extension]) { currentExtensionData[extension] = { count: 0, checkbox: null, fileCheckboxes: [] }; } currentExtensionData[extension].count++; currentExtensionData[extension].fileCheckboxes.push(checkbox); }
    }

    // --- Helper Functions for Tree Nodes ---
    function createCollapseButton() { const button = document.createElement('button'); button.type = 'button'; button.className = 'mr-1 p-0 text-gray-500 hover:text-gray-300 focus:outline-none align-middle tree-collapse-btn bg-transparent border-none cursor-pointer'; button.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>'; return button; }
    function appendIcon(element, iconName, colorClass = '') { const icon = document.createElement('i'); icon.setAttribute('data-lucide', iconName); icon.className = `inline-block w-4 h-4 mr-1.5 align-middle ${colorClass}`; element.appendChild(icon); }
    function updateCollapseIcon(button, isHidden) { const icon = button.querySelector('[data-lucide]'); if (icon) icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down'); }

    // --- Event Listener Logic ---
    function addDirectoryCheckboxListener(checkbox, li) {
        checkbox.addEventListener('change', function (event) {
            if (event.isTrigger || this.disabled) return;
            const isChecked = this.checked;
            const descendantCheckboxes = li.querySelectorAll(':scope > ul input[type="checkbox"]:not(:disabled)'); // Corrected selector
            descendantCheckboxes.forEach(descendantBox => {
                if (descendantBox.checked !== isChecked || descendantBox.indeterminate) {
                    descendantBox.checked = isChecked; descendantBox.indeterminate = false;
                    const changeEvent = new Event('change', { bubbles: true }); changeEvent.isTrigger = true; descendantBox.dispatchEvent(changeEvent);
                }
            });
            updateParentCheckboxState(this); updateAllExtensionCardStates(); // Use updated name
        });
    }
    function addCollapseButtonListener(collapseButton, ul) {
        collapseButton.addEventListener('click', function () {
            const isHidden = ul.classList.toggle('hidden'); updateCollapseIcon(this, isHidden);
            if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [this], attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide error on collapse:", e) } }
        });
    }

    // --- Extension Filter Card Rendering ---
    function createExtensionFilters(extensionData, extContainer) {
        extContainer.innerHTML = '';
        const sortedExtensions = Object.entries(extensionData).filter(([ext, data]) => data.count > 0).sort(([extA, dataA], [extB, dataB]) => { const diff = dataB.count - dataA.count; return diff !== 0 ? diff : extA.localeCompare(extB); });
        if (sortedExtensions.length === 0) { extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No selectable extensions found.</p>'; return; }
        const gridDiv = document.createElement('div'); gridDiv.className = 'extension-grid'; extContainer.appendChild(gridDiv);
        sortedExtensions.forEach(([extension, data]) => {
            const cardDiv = document.createElement('div'); cardDiv.className = 'extension-card'; cardDiv.dataset.extension = extension; cardDiv.role = 'button'; cardDiv.tabIndex = 0; cardDiv.title = `Toggle selection for ${extension} files`;
            const iconEl = document.createElement('i'); iconEl.className = 'state-icon'; iconEl.setAttribute('data-lucide', 'square'); cardDiv.appendChild(iconEl);
            const nameSpan = document.createElement('span'); nameSpan.className = 'ext-name'; nameSpan.textContent = extension; cardDiv.appendChild(nameSpan);
            const countSpan = document.createElement('span'); countSpan.className = 'ext-count'; countSpan.textContent = `(${data.count})`; cardDiv.appendChild(countSpan);
            data.cardElement = cardDiv; // Store reference
            cardDiv.addEventListener('click', function () {
                if (this.classList.contains('disabled')) return;
                const currentStateIsChecked = this.classList.contains('active');
                const nextCheckedState = !currentStateIsChecked;
                // console.log(`[TreeView] Extension card clicked: ${extension}. Setting to: ${nextCheckedState}`);
                data.fileCheckboxes.forEach(fileCheckbox => {
                    if (!fileCheckbox.disabled) {
                        if (fileCheckbox.checked !== nextCheckedState || fileCheckbox.indeterminate) {
                            fileCheckbox.checked = nextCheckedState; fileCheckbox.indeterminate = false;
                            const changeEvent = new Event('change', { bubbles: true }); changeEvent.isTrigger = true; fileCheckbox.dispatchEvent(changeEvent);
                        }
                    }
                });
                updateExtensionCardState(extension); // Use updated name
            });
            cardDiv.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cardDiv.click(); } });
            gridDiv.appendChild(cardDiv);
            updateExtensionCardState(extension); // Use updated name
        });
    }

    // --- Initial Rendering Call ---
    const rootEntries = Object.entries(directoryStructure).sort(/* ... */);
    rootEntries.forEach(([name, item]) => createTreeNode(name, item, rootUl, '', 0));
    createExtensionFilters(currentExtensionData, extContainer);
    if (typeof lucide !== 'undefined') { try { const nodes = [container, extContainer].filter(el => el.hasChildNodes()); lucide.createIcons({ nodes, attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide error during final tree render:", e) } }

} // --- End renderDirectoryStructureInternal ---


// ========================================================================
// --- EXPORTED FUNCTIONS ---
// ========================================================================
export function captureTreeState() { /* ... implementation ... */
    const expansionState = new Map(); const checkboxState = new Map();
    if (ui.directoryStructureDiv) {
        ui.directoryStructureDiv.querySelectorAll('li.directory-node').forEach(dirLi => { const path = dirLi.dataset.fullPath; if (path) { const ul = dirLi.querySelector(':scope > ul.tree-folder-ul'); const isExpanded = ul ? !ul.classList.contains('hidden') : false; expansionState.set(path, isExpanded); } else { console.warn("Missing path on dir node", dirLi); } });
        ui.directoryStructureDiv.querySelectorAll('li > input[type="checkbox"]').forEach(cb => { const li = cb.closest('li'); let key = null; let state = { checked: cb.checked, indeterminate: cb.indeterminate }; if (li.classList.contains('file-node')) { try { const d = JSON.parse(cb.value); key = d.path; const idxCb = li.querySelector('.index-only-checkbox'); state.indexOnly = idxCb ? idxCb.checked : false; } catch (e) { console.warn("Error parsing file cb value", e); } } else if (li.classList.contains('directory-node')) { key = li.dataset.fullPath; } if (key) { checkboxState.set(key, state); } else if (!li.classList.contains('excluded-node')) { console.warn("Cannot find key for cb state", cb); } });
    } return { expansionState, checkboxState };
}

export function displayFilteredTree(processedTree, preservedState = null) { /* ... implementation ... */
    const treeContainer = ui.directoryStructureDiv; const extContainer = ui.extensionFiltersContent;
    if (!treeContainer || !extContainer) { console.error("Missing containers"); return; }
    treeContainer.innerHTML = ''; extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">Processing...</p>';
    const { showExcludedFiles, currentRawTree } = getState(); const hasFiles = currentRawTree?.length > 0;
    const validProcessedTree = Array.isArray(processedTree) ? processedTree : []; const displayTree = showExcludedFiles ? validProcessedTree : validProcessedTree.filter(item => !item?.isExcluded);
    // if (preservedState) { console.log("[TreeView] Using preserved state"); } // Less verbose
    if (!Array.isArray(displayTree) || displayTree.length === 0) { const msg = hasFiles ? 'No files remaining after filtering.' : 'No files loaded.'; treeContainer.innerHTML = `<p class="text-sm text-center p-4">${msg}</p>`; extContainer.innerHTML = '<p class="text-sm p-1">No extensions found.</p>'; hideElement(ui.generateTextButton); hideElement(ui.treeControlsDiv); }
    else { displayTree.sort(sortContents); renderDirectoryStructureInternal(displayTree, treeContainer, extContainer, preservedState); showElement(ui.generateTextButton, 'flex'); showElement(ui.treeControlsDiv); }
    const panelBtns = [ui.commonExclusionsBtn, ui.customPatternsBtn, ui.sizeFiltersBtn, ui.outputOptionsBtn, ui.extensionFiltersBtn, ui.presetsConfigBtn, ui.defaultSelectionBtn];
    panelBtns.forEach(btn => { if (btn) { if (hasFiles) showElement(btn, 'inline-flex'); else hideElement(btn); } });
    if (ui.resetSettingsBtn) showElement(ui.resetSettingsBtn, 'inline-flex');
    if (typeof lucide !== 'undefined' && ui.appContainer) { try { lucide.createIcons({ nodes: [ui.appContainer], attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide final render error:", e) } }
}

export function getSelectedFiles() { /* ... implementation ... */
    if (!ui.directoryStructureDiv) return [];
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:checked');
    return Array.from(checkboxes).map(checkbox => { try { const d = JSON.parse(checkbox.value); const li = checkbox.closest('li.file-node'); const idxCb = li?.querySelector('.index-only-checkbox'); d.indexOnly = idxCb ? idxCb.checked : false; return d; } catch (e) { console.error("Error parsing cb value", e); return null; } }).filter(Boolean);
}

export function toggleAllFolders(expand) { /* ... implementation ... */
    if (!ui.directoryStructureDiv) return;
    const uls = ui.directoryStructureDiv.querySelectorAll('li.directory-node:not(.excluded-node) > ul.tree-folder-ul'); const btns = ui.directoryStructureDiv.querySelectorAll('li.directory-node:not(.excluded-node) > button.tree-collapse-btn');
    function _updIcon(btn, hidden) { const icon = btn.querySelector('[data-lucide]'); if (icon) icon.setAttribute('data-lucide', hidden ? 'chevron-right' : 'chevron-down'); }
    uls.forEach(ul => ul.classList.toggle('hidden', !expand)); btns.forEach(btn => _updIcon(btn, !expand));
    if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: Array.from(btns), attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide toggle error:", e) } }
}

export function toggleSelectAllFiles(select) { /* ... implementation ... */
    if (!ui.directoryStructureDiv) return;
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > input[type="checkbox"]:not(:disabled)'); let changed = false;
    checkboxes.forEach(cb => { if (cb.checked !== select || cb.indeterminate) { cb.checked = select; cb.indeterminate = false; const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; cb.dispatchEvent(ev); changed = true; } });
    if (changed) { updateAllExtensionCardStates(); } // Use updated name
}

export function handleSelectByPattern(selectState) { /* ... implementation ... */
    if (!ui.directoryStructureDiv || !ui.patternInput) return; const pattern = ui.patternInput.value.trim();
    if (!pattern) { console.warn("Empty pattern"); ui.patternInput.focus(); ui.patternInput.placeholder = "Enter pattern!"; setTimeout(() => { if (ui.patternInput) ui.patternInput.placeholder = "Pattern..."; }, 2000); return; }
    console.log(`${selectState ? 'Selecting' : 'Deselecting'} pattern: ${pattern}`);
    const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)'); let changed = false;
    fileCheckboxes.forEach(checkbox => { try { const d = JSON.parse(checkbox.value); if (matchesPattern(d.path, pattern)) { if (checkbox.checked !== selectState) { checkbox.checked = selectState; checkbox.indeterminate = false; const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; checkbox.dispatchEvent(ev); changed = true; } } } catch (e) { console.error("Error during pattern selection:", e); } });
    if (!changed) { showTemporaryFeedback(selectState ? ui.selectPatternBtn : ui.deselectPatternBtn, `No changes for "${pattern}"`, 1500); }
    else { updateAllExtensionCardStates(); showTemporaryFeedback(selectState ? ui.selectPatternBtn : ui.deselectPatternBtn, `<i data-lucide="check" class="w-4 h-4"></i> Done`, 1000); } // Use updated name
}