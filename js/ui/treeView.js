// File: code_llm/js/ui/treeView.js - FINAL with showTemporaryFeedback Import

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
 * Updates a single extension checkbox based on its associated file checkboxes.
 * Relies on module-scoped 'currentExtensionData'.
 * @param {string} extension - The file extension (e.g., '.js' or '[no extension]').
 */
function updateExtensionCheckboxState(extension) {
    const data = currentExtensionData[extension];
    if (!data || !data.checkbox) return; // No data or checkbox rendered

    const checkbox = data.checkbox;
    // Consider only non-disabled file checkboxes associated with this extension
    const enabledFileCheckboxes = data.fileCheckboxes.filter(cb => !cb.disabled);

    if (enabledFileCheckboxes.length === 0) {
        checkbox.checked = false;
        checkbox.indeterminate = false;
        checkbox.disabled = true; // Disable if no enabled files of this type
        return;
    }

    checkbox.disabled = false; // Enable if there are enabled files

    const checkedCount = enabledFileCheckboxes.filter(cb => cb.checked && !cb.indeterminate).length;
    // Note: We don't typically consider file checkboxes as indeterminate for extension filter logic
    const totalEnabledCount = enabledFileCheckboxes.length;

    let newCheckedState = false;
    let newIndeterminateState = false;

    if (checkedCount === 0) {
        newCheckedState = false;
    } else if (checkedCount === totalEnabledCount) {
        newCheckedState = true;
    } else {
        newIndeterminateState = true; // Some checked, but not all
    }

    // Update only if state changed
    if (checkbox.checked !== newCheckedState || checkbox.indeterminate !== newIndeterminateState) {
        checkbox.checked = newCheckedState;
        checkbox.indeterminate = newIndeterminateState;
    }
}

/**
* Helper to update an extension checkbox based on a file name change.
* @param {string} filename - The name of the file that changed state.
*/
function updateExtensionCheckboxStateFromData(filename) {
    const nameParts = filename.split('.');
    const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '[no extension]';
    updateExtensionCheckboxState(extension); // Calls module-scope function
}

/**
 * Helper to update all extension checkboxes. Iterates through module-scoped 'currentExtensionData'.
 */
function updateAllExtensionCheckboxesStates() {
    Object.keys(currentExtensionData).forEach(updateExtensionCheckboxState); // Calls module-scope function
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
        // Only recurse up if the state potentially changed
        if (stateChanged) {
            updateParentCheckboxState(parentCheckbox);
        }
        return;
    }

    const checkedCount = siblingCheckboxes.filter(cb => cb.checked && !cb.indeterminate).length;
    const indeterminateCount = siblingCheckboxes.filter(cb => cb.indeterminate).length;
    const totalEnabledCount = siblingCheckboxes.length;
    let newCheckedState = false;
    let newIndeterminateState = false;

    if (indeterminateCount > 0) {
        // If any child is indeterminate, parent must be indeterminate
        newIndeterminateState = true;
    } else if (checkedCount === 0) {
        // If no children are checked, parent is unchecked
        newCheckedState = false;
    } else if (checkedCount === totalEnabledCount) {
        // If all children are checked, parent is checked
        newCheckedState = true;
    } else {
        // If some are checked but not all (and none are indeterminate), parent is indeterminate
        newIndeterminateState = true;
    }

    // Only update and recurse if the state actually changed
    if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) {
        parentCheckbox.checked = newCheckedState;
        parentCheckbox.indeterminate = newIndeterminateState;
        updateParentCheckboxState(parentCheckbox); // Recurse up the tree
    }
}


/**
 * Builds the hierarchical structure and calculates directory counts.
 * Considers the showExcludedFiles state for structure building.
 * Counts only include non-excluded files.
 * @param {Array} flatTree - The list of all file/folder items from state.
 * @returns {{structure: object, counts: object}} - Nested structure and path-based counts.
 */
function buildStructureAndCounts(flatTree) {
    const structure = {};
    const counts = {};
    const { showExcludedFiles } = getState();

    // Initialize count entries for all potential parent directories
    flatTree.forEach(item => {
        if (!item || !item.path) return; // Skip invalid items
        const pathParts = item.path.split('/').filter(Boolean);
        let currentPath = '';
        for (let i = 0; i < pathParts.length - 1; i++) {
            currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i];
            if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0 };
        }
        if (pathParts.length > 0 && counts[""] === undefined) counts[""] = { files: 0, totalSize: 0 };
    });

    // Build the structure and aggregate counts
    flatTree.forEach(item => {
        if (!item || !item.path) return; // Skip invalid items
        // Determine if item should be part of the structure based on showExcluded flag
        if (!showExcludedFiles && item.isExcluded) return;

        const pathParts = item.path.split('/').filter(Boolean);
        let currentLevel = structure;
        let currentPath = '';

        pathParts.forEach((part, index) => {
            const isLastPart = index === pathParts.length - 1;
            currentPath = currentPath ? `${currentPath}/${part}` : part; // Update currentPath regardless of leaf/node

            if (isLastPart) {
                currentLevel[part] = item; // Assign the actual item

                // Aggregate counts only if the item is a file and NOT excluded
                if (item.type === 'blob' && !item.isExcluded) {
                    const parentPath = pathParts.slice(0, -1).join('/');
                    const targetCountPath = (parentPath === "" && pathParts.length === 1) ? "" : parentPath;

                    if (counts[targetCountPath] !== undefined) {
                        counts[targetCountPath].files += 1;
                        counts[targetCountPath].totalSize += (item.size || 0);
                    } else {
                        console.warn(`Count object missing for parent path: '${targetCountPath}' while processing file: ${item.path}`);
                    }
                }
            } else {
                // Directory level
                if (!currentLevel[part] || typeof currentLevel[part] !== 'object' || currentLevel[part].type === 'blob') {
                    const dirItem = flatTree.find(f => f?.path === currentPath && f.type !== 'blob');
                    currentLevel[part] = dirItem || {}; // Use the dir item if found (might be excluded), otherwise empty obj
                }
                if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0 };
                currentLevel = currentLevel[part];
            }
        });
    });

    // Aggregate counts up the tree
    const sortedPaths = Object.keys(counts).sort((a, b) => (b.split('/')?.length ?? 0) - (a.split('/')?.length ?? 0));
    sortedPaths.forEach(path => {
        if (path === "") return;
        const parts = path.split('/');
        if (parts.length > 0) {
            const parentPath = parts.slice(0, -1).join('/');
            if (counts[parentPath] !== undefined) {
                counts[parentPath].files += counts[path].files;
                counts[parentPath].totalSize += counts[path].totalSize;
            } else {
                console.warn(`Parent count object missing for '${parentPath}' while aggregating from '${path}'`);
            }
        }
    });

    return { structure, counts };
}

/**
 * Renders the directory tree structure into the specified container.
 * @param {Array} tree - The processed tree data (potentially including excluded items).
 * @param {HTMLElement} container - The container element for the tree.
 * @param {HTMLElement} extContainer - The container element for extension filters.
 * @param {object|null} preservedState - Optional state object with expansionState and checkboxState maps.
 */
function renderDirectoryStructureInternal(tree, container, extContainer, preservedState = null) {
    // console.log(`[TreeView] renderDirectoryStructureInternal called with ${tree.length} items.`); // Less verbose
    tree = Array.isArray(tree) ? tree : [];
    container.innerHTML = '';
    extContainer.innerHTML = '';
    currentExtensionData = {}; // Reset extension data for this render

    // Use preserved state if provided
    const expansionStateMap = preservedState?.expansionState || new Map();
    const checkboxStateMap = preservedState?.checkboxState || new Map();
    // console.log("[TreeView] Rendering with preserved state:", { expansionStateMap, checkboxStateMap }); // Less verbose


    if (tree.length === 0) {
        const { currentRawTree } = getState();
        const message = currentRawTree?.length > 0 ? 'No files remaining after filtering.' : 'Load a project to see the file tree.';
        container.innerHTML = `<p class="text-sm text-center text-gray-500 p-4">${message}</p>`;
        extContainer.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        return;
    }

    const rootUl = document.createElement('ul');
    rootUl.className = 'list-none p-0 m-0';
    container.appendChild(rootUl);

    const { structure: directoryStructure, counts: dirCounts } = buildStructureAndCounts(tree);
    const { showExcludedFiles } = getState(); // Get current state once for rendering
    // console.log('[TreeView] Built structure:', directoryStructure); // Less verbose

    // --- Tree Node Creation Functions ---

    // Creates a list item for either a file or directory
    function createTreeNode(name, item, parentUl, currentPath = '', level = 0) {
        const li = document.createElement('li');
        const isDirectory = (typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob'));
        const fullPath = currentPath ? `${currentPath}/${name}` : name;

        // Store full path on directory nodes for easier state capture later
        if (isDirectory) {
            li.dataset.fullPath = fullPath; // IMPORTANT for state capture keying
        }

        li.className = 'py-0.5 relative';

        if (isDirectory) {
            // Pass state maps down
            createDirectoryNode(li, name, item, parentUl, fullPath, level, dirCounts, expansionStateMap, checkboxStateMap);
        } else if (item?.type === 'blob') {
            // Pass state map down
            createFileNode(li, name, item, level, checkboxStateMap);
        } else {
            console.warn(`Skipping invalid item in tree structure: ${name} at ${currentPath}`, item);
            return; // Don't append invalid nodes
        }

        // Apply excluded styling and tooltip AFTER node creation
        if (item?.isExcluded) {
            li.classList.add('excluded-node');
            li.querySelectorAll('input, button').forEach(el => el.disabled = true);
            if (item.exclusionReason && showExcludedFiles) {
                li.title = `Excluded by: ${item.exclusionReason}`;
            }
        } else {
            li.removeAttribute('title'); // Clear title if not excluded
        }
        parentUl.appendChild(li);
    }

    // Creates the specific DOM elements for a directory list item
    function createDirectoryNode(li, name, item, parentUl, fullPath, level, dirCounts, expansionStateMap, checkboxStateMap) {
        const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0 };
        const isEffectivelyEmpty = dirInfo.files === 0;
        // Check if item has keys that are not internal properties, indicating nested structure
        const childrenInStructure = typeof item === 'object' && Object.keys(item).filter(k => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(k)).length > 0;
        const hasVisibleChildren = childrenInStructure || (showExcludedFiles && item?.isExcluded && childrenInStructure); // Refined check

        li.classList.add('directory-node');

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-1.5 directory-checkbox align-middle accent-blue-500 h-3.5 w-3.5';

        // Apply Preserved Checkbox State
        const preservedCbState = checkboxStateMap.get(fullPath);
        if (preservedCbState) {
            checkbox.checked = preservedCbState.checked;
            checkbox.indeterminate = preservedCbState.indeterminate;
            // console.log(`[TreeView] Restored checkbox state for dir: ${fullPath}`, preservedCbState);
        } else {
            checkbox.checked = false; checkbox.indeterminate = false; // Default if not found
        }

        checkbox.disabled = item?.isExcluded || dirInfo.files === 0;
        li.appendChild(checkbox);

        let collapseButton;
        let ul; // Define ul here

        if (hasVisibleChildren) {
            collapseButton = createCollapseButton();
            li.appendChild(collapseButton);
            ul = document.createElement('ul'); // Create ul only if needed
            ul.className = 'list-none m-0 pl-5 mt-1 border-l border-gray-700 tree-folder-ul';
        } else {
            li.insertAdjacentHTML('beforeend', '<span class="inline-block w-5 mr-1"></span>'); // Spacer
        }

        appendIcon(li, 'folder', item?.isExcluded ? 'text-gray-500' : 'text-blue-400');
        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'font-medium text-sm text-gray-200 align-middle cursor-default'; li.appendChild(nameSpan);
        if (!isEffectivelyEmpty) { const countSpan = document.createElement('span'); countSpan.textContent = ` (${dirInfo.files}, ${formatBytes(dirInfo.totalSize)})`; countSpan.className = 'text-xs text-gray-500 align-middle ml-1'; li.appendChild(countSpan); }

        if (hasVisibleChildren && ul) {
            li.appendChild(ul);
            const children = Object.entries(item).filter(([key, _]) => !['path', 'type', 'size', 'urlType', 'url', 'isExcluded', 'exclusionReason'].includes(key));
            children.sort(([nameA, itemA], [nameB, itemB]) => { /* Sorting logic */
                const isItemADir = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
                const isItemBDir = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
                if (isItemADir && !isItemBDir) return -1; if (!isItemADir && isItemBDir) return 1;
                return nameA.localeCompare(nameB);
            });
            // Recursively call createTreeNode, passing down maps implicitly via closure
            children.forEach(([childName, childItem]) => createTreeNode(childName, childItem, ul, fullPath, level + 1));

            addDirectoryCheckboxListener(checkbox, li); // Attaches listener defined below
            if (collapseButton) {
                addCollapseButtonListener(collapseButton, ul); // Attaches listener defined below

                // Apply Preserved Expansion State OR Default Logic
                const isPreservedExpanded = expansionStateMap.get(fullPath);
                if (isPreservedExpanded === true) {
                    ul.classList.remove('hidden'); updateCollapseIcon(collapseButton, false);
                } else if (isPreservedExpanded === false) {
                    ul.classList.add('hidden'); updateCollapseIcon(collapseButton, true);
                } else { // Apply default if not in preserved state
                    if (level >= 1) { // Default: Collapse level 1+
                        ul.classList.add('hidden'); updateCollapseIcon(collapseButton, true);
                    } else {
                        ul.classList.remove('hidden'); updateCollapseIcon(collapseButton, false);
                    }
                }
            }
            // Update parent state only if state wasn't restored directly and checkbox isn't disabled
            if (!preservedCbState && !checkbox.disabled) {
                setTimeout(() => updateParentCheckboxState(checkbox), 0); // Uses module-scope function
            }
        } else {
            // Ensure checkbox state is correct if no visible children
            checkbox.checked = false; checkbox.indeterminate = false; checkbox.disabled = true;
        }
    }

    // Creates the specific DOM elements for a file list item
    function createFileNode(li, name, item, level, checkboxStateMap) { // Accept map
        const isNodeExcluded = item?.isExcluded || false;
        li.classList.add('file-node');

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-1.5 file-checkbox align-middle accent-blue-500 h-3.5 w-3.5';
        const cleanPath = (item.path || '').replace(/\\/g, '/').replace(/^\//, '');
        checkbox.value = JSON.stringify({ path: cleanPath, urlType: item.urlType, url: item.url, size: item.size });

        const indexOnlyControl = document.createElement('span');
        indexOnlyControl.className = 'index-only-control ml-2 inline-flex items-center';
        const indexOnlyCheckbox = document.createElement('input'); // Define early

        // Apply Preserved Checkbox State OR Default Logic
        const preservedCbState = checkboxStateMap.get(cleanPath);
        if (preservedCbState) {
            checkbox.checked = preservedCbState.checked;
            indexOnlyCheckbox.checked = preservedCbState.indexOnly || false; // Restore indexOnly state
        } else {
            const defaultSelectedExtensions = getCurrentDefaultExtensions();
            const nameLower = name.toLowerCase();
            const nameParts = nameLower.split('.');
            let fileExtensionOrName = '';
            if (nameLower === 'dockerfile') { fileExtensionOrName = 'dockerfile'; }
            else if (nameParts.length > 1) { fileExtensionOrName = '.' + nameParts.pop(); }
            checkbox.checked = !isNodeExcluded && defaultSelectedExtensions.includes(fileExtensionOrName);
            indexOnlyCheckbox.checked = false; // Default indexOnly to false
        }

        checkbox.disabled = isNodeExcluded;
        li.appendChild(checkbox);

        li.insertAdjacentHTML('beforeend', '<span class="inline-block w-5 mr-1"></span>'); // Spacer

        const iconName = getIconForFile(name);
        appendIcon(li, iconName, isNodeExcluded ? 'text-gray-600' : 'text-sky-400');
        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'text-sm text-gray-300 align-middle cursor-default'; li.appendChild(nameSpan);
        const sizeSpan = document.createElement('span'); sizeSpan.textContent = formatBytes(item.size); sizeSpan.className = 'text-xs text-gray-500 align-middle ml-2'; li.appendChild(sizeSpan);

        // Index Only Control (setup after checkbox state is determined)
        indexOnlyCheckbox.type = 'checkbox';
        indexOnlyCheckbox.className = 'index-only-checkbox align-middle h-3 w-3 accent-teal-500';
        const uniqueId = `index-only-${cleanPath.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
        indexOnlyCheckbox.id = uniqueId;
        indexOnlyCheckbox.disabled = !checkbox.checked || isNodeExcluded; // Use current checked state
        indexOnlyControl.appendChild(indexOnlyCheckbox);
        const indexOnlyLabel = document.createElement('label'); indexOnlyLabel.htmlFor = uniqueId; indexOnlyLabel.textContent = 'Index Only'; indexOnlyLabel.className = 'ml-1 text-xs text-teal-400 align-middle cursor-pointer'; indexOnlyControl.appendChild(indexOnlyLabel);
        li.appendChild(indexOnlyControl);

        const updateVisualState = () => {
            li.classList.toggle('file-selected', checkbox.checked && !isNodeExcluded);
            indexOnlyCheckbox.disabled = isNodeExcluded || !checkbox.checked;
            if (indexOnlyCheckbox.disabled) indexOnlyCheckbox.checked = false;
        };
        updateVisualState(); // Set initial visual state based on checked status

        // Listener for File Checkbox changes
        checkbox.addEventListener('change', function (event) {
            if (this.disabled) return;
            updateVisualState();
            // Updates need to happen regardless of programmatic trigger
            updateParentCheckboxState(this); // Update parent folder state
            updateExtensionCheckboxStateFromData(name); // Update extension filter state
        });

        // Update parent/extension state only if NOT restored and initially checked
        if (!preservedCbState && checkbox.checked && !isNodeExcluded) {
            setTimeout(() => {
                updateParentCheckboxState(checkbox);
                updateExtensionCheckboxStateFromData(name);
            }, 0);
        }

        // Track Extension for Filtering (only if not excluded)
        if (!isNodeExcluded) {
            const extParts = name.split('.');
            const extension = extParts.length > 1 ? extParts.pop().toLowerCase() : '[no extension]';
            if (!currentExtensionData[extension]) {
                currentExtensionData[extension] = { count: 0, checkbox: null, fileCheckboxes: [] };
            }
            currentExtensionData[extension].count++;
            currentExtensionData[extension].fileCheckboxes.push(checkbox);
        }
    }

    // --- Helper Functions for Tree Nodes ---
    function createCollapseButton() {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'mr-1 p-0 text-gray-500 hover:text-gray-300 focus:outline-none align-middle tree-collapse-btn bg-transparent border-none cursor-pointer';
        button.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>';
        return button;
    }
    function appendIcon(element, iconName, colorClass = '') {
        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', iconName);
        icon.className = `inline-block w-4 h-4 mr-1.5 align-middle ${colorClass}`;
        element.appendChild(icon);
    }
    function updateCollapseIcon(button, isHidden) {
        const icon = button.querySelector('[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down');
    }

    // --- Event Listener Logic (using module-scope helpers) ---
    function addDirectoryCheckboxListener(checkbox, li) {
        checkbox.addEventListener('change', function (event) {
            // Keep isTrigger check here to prevent loops from parent setting state
            if (event.isTrigger || this.disabled) {
                return;
            }

            const isChecked = this.checked;
            // --- FIX: Select ALL descendant checkboxes, not just direct children ---
            const descendantCheckboxes = li.querySelectorAll(':scope > ul input[type="checkbox"]:not(:disabled)');
            // --- END FIX ---

            // console.log(`[TreeView] Directory ${isChecked ? 'selected' : 'deselected'}: Propagating to ${descendantCheckboxes.length} descendants.`); // Verbose log

            descendantCheckboxes.forEach(descendantBox => {
                // Update state only if it differs, prevents unnecessary event dispatch
                if (descendantBox.checked !== isChecked || descendantBox.indeterminate) {
                    descendantBox.checked = isChecked;
                    descendantBox.indeterminate = false; // Clear indeterminate state when parent forces state

                    // Dispatch a synthetic change event to trigger updates down the line
                    const changeEvent = new Event('change', { bubbles: true });
                    changeEvent.isTrigger = true; // Mark as triggered to prevent loops in directory listeners
                    descendantBox.dispatchEvent(changeEvent);
                }
            });

            // Update this checkbox's parent folder state AFTER potentially changing children
            updateParentCheckboxState(this); // Calls module-scope function
            // Update all extension filter states as multiple files might have changed
            updateAllExtensionCheckboxesStates(); // Calls module-scope function
        });
    }
    function addCollapseButtonListener(collapseButton, ul) {
        collapseButton.addEventListener('click', function () {
            const isHidden = ul.classList.toggle('hidden');
            updateCollapseIcon(this, isHidden);
            if (typeof lucide !== 'undefined') {
                try { lucide.createIcons({ nodes: [this], attrs: { 'stroke-width': 1.5 } }); }
                catch (e) { console.error("Lucide error on collapse:", e) }
            }
        });
    }

    // --- Extension Filter Rendering ---
    function createExtensionFilters(extensionData, extContainer) {
        extContainer.innerHTML = '';
        const sortedExtensions = Object.entries(extensionData)
            .filter(([ext, data]) => data.count > 0)
            .sort(([extA, dataA], [extB, dataB]) => { /* Sort logic */
                const countDiff = dataB.count - dataA.count;
                if (countDiff !== 0) return countDiff;
                return extA.localeCompare(extB);
            });

        if (sortedExtensions.length === 0) {
            extContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No selectable extensions found.</p>'; return;
        }

        const ul = document.createElement('ul');
        ul.className = 'list-none p-0 m-0 flex flex-wrap gap-x-4 gap-y-2';
        extContainer.appendChild(ul);

        sortedExtensions.forEach(([extension, data]) => {
            const li = document.createElement('li');
            li.className = 'inline-flex items-center';
            const extCheckbox = document.createElement('input');
            extCheckbox.type = 'checkbox';
            extCheckbox.className = 'mr-1.5 extension-filter-checkbox h-3.5 w-3.5 accent-teal-500';
            extCheckbox.value = extension;
            const labelId = `ext-filter-${extension.replace(/[^a-zA-Z0-9]/g, '-')}`;
            extCheckbox.id = labelId;
            data.checkbox = extCheckbox; // Store reference
            li.appendChild(extCheckbox);

            const extLabel = document.createElement('label');
            extLabel.htmlFor = labelId; // Associate label
            extLabel.className = 'text-sm text-gray-300 cursor-pointer select-none';
            extLabel.textContent = `${extension} (${data.count})`;
            li.appendChild(extLabel);
            ul.appendChild(li);

            extCheckbox.addEventListener('change', function () { // Listener for extension checkbox
                if (this.disabled) return;
                const isChecked = this.checked;
                data.fileCheckboxes.forEach(fileCheckbox => {
                    if (!fileCheckbox.disabled) {
                        if (fileCheckbox.checked !== isChecked || fileCheckbox.indeterminate) {
                            fileCheckbox.checked = isChecked;
                            fileCheckbox.indeterminate = false;
                            const changeEvent = new Event('change', { bubbles: true });
                            changeEvent.isTrigger = true;
                            fileCheckbox.dispatchEvent(changeEvent);
                        }
                    }
                });
            });
            updateExtensionCheckboxState(extension); // Calls module-scope function to set initial state
        });
    }

    // --- Initial Rendering Call ---
    const rootEntries = Object.entries(directoryStructure).sort(([nameA, itemA], [nameB, itemB]) => { /* Sort logic */
        const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
        const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
        if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1;
        return nameA.localeCompare(nameB);
    });
    // console.log(`[TreeView] Processing ${rootEntries.length} root entries for rendering.`); // Less verbose
    rootEntries.forEach(([name, item]) => {
        createTreeNode(name, item, rootUl, '', 0); // createTreeNode now uses preserved state maps
    });

    // Render extension filters after tree is built and currentExtensionData is populated
    createExtensionFilters(currentExtensionData, extContainer);

    // Final icon rendering pass for the tree and extension panel
    if (typeof lucide !== 'undefined') {
        try {
            const nodesToRender = [container];
            if (extContainer.hasChildNodes()) { nodesToRender.push(extContainer); }
            lucide.createIcons({ nodes: nodesToRender, attrs: { 'stroke-width': 1.5 } });
        }
        catch (e) { console.error("Lucide error during final tree render:", e) }
    }
} // --- End renderDirectoryStructureInternal ---


// ========================================================================
// --- EXPORTED FUNCTIONS ---
// ========================================================================

/**
 * Captures the current expansion and checkbox state of the rendered tree.
 * @returns {object} Object containing expansionState (Map) and checkboxState (Map).
 */
export function captureTreeState() {
    const expansionState = new Map();
    const checkboxState = new Map();

    if (ui.directoryStructureDiv) {
        // Capture Expansion State (Directories)
        ui.directoryStructureDiv.querySelectorAll('li.directory-node').forEach(dirLi => {
            const fullPath = dirLi.dataset.fullPath; // Read path from data attribute
            if (fullPath) { // Only capture if path exists
                const childUl = dirLi.querySelector(':scope > ul.tree-folder-ul');
                const isExpanded = childUl ? !childUl.classList.contains('hidden') : false;
                expansionState.set(fullPath, isExpanded);
            } else {
                console.warn("[TreeView] Missing data-full-path on directory node during state capture:", dirLi);
            }
        });

        // Capture Checkbox State (Files and Directories)
        ui.directoryStructureDiv.querySelectorAll('li > input[type="checkbox"]').forEach(cb => {
            const li = cb.closest('li');
            let key = null;
            let state = { checked: cb.checked, indeterminate: cb.indeterminate };

            if (li.classList.contains('file-node')) {
                try {
                    const fileData = JSON.parse(cb.value);
                    key = fileData.path; // Use unique file path
                    const indexOnlyCb = li.querySelector('.index-only-checkbox');
                    state.indexOnly = indexOnlyCb ? indexOnlyCb.checked : false;
                } catch (e) { console.warn("Could not parse file checkbox value for state capture", cb.value); }
            } else if (li.classList.contains('directory-node')) {
                key = li.dataset.fullPath; // Use path from data attribute
            }

            if (key) {
                checkboxState.set(key, state);
            } else if (!li.classList.contains('excluded-node')) {
                // Don't warn for excluded nodes as they might lack identifiers intentionally
                console.warn("[TreeView] Could not determine key for checkbox state capture:", cb);
            }
        });
    }
    // console.log("[TreeView] Captured State:", { expansionState, checkboxState });
    return { expansionState, checkboxState };
}

/**
 * Displays the filtered tree structure in the UI. This is the main entry point for updating the tree.
 * @param {Array} processedTree - The tree data processed by the filtering logic (items have isExcluded, exclusionReason).
 * @param {object|null} [preservedState=null] - Optional state captured before filtering.
 */
export function displayFilteredTree(processedTree, preservedState = null) {
    const treeContainer = ui.directoryStructureDiv;
    const extensionContainer = ui.extensionFiltersContent; // Target the panel content area

    if (!treeContainer || !extensionContainer) {
        console.error("Required containers for tree view or extensions not found.");
        return;
    }

    treeContainer.innerHTML = ''; // Clear previous tree
    // Keep placeholder while processing extensions
    extensionContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">Processing extensions...</p>'; // Added padding

    const { showExcludedFiles, currentRawTree } = getState();
    const hasFiles = currentRawTree?.length > 0; // Check if initial load happened

    // Determine the actual tree to display based on the showExcludedFiles flag
    // Ensure processedTree is an array before filtering
    const validProcessedTree = Array.isArray(processedTree) ? processedTree : [];
    const displayTree = showExcludedFiles ? validProcessedTree : validProcessedTree.filter(item => !item?.isExcluded); // Filter out excluded

    // console.log(`[TreeView] Displaying tree with ${displayTree.length} items (showExcluded: ${showExcludedFiles})`); // Less verbose

    // Use the passed preservedState
    if (preservedState) {
        // console.log("[TreeView] Using preserved state for rendering."); // Less verbose
    }

    if (!Array.isArray(displayTree) || displayTree.length === 0) {
        const message = hasFiles ? 'No files remaining after filtering.' : 'Load a project to see the file tree.';
        treeContainer.innerHTML = `<p class="text-sm text-center text-gray-500 p-4">${message}</p>`;
        extensionContainer.innerHTML = '<p class="text-sm text-gray-500 p-1">No extensions found.</p>';
        hideElement(ui.generateTextButton);
        hideElement(ui.treeControlsDiv); // Hide tree controls if tree is empty
    } else {
        displayTree.sort(sortContents); // Sort before rendering
        // --- Pass preserved state to renderer ---
        renderDirectoryStructureInternal(displayTree, treeContainer, extensionContainer, preservedState);
        // --- End Pass ---
        showElement(ui.generateTextButton, 'flex');
        showElement(ui.treeControlsDiv);
    }

    // Show/hide relevant panel trigger buttons based on whether files were loaded initially
    const panelButtons = [
        ui.commonExclusionsBtn, ui.customPatternsBtn, ui.sizeFiltersBtn,
        ui.outputOptionsBtn, ui.extensionFiltersBtn, ui.presetsConfigBtn,
        ui.defaultSelectionBtn
    ];
    panelButtons.forEach(btn => {
        if (btn) { // Check if button exists in uiElements
            if (hasFiles) showElement(btn, 'inline-flex'); // Use inline-flex for cards/buttons
            else hideElement(btn);
        }
    });
    if (ui.resetSettingsBtn) showElement(ui.resetSettingsBtn, 'inline-flex'); // Show reset button if files loaded

    // Final icon rendering for the whole app container might be needed after dynamic changes
    if (typeof lucide !== 'undefined' && ui.appContainer) {
        try {
            lucide.createIcons({ nodes: [ui.appContainer], attrs: { 'stroke-width': 1.5 } });
        }
        catch (e) { console.error("Lucide final render error in displayFilteredTree:", e) }
    }
}


/**
 * Retrieves data for currently selected files in the tree view.
 * @returns {Array<object>} An array of objects, each containing file path, urlType, url, size, and indexOnly flag.
 */
export function getSelectedFiles() {
    if (!ui.directoryStructureDiv) return [];
    // Select only file checkboxes that are checked and NOT within an excluded node
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:checked');
    return Array.from(checkboxes).map(checkbox => {
        try {
            const fileData = JSON.parse(checkbox.value);
            const li = checkbox.closest('li.file-node');
            const indexOnlyCheckbox = li ? li.querySelector('input.index-only-checkbox') : null;
            fileData.indexOnly = indexOnlyCheckbox ? indexOnlyCheckbox.checked : false;
            return fileData;
        } catch (e) {
            console.error("Failed to parse checkbox value or find index-only checkbox:", checkbox.value, e);
            return null; // Return null for failed items
        }
    }).filter(Boolean); // Filter out any null results from errors
}


/**
 * Expands or collapses all folders in the tree view.
 * @param {boolean} expand - True to expand, false to collapse.
 */
export function toggleAllFolders(expand) {
    if (!ui.directoryStructureDiv) return;
    const uls = ui.directoryStructureDiv.querySelectorAll('li.directory-node:not(.excluded-node) > ul.tree-folder-ul');
    const buttons = ui.directoryStructureDiv.querySelectorAll('li.directory-node:not(.excluded-node) > button.tree-collapse-btn');

    // Helper defined locally as it's only used here
    function _updateCollapseIcon(button, isHidden) {
        const icon = button.querySelector('[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down');
    }

    uls.forEach(ul => ul.classList.toggle('hidden', !expand));
    buttons.forEach(button => _updateCollapseIcon(button, !expand)); // Update icon based on new state

    // Refresh icons for the buttons only (optimization)
    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({ nodes: Array.from(buttons), attrs: { 'stroke-width': 1.5 } });
        } catch (e) { console.error("Lucide toggleAllFolders error:", e) }
    }
}


/**
 * Selects or deselects all eligible files and folders in the tree view.
 * @param {boolean} select - True to select all, false to deselect all.
 */
export function toggleSelectAllFiles(select) {
    if (!ui.directoryStructureDiv) return;
    // Select file and directory checkboxes that are NOT disabled
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li:not(.excluded-node) > input[type="checkbox"]:not(:disabled)');
    let changed = false;

    checkboxes.forEach(cb => {
        if (cb.checked !== select || cb.indeterminate) {
            cb.checked = select;
            cb.indeterminate = false; // Ensure indeterminate is cleared
            // Dispatch synthetic event to trigger updates (visuals, index-only, parents)
            const changeEvent = new Event('change', { bubbles: true });
            changeEvent.isTrigger = true; // Mark as triggered
            cb.dispatchEvent(changeEvent);
            changed = true;
        }
    });

    // After all individual changes, update all extension checkboxes
    if (changed) {
        updateAllExtensionCheckboxesStates(); // Calls module-scope function
    }
}


/**
 * Selects or deselects files matching a given pattern.
 * @param {boolean} selectState - True to select matching files, false to deselect.
 */
export function handleSelectByPattern(selectState) {
    if (!ui.directoryStructureDiv || !ui.patternInput) return;
    const pattern = ui.patternInput.value.trim();
    if (!pattern) {
        console.warn("Pattern selection attempted with empty pattern.");
        ui.patternInput.focus();
        ui.patternInput.placeholder = "Enter a pattern first!";
        setTimeout(() => { if (ui.patternInput) ui.patternInput.placeholder = "Pattern (e.g. *.ts)"; }, 2000);
        return;
    }

    console.log(`${selectState ? 'Selecting' : 'Deselecting'} files matching pattern: ${pattern}`);

    // Select only file checkboxes that are NOT disabled
    const fileCheckboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:not(:disabled)');
    let changed = false;

    fileCheckboxes.forEach(checkbox => {
        try {
            const fileData = JSON.parse(checkbox.value);
            // Use the module-scope utility function for matching
            if (matchesPattern(fileData.path, pattern)) {
                if (checkbox.checked !== selectState) {
                    checkbox.checked = selectState;
                    checkbox.indeterminate = false; // Ensure no indeterminate state
                    // Dispatch synthetic event
                    const changeEvent = new Event('change', { bubbles: true });
                    changeEvent.isTrigger = true; // Mark as triggered
                    checkbox.dispatchEvent(changeEvent);
                    changed = true;
                }
            }
        } catch (e) {
            console.error("Error processing checkbox value during pattern selection:", checkbox.value, e);
        }
    });

    if (!changed) {
        console.log(`No files matching "${pattern}" required a state change.`);
        // showTemporaryFeedback should now be defined because of the import
        showTemporaryFeedback(selectState ? ui.selectPatternBtn : ui.deselectPatternBtn, `No changes for "${pattern}"`, 1500);

    } else {
        // Update all extension filter states after pattern selection
        updateAllExtensionCheckboxesStates(); // Calls module-scope function
        // Optional: Provide feedback on success
        showTemporaryFeedback(selectState ? ui.selectPatternBtn : ui.deselectPatternBtn, `<i data-lucide="check" class="w-4 h-4"></i> Done`, 1000);
    }
    // Clear the pattern input after use? Optional.
    // ui.patternInput.value = '';
}