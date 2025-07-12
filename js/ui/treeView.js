// File: js/ui/treeView.js

import * as ui from '../uiElements.js';
import { formatBytes, getIconForFile, sortContents, matchesPattern as utilMatchesPattern } from '../utils.js';
import { showElement, hideElement, showTemporaryFeedback } from './helpers.js';
import { getState, isBookmarked, toggleBookmark, setState, addBookmarkBulk, removeBookmarkBulk } from '../state.js';
import { getCurrentDefaultExtensions } from '../config/defaultExtensions.js';
import { updateVisualization } from './visualizer.js';
import { fetchPartialFileContent } from '../core/fileProcessing.js';
import { copyToClipboard } from '../core/clipboardDownload.js';
import { playSound } from '../core/audioManager.js';

let currentExtensionData = {};
let previewTimeout = null;
const PREVIEW_DELAY_MS = 400;
const MAX_PREVIEW_BYTES = 5 * 1024;

// --- Preview Popup ---
function debounce(func, wait) {
    let timeout;
    const debounced = function (...args) {
        const context = this;
        clearTimeout(timeout);
        timeout = setTimeout(() => {
            timeout = null;
            func.apply(context, args);
        }, wait);
    };
    debounced.cancel = function () {
        clearTimeout(timeout);
        timeout = null;
    };
    return debounced;
}

const debouncedShowPreview = debounce(showFilePreview, PREVIEW_DELAY_MS);

async function showFilePreview(event, fileData) {
    if (!ui.filePreviewPopup || !fileData || !fileData.path) return;
    ui.filePreviewPopup.innerHTML = `<div class="preview-filename">${fileData.path}</div><div class="preview-content preview-loading">Loading preview...</div>`;
    positionPreviewPopup(event);
    ui.filePreviewPopup.classList.add('visible');
    ui.filePreviewPopup.classList.remove('hidden');
    try {
        const content = await fetchPartialFileContent(fileData, MAX_PREVIEW_BYTES);
        if (ui.filePreviewPopup.classList.contains('visible')) {
            const contentDiv = ui.filePreviewPopup.querySelector('.preview-content');
            if (contentDiv) {
                const escapedContent = content.replace(/</g, "<").replace(/>/g, ">");
                contentDiv.textContent = escapedContent;
                contentDiv.classList.remove('preview-loading');
            }
            positionPreviewPopup(event);
        }
    } catch (err) {
        console.error(`Error fetching preview for ${fileData.path}:`, err);
        if (ui.filePreviewPopup.classList.contains('visible')) {
            const contentDiv = ui.filePreviewPopup.querySelector('.preview-content');
            if (contentDiv) {
                contentDiv.innerHTML = `<span class="preview-error">Error loading preview.</span>`;
                contentDiv.classList.remove('preview-loading');
            }
            positionPreviewPopup(event);
        }
    }
}
function hideFilePreview() { if (ui.filePreviewPopup) { ui.filePreviewPopup.classList.remove('visible'); ui.filePreviewPopup.classList.add('hidden'); ui.filePreviewPopup.innerHTML = ''; } }
function clearPreviewTimeout() { if (previewTimeout) { clearTimeout(previewTimeout); previewTimeout = null; } debouncedShowPreview.cancel(); }
function positionPreviewPopup(event) { if (!ui.filePreviewPopup || !event) return; const PADDING = 15; const popup = ui.filePreviewPopup; const winWidth = window.innerWidth; const winHeight = window.innerHeight; popup.style.visibility = 'hidden'; popup.style.display = 'block'; const popupWidth = popup.offsetWidth; const popupHeight = popup.offsetHeight; popup.style.visibility = ''; popup.style.display = ''; let top = event.clientY + PADDING; let left = event.clientX + PADDING; if (left + popupWidth > winWidth - PADDING) { left = event.clientX - popupWidth - PADDING; } if (top + popupHeight > winHeight - PADDING) { top = event.clientY - popupHeight - PADDING; } if (top < PADDING) top = PADDING; if (left < PADDING) left = PADDING; popup.style.left = `${left}px`; popup.style.top = `${top}px`; }

// --- Bookmark Filtering ---
function filterTreeForBookmarks(structure) {
    const { bookmarkedPaths } = getState(); if (bookmarkedPaths.size === 0) return {}; const filteredStructure = {};
    function includePath(path) { if (isBookmarked(path)) return true; for (const bookmarkedPath of bookmarkedPaths) { if (bookmarkedPath.startsWith(path + '/')) return true; } return false; }
    function buildFiltered(node, currentPath, targetNode) {
        Object.entries(node).forEach(([name, item]) => {
            if (!item || ['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason', 'isBookmarked'].includes(name)) return;
            const fullPath = currentPath ? `${currentPath}/${name}` : name; const isDirectory = (typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob'));
            if (includePath(fullPath)) { if (isDirectory) { targetNode[name] = {}; buildFiltered(item, fullPath, targetNode[name]); if (Object.keys(targetNode[name]).length === 0 && !isBookmarked(fullPath)) { delete targetNode[name]; } } else { targetNode[name] = item; } }
        });
    }
    buildFiltered(structure, '', filteredStructure); return filteredStructure;
}

// --- Tree Rendering Logic ---
function matchesPattern(path, pattern) { return utilMatchesPattern(path, pattern); }
function updateExtensionCardState(extension) {
    const data = currentExtensionData[extension]; if (!data || !data.cardElement) return; const card = data.cardElement; const iconEl = card.querySelector('.state-icon'); if (!iconEl) return; const enabledFileNodes = data.fileNodes.filter(li => !li.classList.contains('excluded-node')); let isChecked = false; let isIndeterminate = false; let ariaCheckedState = 'false'; if (enabledFileNodes.length > 0) { const checkedCount = enabledFileNodes.filter(li => li.querySelector('.file-checkbox')?.checked && !li.querySelector('.file-checkbox')?.indeterminate).length; const indexOnlyCount = enabledFileNodes.filter(li => li.querySelector('.index-only-checkbox')?.checked).length; const partiallyCheckedCount = enabledFileNodes.filter(li => li.querySelector('.file-checkbox')?.indeterminate).length; if (partiallyCheckedCount > 0 || (checkedCount > 0 && checkedCount < enabledFileNodes.length) || (indexOnlyCount > 0 && checkedCount === 0 && indexOnlyCount < enabledFileNodes.length)) { isIndeterminate = true; ariaCheckedState = 'mixed'; } else if (checkedCount === enabledFileNodes.length) { isChecked = true; ariaCheckedState = 'true'; } else if (indexOnlyCount > 0) { isIndeterminate = true; ariaCheckedState = 'mixed'; } else { isChecked = false; ariaCheckedState = 'false'; } card.classList.remove('disabled'); card.setAttribute('aria-disabled', 'false'); } else { isChecked = false; isIndeterminate = false; ariaCheckedState = 'false'; card.classList.add('disabled'); card.setAttribute('aria-disabled', 'true'); } let newIcon = 'square'; card.classList.remove('active', 'indeterminate'); card.setAttribute('aria-checked', ariaCheckedState); if (isIndeterminate) { newIcon = 'minus-square'; card.classList.add('indeterminate'); } else if (isChecked) { newIcon = 'check-square'; card.classList.add('active'); } if (iconEl.getAttribute('data-lucide') !== newIcon) { iconEl.setAttribute('data-lucide', newIcon); if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [iconEl], attrs: { 'stroke-width': 2 } }); } catch (e) { console.error("Lucide error updating card icon:", e); } } }
}

function updateExtensionCardStateFromData(filename) { const nameParts = filename.split('.'); const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '[no extension]'; updateExtensionCardState(extension); }
function updateAllExtensionCardStates() { Object.keys(currentExtensionData).forEach(updateExtensionCardState); }

function updateParentCheckboxState(childCheckbox) {
    if (!childCheckbox) return;
    const li = childCheckbox.closest('li');
    if (!li) return;
    const parentUl = li.parentElement;
    if (!parentUl?.classList.contains('tree-folder-ul')) return;
    const parentLi = parentUl.closest('li.directory-node');
    if (!parentLi) return;
    const parentCheckbox = parentLi.querySelector(':scope > .tree-node-content > input.directory-checkbox');
    if (!parentCheckbox || parentCheckbox.disabled) return;

    const siblingLis = Array.from(parentUl.querySelectorAll(':scope > li:not(.excluded-node)'));
    if (siblingLis.length === 0) {
        const stateChanged = parentCheckbox.checked !== false || parentCheckbox.indeterminate !== false;
        parentCheckbox.checked = false;
        parentCheckbox.indeterminate = false;
        if (stateChanged) updateParentCheckboxState(parentCheckbox);
        return;
    }

    let fullyCheckedCount = 0;
    let partiallyCheckedCount = 0;
    let indexOnlyCheckedCount = 0;

    siblingLis.forEach(siblingLi => {
        const cb = siblingLi.querySelector(':scope > .tree-node-content > input[type="checkbox"]');
        const idxCb = siblingLi.querySelector(':scope .index-only-checkbox');
        if (cb) {
            if (cb.indeterminate) { partiallyCheckedCount++; }
            else if (cb.checked) { fullyCheckedCount++; }
            else if (idxCb && idxCb.checked) { indexOnlyCheckedCount++; }
        }
    });

    let newCheckedState = false; let newIndeterminateState = false;

    if (partiallyCheckedCount > 0) { newIndeterminateState = true; }
    else if (fullyCheckedCount > 0 && indexOnlyCheckedCount > 0) { newIndeterminateState = true; }
    else if (fullyCheckedCount === 0 && indexOnlyCheckedCount > 0) { newIndeterminateState = true; }
    else if (fullyCheckedCount === siblingLis.length) { newCheckedState = true; }
    else if (fullyCheckedCount > 0) { newIndeterminateState = true; }
    else { newCheckedState = false; }

    if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) { parentCheckbox.checked = newCheckedState; parentCheckbox.indeterminate = newIndeterminateState; updateParentCheckboxState(parentCheckbox); }
}

function updateParentDirectoryIndexOnlyCheckboxState(startNode) {
    const parentUl = startNode.closest('ul.tree-folder-ul');
    if (!parentUl) return;
    const parentLi = parentUl.closest('li.directory-node');
    if (!parentLi) return;

    const parentIndexOnlyCheckbox = parentLi.querySelector(':scope > .tree-node-content > .index-only-control > input.index-only-checkbox');
    if (!parentIndexOnlyCheckbox || parentIndexOnlyCheckbox.disabled) return;

    const siblingLis = Array.from(parentUl.querySelectorAll(':scope > li:not(.excluded-node)'));
    if (siblingLis.length === 0) { parentIndexOnlyCheckbox.checked = false; parentIndexOnlyCheckbox.indeterminate = false; return; }

    let indexOnlyCount = 0;
    siblingLis.forEach(siblingLi => {
        const childIndexOnlyCheckbox = siblingLi.querySelector(':scope .index-only-checkbox');
        if (childIndexOnlyCheckbox && childIndexOnlyCheckbox.checked) { indexOnlyCount++; }
        else if (childIndexOnlyCheckbox && childIndexOnlyCheckbox.indeterminate) { indexOnlyCount += 0.5; }
    });

    let newChecked = false; let newIndeterminate = false;
    if (indexOnlyCount === siblingLis.length) { newChecked = true; }
    else if (indexOnlyCount > 0) { newIndeterminate = true; }

    if (parentIndexOnlyCheckbox.checked !== newChecked || parentIndexOnlyCheckbox.indeterminate !== newIndeterminate) {
        parentIndexOnlyCheckbox.checked = newChecked;
        parentIndexOnlyCheckbox.indeterminate = newIndeterminate;
        updateParentDirectoryIndexOnlyCheckboxState(parentLi);
    }
}

function buildStructureAndCounts(flatTree) {
    const structure = {}; const counts = {}; const { showExcludedFiles } = getState();
    flatTree.forEach(item => { if (!item || !item.path) return; const pathParts = item.path.split('/').filter(Boolean); let currentPath = ''; for (let i = 0; i < pathParts.length - 1; i++) { currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i]; if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0, excludedFiles: 0 }; } if (pathParts.length > 0 && counts[""] === undefined) counts[""] = { files: 0, totalSize: 0, excludedFiles: 0 }; });
    flatTree.forEach(item => { if (!item || !item.path) return; const pathParts = item.path.split('/').filter(Boolean); let currentLevel = structure; let currentPath = ''; pathParts.forEach((part, index) => { const isLastPart = index === pathParts.length - 1; currentPath = currentPath ? `${currentPath}/${part}` : part; if (isLastPart) { currentLevel[part] = item; const parentPath = pathParts.slice(0, -1).join('/'); const targetCountPath = (parentPath === "" && pathParts.length === 1) ? "" : parentPath; if (counts[targetCountPath] !== undefined) { if (item.type === 'blob') { if (!item.isExcluded) { counts[targetCountPath].files += 1; counts[targetCountPath].totalSize += (item.size || 0); } else { counts[targetCountPath].excludedFiles += 1; } } } else { console.warn(`Count object missing for parent path: '${targetCountPath}' while processing file: ${item.path}`); } } else { if (!currentLevel[part] || typeof currentLevel[part] !== 'object' || currentLevel[part].type === 'blob') { const dirItem = flatTree.find(f => f?.path === currentPath && f.type !== 'blob'); currentLevel[part] = dirItem || {}; } if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0, excludedFiles: 0 }; currentLevel = currentLevel[part]; } }); });
    const sortedPaths = Object.keys(counts).sort((a, b) => (b.split('/')?.length ?? 0) - (a.split('/')?.length ?? 0));
    sortedPaths.forEach(path => { if (path === "") return; const parts = path.split('/'); if (parts.length > 0) { const parentPath = parts.slice(0, -1).join('/'); if (counts[parentPath] !== undefined && counts[path]) { counts[parentPath].files += counts[path].files; counts[parentPath].totalSize += counts[path].totalSize; counts[parentPath].excludedFiles += counts[path].excludedFiles; } } });
    return { structure, counts };
}

function createBookmarkButton(fullPath) {
    const button = document.createElement('button');
    const bookmarked = isBookmarked(fullPath);
    button.type = 'button';
    button.className = `bookmark-toggle ${bookmarked ? 'bookmarked' : ''}`;
    button.title = bookmarked ? 'Remove bookmark' : 'Add bookmark';
    button.innerHTML = `<i data-lucide="star" class="w-3 h-3"></i>`;
    button.dataset.path = fullPath;
    button.addEventListener('click', async (e) => {
        e.stopPropagation();
        const clickedButton = e.currentTarget;
        const path = clickedButton.dataset.path;
        const parentLi = clickedButton.closest('li');
        const isDirectory = parentLi?.classList.contains('directory-node');
        const isCurrentlyBookmarked = clickedButton.classList.contains('bookmarked');
        const shouldBookmark = !isCurrentlyBookmarked;
        let pathsToUpdate = [path];
        let buttonsToUpdate = [clickedButton];
        if (isDirectory) {
            const descendantButtons = parentLi.querySelectorAll('li .bookmark-toggle');
            descendantButtons.forEach(btn => { pathsToUpdate.push(btn.dataset.path); buttonsToUpdate.push(btn); });
            console.log(`Bookmark action on directory '${path}'. Affecting ${pathsToUpdate.length} items.`);
        }
        if (shouldBookmark) { addBookmarkBulk(pathsToUpdate); playSound('bookmark_add', 0.7); }
        else { removeBookmarkBulk(pathsToUpdate); playSound('bookmark_remove', 0.7); }
        buttonsToUpdate.forEach(btn => {
            btn.classList.toggle('bookmarked', shouldBookmark);
            btn.title = shouldBookmark ? 'Remove bookmark' : 'Add bookmark';
            if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [btn.querySelector('i')] }); } catch (iconError) { console.error("Lucide error on bookmark toggle:", iconError); } }
        });
        if (getState().showBookmarksOnly) { const { reFilterCurrentTree } = await import('../core/filtering.js'); reFilterCurrentTree(); }
    });
    return button;
}

function renderDirectoryStructureInternal(tree, container, extContainer, preservedState = null) {
    tree = Array.isArray(tree) ? tree : [];
    container.innerHTML = ''; extContainer.innerHTML = ''; currentExtensionData = {};
    const expansionStateMap = preservedState?.expansionState || new Map();
    const checkboxStateMap = preservedState?.checkboxState || new Map();
    if (tree.length === 0) { const { currentRawTree, showBookmarksOnly } = getState(); let message = showBookmarksOnly ? 'No bookmarked items found.' : (currentRawTree?.length > 0 ? 'No files remaining after filtering.' : 'Load a project to see the file tree.'); container.innerHTML = `<p class="text-sm text-center text-gray-500 p-4">${message}</p>`; extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No extensions found.</p>'; return; }
    const rootUl = document.createElement('ul'); rootUl.className = 'list-none p-0 m-0'; container.appendChild(rootUl);
    const { structure: baseDirectoryStructure, counts: dirCounts } = buildStructureAndCounts(tree); const { showExcludedFiles, showBookmarksOnly } = getState();
    const directoryStructure = showBookmarksOnly ? filterTreeForBookmarks(baseDirectoryStructure) : baseDirectoryStructure;
    if (showBookmarksOnly && Object.keys(directoryStructure).length === 0) { container.innerHTML = `<p class="text-sm text-center text-gray-500 p-4">No bookmarked items found matching current filters.</p>`; extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No extensions found.</p>'; return; }

    function createTreeNode(name, item, parentUl, currentPath = '', level = 0) {
        const li = document.createElement('li');
        const isDirectory = (typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob'));
        const fullPath = currentPath ? `${currentPath}/${name}` : name;
        li.dataset.fullPath = fullPath;
        const contentDiv = document.createElement('div');
        contentDiv.className = 'tree-node-content py-0.5 relative flex items-center w-full';
        if (isDirectory) { li.classList.add('directory-node'); createDirectoryNodeContent(contentDiv, name, item, fullPath, level, dirCounts, expansionStateMap, checkboxStateMap); }
        else if (item?.type === 'blob') { li.classList.add('file-node'); createFileNodeContent(li, contentDiv, name, item, fullPath, level, checkboxStateMap); }
        else { return; }
        li.appendChild(contentDiv);
        if (isDirectory) {
            const childrenInStructure = typeof item === 'object' && Object.keys(item).filter(k => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(k)).length > 0;
            const hasVisibleChildren = childrenInStructure;
            if (hasVisibleChildren) {
                const ul = document.createElement('ul');
                ul.className = 'list-none m-0 pl-5 mt-0 border-l border-gray-700 tree-folder-ul';
                li.appendChild(ul);
                const children = Object.entries(item).filter(([key, childItem]) => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(key) && (!childItem?.isExcluded || showExcludedFiles));
                children.sort(([nameA, itemA], [nameB, itemB]) => { const isDirA = typeof itemA === 'object' && !itemA?.type; const isDirB = typeof itemB === 'object' && !itemB?.type; if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); });
                children.forEach(([childName, childItem]) => createTreeNode(childName, childItem, ul, fullPath, level + 1));
                const checkbox = contentDiv.querySelector('.directory-checkbox');
                if (checkbox) addDirectoryCheckboxListener(checkbox, ul);
                const collapseButton = contentDiv.querySelector('.tree-collapse-btn');
                if (collapseButton) {
                    const isPreservedExpanded = expansionStateMap.get(fullPath);
                    let startExpanded = (isPreservedExpanded === undefined) ? (level < 1) : isPreservedExpanded;
                    ul.classList.toggle('hidden', !startExpanded);
                    collapseButton.setAttribute('aria-expanded', startExpanded ? 'true' : 'false');
                    updateCollapseIcon(collapseButton, !startExpanded);
                    addCollapseButtonListener(collapseButton, ul);
                }
                const dirIndexOnlyCheckbox = contentDiv.querySelector('.index-only-control .index-only-checkbox');
                if (dirIndexOnlyCheckbox) { addDirectoryIndexOnlyCheckboxListener(dirIndexOnlyCheckbox, ul); }
                const preservedCbState = checkboxStateMap.get(fullPath);
                if (checkbox && !checkbox.disabled) { if (!preservedCbState) setTimeout(() => updateParentCheckboxState(checkbox), 0); }
                if (dirIndexOnlyCheckbox && !dirIndexOnlyCheckbox.disabled) { if (!preservedCbState?.indexOnlyDir) setTimeout(() => updateParentDirectoryIndexOnlyCheckboxState(li), 0); }
            }
        }
        if (item?.isExcluded && !showExcludedFiles) return;
        if (item?.isExcluded) { li.classList.add('excluded-node'); li.querySelectorAll('input, button:not(.bookmark-toggle)').forEach(el => el.disabled = true); if (item.exclusionReason) { li.title = `Excluded: ${item.exclusionReason}`; } }
        else { li.removeAttribute('title'); }
        parentUl.appendChild(li);
    }

    function createDirectoryNodeContent(contentDiv, name, item, fullPath, level, dirCounts, expansionStateMap, checkboxStateMap) {
        const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0, excludedFiles: 0 };
        const isEffectivelyEmpty = dirInfo.files === 0 && (!showExcludedFiles || dirInfo.excludedFiles === 0);
        const childrenInStructure = typeof item === 'object' && Object.keys(item).filter(k => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(k)).length > 0;
        const hasVisibleChildren = childrenInStructure;
        const preservedCbState = checkboxStateMap.get(fullPath);
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.className = 'mr-1.5 directory-checkbox align-middle apex-checkbox flex-shrink-0'; if (preservedCbState) { checkbox.checked = preservedCbState.checked; checkbox.indeterminate = preservedCbState.indeterminate; } else { checkbox.checked = false; checkbox.indeterminate = false; } checkbox.disabled = item?.isExcluded || isEffectivelyEmpty; contentDiv.appendChild(checkbox);
        if (hasVisibleChildren) { const collapseButton = createCollapseButton(); contentDiv.appendChild(collapseButton); }
        else { const indentSpacer = document.createElement('span'); indentSpacer.className = 'inline-block w-5 mr-1 flex-shrink-0'; contentDiv.appendChild(indentSpacer); }
        appendIcon(contentDiv, 'folder', item?.isExcluded ? 'text-gray-500' : 'text-blue-400');
        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'node-name font-medium text-sm text-gray-200 align-middle cursor-default mr-1'; contentDiv.appendChild(nameSpan);
        const countSpan = document.createElement('span'); countSpan.textContent = `(${dirInfo.files}${showExcludedFiles && dirInfo.excludedFiles > 0 ? '/' + dirInfo.excludedFiles + 'ex' : ''}, ${formatBytes(dirInfo.totalSize)})`; countSpan.className = 'text-xs text-gray-500 align-middle ml-1 flex-shrink-0'; if (!isEffectivelyEmpty) contentDiv.appendChild(countSpan);
        const indexOnlyControl = document.createElement('span'); indexOnlyControl.className = 'index-only-control ml-2'; const indexOnlyCheckbox = document.createElement('input'); indexOnlyCheckbox.type = 'checkbox'; indexOnlyCheckbox.className = 'index-only-checkbox'; indexOnlyCheckbox.id = `dir-index-only-${fullPath.replace(/[^a-zA-Z0-9_-]/g, '-')}`; if (preservedCbState) { indexOnlyCheckbox.checked = preservedCbState.indexOnlyDir || false; indexOnlyCheckbox.indeterminate = preservedCbState.indexOnlyDirIndeterminate || false; } indexOnlyCheckbox.disabled = item?.isExcluded || isEffectivelyEmpty; const indexOnlyLabel = document.createElement('label'); indexOnlyLabel.htmlFor = indexOnlyCheckbox.id; indexOnlyLabel.textContent = 'Index Only'; indexOnlyLabel.className = 'ml-1 text-xs text-teal-400 align-middle cursor-pointer'; indexOnlyControl.appendChild(indexOnlyCheckbox); indexOnlyControl.appendChild(indexOnlyLabel); contentDiv.appendChild(indexOnlyControl);
        const bookmarkButton = createBookmarkButton(fullPath); bookmarkButton.classList.add('ml-auto', 'mr-1'); contentDiv.appendChild(bookmarkButton);
        if (!hasVisibleChildren) { checkbox.disabled = true; indexOnlyCheckbox.disabled = true; }
    }

    function createFileNodeContent(li, contentDiv, name, item, fullPath, level, checkboxStateMap) {
        const isNodeExcluded = item?.isExcluded || false;
        const cleanPath = fullPath;
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.className = 'mr-1.5 file-checkbox align-middle apex-checkbox flex-shrink-0'; checkbox.value = JSON.stringify({ path: cleanPath, urlType: item.urlType, url: item.url, size: item.size });
        const indexOnlyControl = document.createElement('span'); indexOnlyControl.className = 'index-only-control ml-2 inline-flex items-center flex-shrink-0'; const indexOnlyCheckbox = document.createElement('input'); indexOnlyCheckbox.className = 'index-only-checkbox align-middle apex-checkbox';
        const preservedCbState = checkboxStateMap.get(cleanPath);
        if (preservedCbState) { checkbox.checked = preservedCbState.checked; indexOnlyCheckbox.checked = preservedCbState.indexOnly || false; }
        else { const defaultExts = getCurrentDefaultExtensions(); const nameLower = name.toLowerCase(); const parts = nameLower.split('.'); let extOrName = ''; if (nameLower === 'dockerfile') { extOrName = 'dockerfile'; } else if (parts.length > 1) { extOrName = '.' + parts.pop(); } checkbox.checked = !isNodeExcluded && defaultExts.includes(extOrName); indexOnlyCheckbox.checked = false; }
        checkbox.disabled = isNodeExcluded; contentDiv.appendChild(checkbox);
        const indentSpacer = document.createElement('span'); indentSpacer.className = 'inline-block w-5 mr-1 flex-shrink-0'; contentDiv.appendChild(indentSpacer);
        const iconName = getIconForFile(name); appendIcon(contentDiv, iconName, isNodeExcluded ? 'text-gray-600' : 'text-sky-400');
        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'node-name text-sm text-gray-300 align-middle cursor-default mr-1'; contentDiv.appendChild(nameSpan);
        const sizeSpan = document.createElement('span'); sizeSpan.textContent = formatBytes(item.size); sizeSpan.className = 'text-xs text-gray-500 align-middle ml-2 flex-shrink-0'; contentDiv.appendChild(sizeSpan);
        const uniqueId = `index-only-${cleanPath.replace(/[^a-zA-Z0-9_-]/g, '-')}`; indexOnlyCheckbox.type = 'checkbox'; indexOnlyCheckbox.id = uniqueId;
        indexOnlyCheckbox.disabled = isNodeExcluded;
        indexOnlyControl.appendChild(indexOnlyCheckbox);
        const indexOnlyLabel = document.createElement('label'); indexOnlyLabel.htmlFor = uniqueId; indexOnlyLabel.textContent = 'Index Only'; indexOnlyLabel.className = 'ml-1 text-xs text-teal-400 align-middle cursor-pointer'; indexOnlyControl.appendChild(indexOnlyLabel); contentDiv.appendChild(indexOnlyControl);
        const bookmarkButton = createBookmarkButton(cleanPath); bookmarkButton.classList.add('ml-auto', 'mr-1');
        contentDiv.appendChild(bookmarkButton);
        const updateVisualState = () => { const parentLi = contentDiv.closest('li.file-node'); if (parentLi) parentLi.classList.toggle('file-selected', checkbox.checked && !isNodeExcluded); }; updateVisualState();
        checkbox.addEventListener('change', function (event) { if (this.disabled) return; playSound(this.checked ? 'toggle_on' : 'toggle_off', 0.6); updateVisualState(); updateParentCheckboxState(this); updateExtensionCardStateFromData(name); updateVisualization(); });
        indexOnlyCheckbox.addEventListener('change', function (event) { if (this.disabled) return; playSound(this.checked ? 'toggle_on' : 'toggle_off', 0.5); updateParentCheckboxState(checkbox); updateParentDirectoryIndexOnlyCheckboxState(li); updateExtensionCardStateFromData(name); updateVisualization(); });
        if (!preservedCbState && (checkbox.checked || indexOnlyCheckbox.checked) && !isNodeExcluded) { setTimeout(() => { updateParentCheckboxState(checkbox); updateParentDirectoryIndexOnlyCheckboxState(li); updateExtensionCardStateFromData(name); }, 0); }
        if (!isNodeExcluded) { const extParts = name.split('.'); const extension = extParts.length > 1 ? extParts.pop().toLowerCase() : '[no extension]'; if (!currentExtensionData[extension]) { currentExtensionData[extension] = { count: 0, checkbox: null, fileCheckboxes: [], fileNodes: [] }; } currentExtensionData[extension].count++; currentExtensionData[extension].fileCheckboxes.push(checkbox); currentExtensionData[extension].fileNodes.push(li); }
        nameSpan.addEventListener('mouseover', (e) => { clearPreviewTimeout(); const fileDataForPreview = { path: cleanPath, urlType: item.urlType, url: item.url, size: item.size }; debouncedShowPreview(e, fileDataForPreview); });
        nameSpan.addEventListener('mouseout', () => { clearPreviewTimeout(); previewTimeout = setTimeout(hideFilePreview, 100); });
        if (ui.filePreviewPopup) { ui.filePreviewPopup.addEventListener('mouseover', clearPreviewTimeout); ui.filePreviewPopup.addEventListener('mouseout', () => { previewTimeout = setTimeout(hideFilePreview, 100); }); }
    }

    function createCollapseButton() { const button = document.createElement('button'); button.type = 'button'; button.className = 'mr-1 p-0 text-gray-500 hover:text-gray-300 focus:outline-none align-middle tree-collapse-btn bg-transparent border-none cursor-pointer flex-shrink-0'; button.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>'; button.setAttribute('aria-expanded', 'true'); return button; }
    function appendIcon(element, iconName, colorClass = '') { const icon = document.createElement('i'); icon.setAttribute('data-lucide', iconName); icon.className = `inline-block w-4 h-4 mr-1.5 align-middle flex-shrink-0 ${colorClass}`; element.appendChild(icon); }
    function updateCollapseIcon(button, isHidden) { const icon = button.querySelector('[data-lucide]'); if (icon) icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down'); button.setAttribute('aria-expanded', isHidden ? 'false' : 'true'); }
    function addDirectoryCheckboxListener(checkbox, childrenUl) {
        checkbox.addEventListener('change', function (event) {
            if (event.isTrigger || this.disabled) { return; }
            const isChecked = this.checked; playSound(isChecked ? 'toggle_on' : 'toggle_off');
            const descendantCheckboxes = childrenUl.querySelectorAll('li:not(.excluded-node) > .tree-node-content > input.file-checkbox:not(:disabled)');
            descendantCheckboxes.forEach(descendantBox => { if (descendantBox.checked !== isChecked || descendantBox.indeterminate) { descendantBox.checked = isChecked; descendantBox.indeterminate = false; const changeEvent = new Event('change', { bubbles: true }); changeEvent.isTrigger = true; descendantBox.dispatchEvent(changeEvent); } });
            const descendantIndexOnly = childrenUl.querySelectorAll('li:not(.excluded-node) > .tree-node-content .index-only-checkbox:not(:disabled)');
            descendantIndexOnly.forEach(idxCb => { if (idxCb.checked) { idxCb.checked = false; } });
            updateParentCheckboxState(this);
            const parentLi = this.closest('li');
            if (parentLi) { updateParentDirectoryIndexOnlyCheckboxState(parentLi); }
            updateAllExtensionCardStates();
            updateVisualization();
        });
    }

    function addDirectoryIndexOnlyCheckboxListener(checkbox, childrenUl) {
        checkbox.addEventListener('change', function (event) {
            if (event.isTrigger || this.disabled) return;
            const isIndexOnly = this.checked;
            this.indeterminate = false;
            playSound(isIndexOnly ? 'toggle_on' : 'toggle_off', 0.8);
            const fileCheckboxes = childrenUl.querySelectorAll('li.file-node:not(.excluded-node) > .tree-node-content > input.file-checkbox:not(:disabled)');
            const indexOnlyCheckboxes = childrenUl.querySelectorAll('li.file-node:not(.excluded-node) > .tree-node-content .index-only-checkbox:not(:disabled)');
            if (isIndexOnly) {
                fileCheckboxes.forEach(cb => { cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true })); });
                indexOnlyCheckboxes.forEach(cb => { cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); });
            } else {
                indexOnlyCheckboxes.forEach(cb => { cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true })); });
            }
            const parentLi = this.closest('li.directory-node');
            if (parentLi) { const parentMainCheckbox = parentLi.querySelector(':scope > .tree-node-content > .directory-checkbox'); if (parentMainCheckbox) { updateParentCheckboxState(parentMainCheckbox); } updateParentDirectoryIndexOnlyCheckboxState(parentLi); }
            updateAllExtensionCardStates(); updateVisualization();
        });
    }
    function addCollapseButtonListener(collapseButton, childrenUl) {
        collapseButton.addEventListener('click', function (e) {
            e.stopPropagation();
            const isHidden = childrenUl.classList.toggle('hidden');
            playSound(isHidden ? 'tree_collapse' : 'tree_expand', 0.6);
            updateCollapseIcon(this, isHidden);
            if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [this], attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide error on collapse:", e) } }
        });
    }

    function createExtensionFilters(extensionData, extContainer) {
        extContainer.innerHTML = ''; const sortedExtensions = Object.entries(extensionData).filter(([ext, data]) => data.count > 0).sort(([extA, dataA], [extB, dataB]) => { const diff = dataB.count - dataA.count; return diff !== 0 ? diff : extA.localeCompare(extB); }); if (sortedExtensions.length === 0) { extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No selectable extensions found.</p>'; return; } const gridDiv = document.createElement('div'); gridDiv.className = 'extension-grid'; extContainer.appendChild(gridDiv); sortedExtensions.forEach(([extension, data]) => {
            const cardDiv = document.createElement('div'); cardDiv.className = 'extension-card'; cardDiv.dataset.extension = extension; cardDiv.role = 'checkbox'; cardDiv.tabIndex = 0; cardDiv.title = `Toggle selection for ${extension} files`; cardDiv.setAttribute('aria-checked', 'false'); const stateIconEl = document.createElement('i'); stateIconEl.className = 'state-icon'; stateIconEl.setAttribute('data-lucide', 'square'); cardDiv.appendChild(stateIconEl); const fileTypeIconName = getIconForFile(`file.${extension === '[no extension]' ? 'txt' : extension.replace('.', '')}`); const fileTypeIconEl = document.createElement('i'); fileTypeIconEl.className = 'file-type-icon'; fileTypeIconEl.setAttribute('data-lucide', fileTypeIconName); cardDiv.appendChild(fileTypeIconEl); const nameSpan = document.createElement('span'); nameSpan.className = 'ext-name'; nameSpan.textContent = extension; if (extension.length > 10) { nameSpan.classList.add('long-extension-name'); } nameSpan.id = `ext-name-${extension.replace(/[^a-zA-Z0-9]/g, '-')}`; cardDiv.setAttribute('aria-labelledby', nameSpan.id); cardDiv.appendChild(nameSpan); const countSpan = document.createElement('span'); countSpan.className = 'ext-count'; countSpan.textContent = `(${data.count})`; cardDiv.appendChild(countSpan); data.cardElement = cardDiv; cardDiv.addEventListener('click', function () {
                if (this.classList.contains('disabled')) return;
                const currentStateIsChecked = this.getAttribute('aria-checked') === 'true';
                const nextCheckedState = !currentStateIsChecked;
                playSound(nextCheckedState ? 'toggle_on' : 'toggle_off');
                let changed = false;
                data.fileCheckboxes.forEach(fileCheckbox => { if (!fileCheckbox.disabled) { if (fileCheckbox.checked !== nextCheckedState || fileCheckbox.indeterminate) { fileCheckbox.checked = nextCheckedState; fileCheckbox.indeterminate = false; const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; fileCheckbox.dispatchEvent(ev); changed = true; } } });
                if (changed) updateVisualization();
                updateExtensionCardState(extension);
            }); cardDiv.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cardDiv.click(); } }); gridDiv.appendChild(cardDiv); updateExtensionCardState(extension);
        });
    }
    const rootEntries = Object.entries(directoryStructure).sort(([nameA, itemA], [nameB, itemB]) => { const isDirA = typeof itemA === 'object' && !itemA?.type; const isDirB = typeof itemB === 'object' && !itemB?.type; if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); });
    rootEntries.forEach(([name, item]) => createTreeNode(name, item, rootUl, '', 0));
    createExtensionFilters(currentExtensionData, extContainer);
    if (typeof lucide !== 'undefined') { try { const nodes = [container, extContainer].filter(el => el?.hasChildNodes()); if (nodes.length > 0) lucide.createIcons({ nodes, attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide error during final tree render:", e) } }
}

export function captureTreeState() {
    const expansionState = new Map(); const checkboxState = new Map(); if (!ui.directoryStructureDiv) return { expansionState, checkboxState };
    ui.directoryStructureDiv.querySelectorAll('li.directory-node').forEach(dirLi => {
        const path = dirLi.dataset.fullPath; if (!path) return;
        const childrenUl = dirLi.querySelector(':scope > ul.tree-folder-ul'); const isExpanded = childrenUl ? !childrenUl.classList.contains('hidden') : true; expansionState.set(path, isExpanded);
        const mainCb = dirLi.querySelector(':scope > .tree-node-content > .directory-checkbox');
        const indexOnlyCb = dirLi.querySelector(':scope > .tree-node-content > .index-only-control > .index-only-checkbox');
        if (mainCb) { const state = { checked: mainCb.checked, indeterminate: mainCb.indeterminate, indexOnlyDir: indexOnlyCb?.checked ?? false, indexOnlyDirIndeterminate: indexOnlyCb?.indeterminate ?? false }; checkboxState.set(path, state); }
    });
    ui.directoryStructureDiv.querySelectorAll('li.file-node > .tree-node-content > input.file-checkbox').forEach(cb => {
        const li = cb.closest('li'); let key;
        try { key = JSON.parse(cb.value).path; } catch (e) { key = li?.dataset.fullPath; }
        if (key) { const idxCb = li.querySelector('.index-only-checkbox'); const state = { checked: cb.checked, indeterminate: false, indexOnly: idxCb ? idxCb.checked : false }; checkboxState.set(key, state); }
    });
    return { expansionState, checkboxState };
}

export function displayFilteredTree(processedTree, preservedState = null) {
    const treeContainer = ui.directoryStructureDiv; const extContainer = ui.extensionFiltersContent; if (!treeContainer || !extContainer) { console.error("Missing tree/extension containers"); return; }
    treeContainer.innerHTML = ''; extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">Processing...</p>';
    const { showExcludedFiles, currentRawTree, showBookmarksOnly } = getState();
    const hasFiles = currentRawTree?.length > 0;
    const validProcessedTree = Array.isArray(processedTree) ? processedTree : [];
    const displayTree = showExcludedFiles ? validProcessedTree : validProcessedTree.filter(item => !item?.isExcluded);
    if (!hasFiles) { treeContainer.innerHTML = `<p class="text-sm text-center p-4">Load a project first.</p>`; extContainer.innerHTML = '<p class="text-sm p-1">No extensions found.</p>'; hideElement(ui.generateTextButton); hideElement(ui.treeControlsDiv); hideElement(ui.toggleBookmarksOnlyBtn); }
    else if (displayTree.length === 0 && !showBookmarksOnly) { treeContainer.innerHTML = `<p class="text-sm text-center p-4">No files remaining after filters.</p>`; extContainer.innerHTML = '<p class="text-sm p-1">No extensions found.</p>'; showElement(ui.generateTextButton, 'flex'); showElement(ui.treeControlsDiv); showElement(ui.toggleBookmarksOnlyBtn); }
    else {
        renderDirectoryStructureInternal(displayTree, treeContainer, extContainer, preservedState);
        if (treeContainer.querySelector('li')) { showElement(ui.generateTextButton, 'flex'); showElement(ui.treeControlsDiv); showElement(ui.toggleBookmarksOnlyBtn); }
        else if (showBookmarksOnly) { hideElement(ui.generateTextButton); showElement(ui.treeControlsDiv); showElement(ui.toggleBookmarksOnlyBtn); }
    }
    const panelBtns = [ui.commonExclusionsBtn, ui.customPatternsBtn, ui.sizeFiltersBtn, ui.outputOptionsBtn, ui.extensionFiltersBtn, ui.presetsConfigBtn, ui.defaultSelectionBtn, ui.promptStudioBtn, ui.sizeOptimizerBtn];
    panelBtns.forEach(btn => { if (btn) { if (hasFiles) showElement(btn, 'inline-flex'); else hideElement(btn); } });
    if (ui.resetSettingsBtn) showElement(ui.resetSettingsBtn, 'inline-flex');
    if (typeof lucide !== 'undefined' && ui.appContainer) { try { lucide.createIcons({ nodes: [ui.appContainer], attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide final render error:", e) } }
}

export function getSelectedFiles() {
    if (!ui.directoryStructureDiv) return []; const selectedData = [];
    const allFileNodes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node)');
    allFileNodes.forEach(node => {
        const mainCheckbox = node.querySelector(':scope > .tree-node-content > input.file-checkbox'); const indexOnlyCheckbox = node.querySelector(':scope .index-only-checkbox');
        if (mainCheckbox && indexOnlyCheckbox) { if (mainCheckbox.checked || indexOnlyCheckbox.checked) { try { const fileInfo = JSON.parse(mainCheckbox.value); fileInfo.indexOnly = indexOnlyCheckbox.checked; selectedData.push(fileInfo); } catch (e) { console.error("Error parsing checkbox value for selected file:", e, mainCheckbox.value); } } }
    });
    return selectedData;
}

export function toggleAllFolders(expand) {
    if (!ui.directoryStructureDiv) return;
    const uls = ui.directoryStructureDiv.querySelectorAll('li.directory-node > ul.tree-folder-ul');
    const btns = ui.directoryStructureDiv.querySelectorAll('li.directory-node > .tree-node-content > button.tree-collapse-btn');
    function _updIcon(btn, hidden) { const icon = btn.querySelector('[data-lucide]'); if (icon) icon.setAttribute('data-lucide', hidden ? 'chevron-right' : 'chevron-down'); btn.setAttribute('aria-expanded', hidden ? 'false' : 'true'); }
    uls.forEach(ul => ul.classList.toggle('hidden', !expand));
    btns.forEach(btn => _updIcon(btn, !expand));
    if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: Array.from(btns), attrs: { 'stroke-width': 1.5 } }); } catch (e) { console.error("Lucide toggle error:", e) } }
}

export function toggleSelectAllFiles(select) {
    if (!ui.directoryStructureDiv) return;
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > .tree-node-content > input[type="checkbox"]:not(:disabled)'); let changed = false;
    checkboxes.forEach(cb => {
        const isIndexOnly = cb.classList.contains('index-only-checkbox');
        if (isIndexOnly && select) { if (cb.checked) { cb.checked = false; changed = true; } }
        else if (!isIndexOnly) { if (cb.checked !== select || cb.indeterminate) { cb.checked = select; cb.indeterminate = false; const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; cb.dispatchEvent(ev); changed = true; } }
    });
    if (changed) { updateAllExtensionCardStates(); updateVisualization(); }
}

export function handleSelectByPattern(selectState) {
    if (!ui.directoryStructureDiv || !ui.patternInput) return; const pattern = ui.patternInput.value.trim(); if (!pattern) { playSound('ui_error', 0.7); ui.patternInput.focus(); ui.patternInput.placeholder = "Enter pattern!"; setTimeout(() => { if (ui.patternInput) ui.patternInput.placeholder = "Pattern..."; }, 2000); return; }
    playSound('click_confirm');
    const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > .tree-node-content > input.file-checkbox:not(:disabled)'); let changed = false;
    fileCheckboxes.forEach(checkbox => { try { const d = JSON.parse(checkbox.value); if (matchesPattern(d.path, pattern)) { if (checkbox.checked !== selectState) { checkbox.checked = selectState; checkbox.indeterminate = false; const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; checkbox.dispatchEvent(ev); changed = true; } } } catch (e) { console.error("Error during pattern selection:", e); } });
    const btn = selectState ? ui.selectPatternBtn : ui.deselectPatternBtn;
    if (!changed) { showTemporaryFeedback(btn, `No changes for "${pattern}"`, 1500); }
    else { updateAllExtensionCardStates(); updateVisualization(); showTemporaryFeedback(btn, `<i data-lucide="check" class="w-4 h-4"></i> Done`, 1000); }
}

export function invertSelection() {
    if (!ui.directoryStructureDiv) return;
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > .tree-node-content > input.file-checkbox:not(:disabled)'); let changed = false;
    checkboxes.forEach(cb => { cb.checked = !cb.checked; cb.indeterminate = false; const li = cb.closest('li.file-node'); if (li) { li.classList.toggle('file-selected', cb.checked); const indexOnlyCb = li.querySelector('.index-only-checkbox'); if (indexOnlyCb) { indexOnlyCb.disabled = !cb.checked; if (indexOnlyCb.disabled) indexOnlyCb.checked = false; } } changed = true; });
    if (changed) { const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > .tree-node-content > input[type="checkbox"]:not(:disabled)'); fileCheckboxes.forEach(updateParentCheckboxState); updateAllExtensionCardStates(); updateVisualization(); }
}

export async function copySelectedPaths() {
    const selectedFiles = getSelectedFiles(); if (selectedFiles.length === 0) return Promise.resolve("No paths copied");
    const paths = selectedFiles.map(f => f.path).sort().join('\n');
    return copyToClipboard(paths).then(() => "Selected Paths Copied").catch(err => { console.error("Failed to copy paths:", err); alert('Failed to copy paths automatically.'); return "Error Copying Paths"; });
}

export function selectInverseCommonExclusions() {
    if (!ui.directoryStructureDiv) return;
    playSound('click_subtle');
    const commonPatterns = [".git/", ".idea/", ".vscode/", "node_modules/", "vendor/", "__pycache__/", "target/", "build/", "dist/", ".venv/", "venv/", "env/", "coverage/", "logs/", "tmp/", ".DS_Store", "Thumbs.db"];
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > .tree-node-content > input.file-checkbox:not(:disabled)'); let changed = false;
    checkboxes.forEach(cb => { try { const fileData = JSON.parse(cb.value); const path = fileData.path; let shouldBeExcluded = false; for (const pattern of commonPatterns) { if (utilMatchesPattern(path, pattern)) { shouldBeExcluded = true; break; } } const targetState = !shouldBeExcluded; if (cb.checked !== targetState) { cb.checked = targetState; cb.indeterminate = false; const li = cb.closest('li.file-node'); if (li) { li.classList.toggle('file-selected', cb.checked); const indexOnlyCb = li.querySelector('.index-only-checkbox'); if (indexOnlyCb) { indexOnlyCb.disabled = !cb.checked; if (indexOnlyCb.disabled) indexOnlyCb.checked = false; } } changed = true; } } catch (e) { console.error("Error during inverse common selection:", e, cb.value); } });
    if (changed) { const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > .tree-node-content > input[type="checkbox"]:not(:disabled)'); fileCheckboxes.forEach(updateParentCheckboxState); updateAllExtensionCardStates(); updateVisualization(); }
}

export function selectFilesBySize(comparison, sizeKB) {
    if (!ui.directoryStructureDiv || isNaN(sizeKB) || sizeKB < 0) return 0; const sizeBytes = sizeKB * 1024; const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > .tree-node-content > input.file-checkbox:not(:disabled)'); let changedCount = 0;
    checkboxes.forEach(cb => { try { const fileData = JSON.parse(cb.value); const fileSize = fileData.size || 0; let shouldBeSelected = false; if (comparison === 'greater' && fileSize > sizeBytes) { shouldBeSelected = true; } else if (comparison === 'less' && fileSize < sizeBytes) { shouldBeSelected = true; } if (cb.checked !== shouldBeSelected) { cb.checked = shouldBeSelected; cb.indeterminate = false; const li = cb.closest('li.file-node'); if (li) { li.classList.toggle('file-selected', cb.checked); const indexOnlyCb = li.querySelector('.index-only-checkbox'); if (indexOnlyCb) { indexOnlyCb.disabled = !cb.checked; if (indexOnlyCb.disabled) indexOnlyCb.checked = false; } } changedCount++; } } catch (e) { console.error("Error during size selection:", e, cb.value); } });
    if (changedCount > 0) { const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > .tree-node-content > input[type="checkbox"]:not(:disabled)'); fileCheckboxes.forEach(updateParentCheckboxState); updateAllExtensionCardStates(); updateVisualization(); } return changedCount;
}

export function deselectEmptyFiles() {
    if (!ui.directoryStructureDiv) return 0; const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > .tree-node-content > input.file-checkbox:checked:not(:disabled)'); let changedCount = 0;
    checkboxes.forEach(cb => { try { const fileData = JSON.parse(cb.value); const fileSize = fileData.size || 0; if (fileSize === 0) { cb.checked = false; cb.indeterminate = false; const li = cb.closest('li.file-node'); if (li) { li.classList.toggle('file-selected', false); const indexOnlyCb = li.querySelector('.index-only-checkbox'); if (indexOnlyCb) { indexOnlyCb.checked = false; indexOnlyCb.disabled = true; } } changedCount++; } } catch (e) { console.error("Error during empty file deselection:", e, cb.value); } });
    if (changedCount > 0) { const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > .tree-node-content > input[type="checkbox"]:not(:disabled)'); fileCheckboxes.forEach(updateParentCheckboxState); updateAllExtensionCardStates(); updateVisualization(); } return changedCount;
}

export function updateFileSelectionState(filesToIncludePaths, filesToIndexOnlyPaths, updateAllParents = false) {
    if (!ui.directoryStructureDiv) return;
    const involvedPaths = new Set([...filesToIncludePaths, ...filesToIndexOnlyPaths]); const relevantFileNodes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node)'); let changed = false;
    relevantFileNodes.forEach(li => {
        const mainCb = li.querySelector(':scope > .tree-node-content > input.file-checkbox'); const indexOnlyCb = li.querySelector(':scope .index-only-checkbox'); if (!mainCb || !indexOnlyCb) return;
        try {
            const fileData = JSON.parse(mainCb.value); const path = fileData.path;
            if (involvedPaths.has(path)) {
                let targetChecked = false; let targetIndexOnly = false; let markedByOptimizer = false;
                if (filesToIncludePaths.has(path)) { targetChecked = true; targetIndexOnly = false; }
                else if (filesToIndexOnlyPaths.has(path)) { targetChecked = true; targetIndexOnly = true; markedByOptimizer = true; }
                if (mainCb.checked !== targetChecked || indexOnlyCb.checked !== targetIndexOnly) {
                    mainCb.checked = targetChecked; mainCb.indeterminate = false; indexOnlyCb.checked = targetIndexOnly;
                    li.classList.toggle('file-selected', targetChecked);
                    if (markedByOptimizer) { li.dataset.optimizerIndexed = 'true'; } else { delete li.dataset.optimizerIndexed; }
                    const ev = new Event('change', { bubbles: true }); ev.isTrigger = true; mainCb.dispatchEvent(ev);
                    changed = true;
                }
            }
        } catch (e) { console.error("Error updating checkbox state during optimization:", e, mainCb.value); }
    });
    if (changed || updateAllParents) {
        if (updateAllParents) {
            const allFileNodes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node)');
            const uniqueParentLis = new Set();
            allFileNodes.forEach(li => {
                const parentUl = li.closest('ul.tree-folder-ul');
                if (parentUl) {
                    const parentLi = parentUl.closest('li.directory-node');
                    if (parentLi) uniqueParentLis.add(parentLi);
                }
            });
            uniqueParentLis.forEach(parentLi => { updateParentDirectoryIndexOnlyCheckboxState(parentLi); });
        }
        updateAllExtensionCardStates(); updateVisualization(); console.log("Tree state update complete post-optimization.");
    }
}

export function revertIndexOnlyForSelected() {
    if (!ui.directoryStructureDiv) return; const optimizerIndexedItems = ui.directoryStructureDiv.querySelectorAll('li.file-node[data-optimizer-indexed="true"]:not(.excluded-node)'); let changed = false; let revertedCount = 0;
    optimizerIndexedItems.forEach(li => { const mainCb = li.querySelector(':scope > .tree-node-content > input.file-checkbox'); const indexOnlyCb = li.querySelector(':scope .index-only-checkbox'); if (mainCb && !mainCb.disabled && mainCb.checked && indexOnlyCb && indexOnlyCb.checked) { indexOnlyCb.checked = false; delete li.dataset.optimizerIndexed; changed = true; revertedCount++; } else if (mainCb && !mainCb.disabled && !mainCb.checked && indexOnlyCb) { delete li.dataset.optimizerIndexed; } });
    if (changed) { updateVisualization(); console.log(`Index Only revert complete. Reverted ${revertedCount} file(s).`); if (ui.revertIndexOnlyBtn) showTemporaryFeedback(ui.revertIndexOnlyBtn, `<i data-lucide="check"></i> Reverted ${revertedCount}!`, 1500); }
    else { if (ui.revertIndexOnlyBtn) showTemporaryFeedback(ui.revertIndexOnlyBtn, 'Nothing to revert', 1500); }
}