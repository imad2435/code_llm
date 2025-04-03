/* eslint-disable no-undef */
// File: code_llm/js/ui/treeView.js
import * as ui from '../uiElements.js';
import { formatBytes, getIconForFile, sortContents, matchesPattern } from '../utils.js';
import { showElement, hideElement } from './helpers.js';
import { getState } from '../state.js';


function buildStructureAndCounts(flatTree) {
    const structure = {};
    const counts = {};

    flatTree.forEach(item => {
        if (item.isExcluded) return;
        const pathParts = item.path.split('/').filter(Boolean);
        let currentPath = '';
        for (let i = 0; i < pathParts.length - 1; i++) {
            currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i];
            if (!counts[currentPath]) counts[currentPath] = { files: 0, totalSize: 0 };
        }
        if (pathParts.length > 0 && !counts[""]) counts[""] = { files: 0, totalSize: 0 };
    });

    // Build structure and aggregate counts for included items
    flatTree.forEach(item => {
        const pathParts = item.path.split('/').filter(Boolean);
        let currentLevel = structure;
        let currentPath = '';
        pathParts.forEach((part, index) => {
            const isLastPart = index === pathParts.length - 1;
            if (isLastPart) {
                // Store the item regardless of exclusion status for structure
                currentLevel[part] = item;
                if (!item.isExcluded) {
                    const parentPath = pathParts.slice(0, -1).join('/');
                    if (counts[parentPath] !== undefined) {
                        counts[parentPath].files += 1;
                        counts[parentPath].totalSize += (item.size || 0);
                    }
                    // Handle root files
                    else if (parentPath === "" && pathParts.length === 1) {
                        if (!counts[""]) counts[""] = { files: 0, totalSize: 0 }; // Should exist from init loop
                        counts[""].files += 1;
                        counts[""].totalSize += (item.size || 0);
                    }
                }
            } else {
                if (!currentLevel[part]) currentLevel[part] = {};
                if (typeof currentLevel[part] !== 'object' || currentLevel[part] === null || currentLevel[part].type === 'blob') {
                    if (currentLevel[part]?.type !== 'blob') {
                        currentLevel[part] = {};
                    } else {
                        console.warn(`Path conflict: Directory and file share name '${part}'`);
                    }
                }
                if (typeof currentLevel[part] === 'object' && currentLevel[part] !== null && !currentLevel[part].type) {
                    currentLevel = currentLevel[part];
                }
                currentPath = currentPath ? `${currentPath}/${part}` : part;
                if (!counts[currentPath]) counts[currentPath] = { files: 0, totalSize: 0 };
            }
        });
    });

    // Aggregate counts up the tree (only for included files)
    const sortedPaths = Object.keys(counts).sort((a, b) => b.split('/').length - a.split('/').length);
    sortedPaths.forEach(path => {
        if (path === "") return;
        const parts = path.split('/');
        if (parts.length > 0) {
            const parentPath = parts.slice(0, -1).join('/');
            if (counts[parentPath] !== undefined) {
                counts[parentPath].files += counts[path].files;
                counts[parentPath].totalSize += counts[path].totalSize;
            }
        }
    });

    return { structure, counts };
}

function renderDirectoryStructureInternal(tree, container, extContainer) {
    tree = Array.isArray(tree) ? tree : [];
    container.innerHTML = '';
    extContainer.innerHTML = '';
    if (tree.length === 0) {
        container.innerHTML = '<p class="text-gray-500 p-4">No files to display.</p>';
        extContainer.innerHTML = '<p class="text-sm text-gray-500">No extensions.</p>';
        return;
    }
    const rootUl = document.createElement('ul');
    rootUl.className = 'list-none p-0 m-0';
    container.appendChild(rootUl);
    const commonExtensions = ['.js', '.py', '.java', '.c', '.cpp', '.h', '.hpp', '.cs', '.html', '.css', '.scss', '.ts', '.tsx', '.jsx', '.rb', '.php', '.go', '.rs', '.swift', '.kt', '.md', '.json', '.yaml', '.yml', '.xml', '.sh', '.txt'];
    const extensionCheckboxes = {};
    const { structure: directoryStructure, counts: dirCounts } = buildStructureAndCounts(tree);

    function createTreeNode(name, item, parentUl, currentPath = '', level = 0) {
        const li = document.createElement('li');
        li.className = 'my-1';
        const fullPath = currentPath ? `${currentPath}/${name}` : name;
        const isDirectory = typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob');

        if (isDirectory) createDirectoryNode(li, name, item, parentUl, fullPath, level);
        else if (item?.type === 'blob') createFileNode(li, name, item, level);
        else console.warn(`Skipping invalid item: ${name} at ${currentPath}`);

        if (item?.isExcluded) {
            li.classList.add('excluded-node');
        }

        if (li.hasChildNodes()) parentUl.appendChild(li);
    }
    function createDirectoryNode(li, name, item, parentUl, fullPath, level) {
        // dirInfo reflects counts of *included* files within this directory path
        const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0 };
        const isEmpty = dirInfo.files === 0;
        const isNodeExcluded = item?.isExcluded || false;

        li.classList.add('directory-node');
        if (isEmpty && !isNodeExcluded) li.classList.add('empty-folder');

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-2 directory-checkbox align-middle';
        checkbox.checked = false;
        checkbox.indeterminate = false;
        checkbox.disabled = isNodeExcluded;
        li.appendChild(checkbox);

        const collapseButton = createCollapseButton();
        collapseButton.classList.add('tree-collapse-btn');

        li.appendChild(collapseButton);

        appendIcon(li, 'folder', isEmpty ? 'text-yellow-400 opacity-60' : 'text-yellow-600');

        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'font-medium text-gray-700 align-middle';
        li.appendChild(nameSpan);

        const countSpan = document.createElement('span');
        countSpan.textContent = `(${dirInfo.files} file${dirInfo.files !== 1 ? 's' : ''}, ${formatBytes(dirInfo.totalSize)})`;
        countSpan.className = 'file-count align-middle';
        li.appendChild(countSpan);

        const ul = document.createElement('ul');
        ul.className = 'ml-6 mt-1 pl-2 border-l border-gray-300 tree-folder-ul';
        li.appendChild(ul);

        const entries = Object.entries(item).sort(([nameA, itemA], [nameB, itemB]) => {
            const isItemADir = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
            const isItemBDir = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
            if (isItemADir && !isItemBDir) return -1;
            if (!isItemADir && isItemBDir) return 1;
            return nameA.localeCompare(nameB);
        });

        let hasIncludedChildren = false;
        for (const [childName, childItem] of entries) {
            createTreeNode(childName, childItem, ul, fullPath, level + 1);
            if (childItem && !childItem.isExcluded) {
                hasIncludedChildren = true;
            }
        }

        if (!hasIncludedChildren || isNodeExcluded) {
            checkbox.disabled = true;
        }

        addDirectoryCheckboxListener(checkbox, li);
        addCollapseButtonListener(collapseButton, ul);

        if (level > 1) {
            ul.classList.add('hidden');
            updateCollapseIcon(collapseButton, true);
        }
        setTimeout(() => updateParentCheckboxState(checkbox), 0);
    }
    function createFileNode(li, name, item, level) {
        const isNodeExcluded = item?.isExcluded || false;
        li.classList.add('file-node');

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-2 file-checkbox align-middle';
        const cleanPath = (item.path || '').replace(/\\/g, '/').replace(/^\//, '');
        checkbox.value = JSON.stringify({ path: cleanPath, urlType: item.urlType, url: item.url, size: item.size });
        const nameParts = name.split('.');
        const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '';
        const dotExtension = extension ? '.' + extension : '';

        checkbox.checked = !isNodeExcluded && commonExtensions.includes(dotExtension);
        checkbox.disabled = isNodeExcluded;

        if (extension && !isNodeExcluded) {
            if (!(extension in extensionCheckboxes)) extensionCheckboxes[extension] = { checkbox: null, children: [] };
            extensionCheckboxes[extension].children.push(checkbox);
        }

        li.appendChild(checkbox);
        const iconName = getIconForFile(name);
        appendIcon(li, iconName, 'text-blue-600');

        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'text-gray-600 align-middle'; li.appendChild(nameSpan);
        const sizeSpan = document.createElement('span'); sizeSpan.textContent = formatBytes(item.size); sizeSpan.className = 'file-size align-middle'; li.appendChild(sizeSpan);

        const indexOnlyControl = document.createElement('span');
        indexOnlyControl.className = 'index-only-control';
        const indexOnlyCheckbox = document.createElement('input');
        indexOnlyCheckbox.type = 'checkbox';
        indexOnlyCheckbox.className = 'index-only-checkbox align-middle';
        indexOnlyCheckbox.id = `index-only-${cleanPath.replace(/[^a-zA-Z0-9]/g, '-')}`;
        indexOnlyCheckbox.disabled = !checkbox.checked || isNodeExcluded;
        indexOnlyControl.appendChild(indexOnlyCheckbox);
        const indexOnlyLabel = document.createElement('label');
        indexOnlyLabel.textContent = 'Index Only';
        indexOnlyLabel.className = 'align-middle cursor-pointer';
        indexOnlyLabel.htmlFor = indexOnlyCheckbox.id;
        indexOnlyControl.appendChild(indexOnlyLabel);
        li.appendChild(indexOnlyControl);

        const updateVisualState = () => {
            li.classList.toggle('file-selected', checkbox.checked && !isNodeExcluded);
            indexOnlyCheckbox.disabled = isNodeExcluded || !checkbox.checked;
            if (indexOnlyCheckbox.disabled) {
                indexOnlyCheckbox.checked = false;
            }
        };
        updateVisualState();

        checkbox.addEventListener('change', function () {
            if (this.disabled) return;
            updateVisualState();
            updateParentCheckboxState(this);
            updateExtensionCheckboxState(extension);
        });

        if (checkbox.checked) { setTimeout(() => { updateParentCheckboxState(checkbox); updateExtensionCheckboxState(extension); }, 0); }
    }
    function createCollapseButton() { const button = document.createElement('button'); button.type = 'button'; button.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>'; button.className = 'mr-1 text-gray-500 hover:text-gray-700 focus:outline-none align-middle'; return button; } function appendIcon(element, iconName, colorClass = '') { const icon = document.createElement('i'); icon.setAttribute('data-lucide', iconName); icon.className = `inline-block w-4 h-4 mr-1 align-middle ${colorClass}`; element.appendChild(icon); }
    function addDirectoryCheckboxListener(checkbox, li) {
        checkbox.addEventListener('change', function (event) {
            if (event.isTrigger || this.disabled) return;
            const isChecked = this.checked;
            const childCheckboxes = li.querySelectorAll(':scope > ul input[type="checkbox"]:not(:disabled)');
            let stateChanged = false;
            childCheckboxes.forEach(childBox => {
                if (childBox.checked !== isChecked || childBox.indeterminate) {
                    childBox.checked = isChecked;
                    childBox.indeterminate = false;
                    const childLi = childBox.closest('li');
                    if (childLi?.classList.contains('file-node')) {
                        const indexOnlyCb = childLi.querySelector('.index-only-checkbox');
                        if (indexOnlyCb) indexOnlyCb.disabled = !isChecked;
                        if (!isChecked && indexOnlyCb) indexOnlyCb.checked = false;
                        childLi.classList.toggle('file-selected', isChecked);
                    }
                    stateChanged = true;
                }
            });
            if (stateChanged) {
                updateParentCheckboxState(this);
                updateAllExtensionCheckboxesStates();
            } else if (!this.indeterminate) {
                updateParentCheckboxState(this);
            }
        });
    }
    function addCollapseButtonListener(collapseButton, ul) { collapseButton.addEventListener('click', function () { const isHidden = ul.classList.toggle('hidden'); updateCollapseIcon(this, isHidden); if (typeof lucide !== 'undefined') lucide.createIcons(); }); } function updateCollapseIcon(button, isHidden) { const icon = button.querySelector('[data-lucide]'); if (icon) icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down'); }
    function updateParentCheckboxState(childCheckbox) {
        if (!childCheckbox || childCheckbox.disabled) return;
        const li = childCheckbox.closest('li');
        if (!li) return;
        const parentUl = li.parentElement;
        if (!parentUl?.classList.contains('tree-folder-ul')) return;
        const parentLi = parentUl.closest('li.directory-node');
        if (!parentLi) return;
        const parentCheckbox = parentLi.querySelector(':scope > input.directory-checkbox');
        if (!parentCheckbox || parentCheckbox.disabled) return;

        const siblingCheckboxes = Array.from(parentUl.querySelectorAll(':scope > li > input[type="checkbox"]:not(:disabled)'));

        if (siblingCheckboxes.length === 0) {
            parentCheckbox.checked = false;
            parentCheckbox.indeterminate = false;
            updateParentCheckboxState(parentCheckbox);
            return;
        }

        const checkedCount = siblingCheckboxes.filter(cb => cb.checked).length;
        const indeterminateCount = siblingCheckboxes.filter(cb => cb.indeterminate).length;
        const totalEnabledCount = siblingCheckboxes.length;

        let newCheckedState = false;
        let newIndeterminateState = false;

        if (indeterminateCount > 0) {
            newIndeterminateState = true;
        } else if (checkedCount === 0) {
            newCheckedState = false;
        } else if (checkedCount === totalEnabledCount) {
            newCheckedState = true;
        } else {
            newIndeterminateState = true;
        }

        if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) {
            parentCheckbox.checked = newCheckedState;
            parentCheckbox.indeterminate = newIndeterminateState;
            updateParentCheckboxState(parentCheckbox);
        }
    }
    function createExtensionCheckboxesContainer() {
        extContainer.innerHTML = '';
        const relevantExtensions = Object.entries(extensionCheckboxes).filter(([ext, data]) => data.children.some(cb => !cb.disabled));

        if (relevantExtensions.length === 0) {
            extContainer.innerHTML = '<p class="text-sm text-gray-500">No selectable extensions found.</p>';
            return;
        }
        const ul = document.createElement('ul');
        ul.className = 'list-none p-0 m-0 flex flex-wrap gap-x-4 gap-y-1';
        extContainer.appendChild(ul);

        const sortedExtensions = relevantExtensions.sort(([extA, dataA], [extB, dataB]) => {
            const countDiff = dataB.children.length - dataA.children.length;
            if (countDiff !== 0) return countDiff;
            return extA.localeCompare(extB);
        });

        sortedExtensions.forEach(([extension, data]) => {
            const li = document.createElement('li');
            li.className = 'inline-flex items-center';
            const extCheckbox = document.createElement('input');
            extCheckbox.type = 'checkbox';
            extCheckbox.className = 'mr-1 extension-filter-checkbox h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded';
            extCheckbox.value = extension;
            data.checkbox = extCheckbox;
            li.appendChild(extCheckbox);

            const enabledChildrenCount = data.children.filter(cb => !cb.disabled).length;
            const extLabel = document.createElement('span');
            extLabel.textContent = `.${extension} (${enabledChildrenCount})`;
            extLabel.className = 'text-sm text-gray-600 cursor-pointer';
            extLabel.onclick = () => extCheckbox.click();
            li.appendChild(extLabel);
            ul.appendChild(li);


            if (enabledChildrenCount === 0) {
                extCheckbox.disabled = true;
            }

            extCheckbox.addEventListener('change', function () {
                if (this.disabled) return;
                const isChecked = this.checked;

                data.children.forEach(childFileCheckbox => {
                    if (!childFileCheckbox.disabled) {
                        if (childFileCheckbox.checked !== isChecked || childFileCheckbox.indeterminate) {
                            childFileCheckbox.checked = isChecked;
                            childFileCheckbox.indeterminate = false;

                            childFileCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                    }
                });

            });
            updateExtensionCheckboxState(extension);
        });
    }
    function updateExtensionCheckboxState(extension) {
        if (!extension || !extensionCheckboxes[extension]?.checkbox) return;
        const data = extensionCheckboxes[extension];
        const checkbox = data.checkbox;

        const enabledChildren = data.children.filter(cb => !cb.disabled);

        if (enabledChildren.length === 0) {
            checkbox.checked = false;
            checkbox.indeterminate = false;
            checkbox.disabled = true;
            return;
        }

        checkbox.disabled = false;
        const checkedCount = enabledChildren.filter(cb => cb.checked).length;
        const totalEnabledCount = enabledChildren.length;

        let newCheckedState = false;
        let newIndeterminateState = false;

        if (checkedCount === 0) {
        } else if (checkedCount === totalEnabledCount) {
            newCheckedState = true;
        } else {
            newIndeterminateState = true;
        }

        if (checkbox.checked !== newCheckedState || checkbox.indeterminate !== newIndeterminateState) {
            checkbox.checked = newCheckedState;
            checkbox.indeterminate = newIndeterminateState;
        }
    }
    function updateAllExtensionCheckboxesStates() { Object.keys(extensionCheckboxes).forEach(updateExtensionCheckboxState); }
    const rootEntries = Object.entries(directoryStructure).sort(([nameA, itemA], [nameB, itemB]) => {
        const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
        const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
        if (isDirA && !isDirB) return -1;
        if (!isDirA && isDirB) return 1;
        return nameA.localeCompare(nameB);
    });
    rootEntries.forEach(([name, item]) => createTreeNode(name, item, rootUl, '', 0));
    createExtensionCheckboxesContainer();
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

export function displayFilteredTree(processedTree) {
    ui.directoryStructureDiv.innerHTML = '';
    const { showExcludedFiles } = getState();

    const treeToDisplay = showExcludedFiles ? processedTree : processedTree.filter(item => !item.isExcluded);

    if (treeToDisplay.length === 0) {
        const message = processedTree.length > 0 ? 'No files remaining after filtering.' : 'No files loaded.';
        ui.directoryStructureDiv.innerHTML = `<p class="text-gray-500 p-4">${message}</p>`;
        ui.extensionFiltersContent.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        hideElement(ui.generateTextButton);
        hideElement(ui.treeControlsDiv);
        hideElement(ui.directoryStructureDiv);

        if (getCurrentRawTree().length > 0) {
            showElement(ui.presetsSection);
            showElement(ui.commonExclusionsSection);
            showElement(ui.filterPatternsSection);
            showElement(ui.sizeFiltersSection);
            showElement(ui.extensionFiltersSection);
            showElement(ui.outputOptionsSection);
        } else {
            hideElement(ui.presetsSection);
            hideElement(ui.commonExclusionsSection);
            hideElement(ui.filterPatternsSection);
            hideElement(ui.sizeFiltersSection);
            hideElement(ui.extensionFiltersSection);
            hideElement(ui.outputOptionsSection);
        }
        return;
    }

    showElement(ui.presetsSection);
    showElement(ui.commonExclusionsSection);
    showElement(ui.filterPatternsSection);
    showElement(ui.sizeFiltersSection);
    showElement(ui.extensionFiltersSection);
    showElement(ui.outputOptionsSection);

    treeToDisplay.sort(sortContents);
    renderDirectoryStructureInternal(treeToDisplay, ui.directoryStructureDiv, ui.extensionFiltersContent);

    showElement(ui.generateTextButton, 'flex');
    showElement(ui.treeControlsDiv, 'flex');
    showElement(ui.directoryStructureDiv);

    if (typeof lucide !== 'undefined') lucide.createIcons();
}


export function getSelectedFiles() {

    const checkboxes = document.querySelectorAll('#directoryStructure li:not(.excluded-node) input.file-checkbox:checked');
    return Array.from(checkboxes).map(checkbox => {
        try {
            const fileData = JSON.parse(checkbox.value);
            const li = checkbox.closest('li.file-node');
            const indexOnlyCheckbox = li ? li.querySelector('input.index-only-checkbox') : null;
            fileData.indexOnly = indexOnlyCheckbox ? indexOnlyCheckbox.checked : false;
            return fileData;
        } catch (e) {
            console.error("Failed to parse checkbox value or find index-only checkbox:", checkbox.value, e);
            return null;
        }
    }).filter(Boolean);
}

export function toggleAllFolders(expand) {
    const uls = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > ul.tree-folder-ul');
    const buttons = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > button.tree-collapse-btn');
    const newIcon = expand ? 'chevron-down' : 'chevron-right';

    uls.forEach(ul => ul.classList.toggle('hidden', !expand));
    buttons.forEach(button => {
        const icon = button.querySelector('i[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', newIcon);
    });
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

export function toggleSelectAllFiles(select) {

    const checkboxes = ui.directoryStructureDiv.querySelectorAll('input.file-checkbox:not(:disabled)');
    checkboxes.forEach(cb => {
        if (cb.checked !== select) {
            cb.checked = select;
            cb.indeterminate = false;
            cb.dispatchEvent(new Event('change', { bubbles: true }));
        }
    });

    checkboxes.forEach(cb => {
        updateParentCheckboxState(cb);
        const li = cb.closest('li.file-node');
        const nameSpan = li?.querySelector('span:not(.file-size):not(.index-only-control)');
        if (nameSpan) {
            const name = nameSpan.textContent;
            const nameParts = name.split('.');
            const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '';
            if (extension) updateExtensionCheckboxState(extension);
        }
    });
    updateAllExtensionCheckboxesStates();
}

export function handleSelectByPattern(selectState) {
    const pattern = ui.patternInput.value.trim();
    if (!pattern) {
        alert("Please enter a pattern.");
        return;
    }

    console.log(`${selectState ? 'Selecting' : 'Deselecting'} files matching pattern: ${pattern}`);


    const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) input.file-checkbox:not(:disabled)');
    let changed = false;

    fileCheckboxes.forEach(checkbox => {
        try {
            const fileData = JSON.parse(checkbox.value);
            const normalizedPath = fileData.path.startsWith('/') ? fileData.path.slice(1) : fileData.path;

            if (matchesPattern(normalizedPath, pattern)) {
                if (checkbox.checked !== selectState) {
                    checkbox.checked = selectState;
                    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                    changed = true;
                }
            }
        } catch (e) {
            console.error("Error processing checkbox value during pattern selection:", checkbox.value, e);
        }
    });

    if (!changed) {
        alert(`No ${selectState ? 'unselected' : 'selected'} files matched the pattern "${pattern}".`);
    } else {

        updateAllExtensionCheckboxesStates();
    }
}

function updateAllExtensionCheckboxesStates() {
    const extCheckboxes = document.querySelectorAll('input.extension-filter-checkbox');
    const extensions = Array.from(extCheckboxes).map(cb => cb.value);
    extensions.forEach(updateExtensionCheckboxState);
}