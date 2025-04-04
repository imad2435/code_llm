// File: code_llm/js/ui/treeView.js - UPDATED

import * as ui from '../uiElements.js';
import { formatBytes, getIconForFile, sortContents, matchesPattern as utilMatchesPattern } from '../utils.js'; // Renamed import
import { showElement, hideElement } from './helpers.js';
import { getState } from '../state.js';

// Store extension data globally within this module for easier updates
let currentExtensionData = {};

// Wrapper for pattern matching, potentially adding caching or logging later
function matchesPattern(path, pattern) {
    return utilMatchesPattern(path, pattern);
}

/**
 * Builds the hierarchical structure and calculates directory counts (files, size)
 * ONLY for non-excluded items that should be visible based on showExcludedFiles state.
 *
 * @param {Array} flatTree - The list of all file/folder items from state, including exclusion flags.
 * @returns {{structure: object, counts: object}} - Nested structure and path-based counts.
 */
function buildStructureAndCounts(flatTree) {
    const structure = {};
    const counts = {}; // Stores { files: number, totalSize: number } for each directory path
    const { showExcludedFiles } = getState();

    // Initialize count entries for all potential parent directories of VISIBLE files/folders
    flatTree.forEach(item => {
        if (!showExcludedFiles && item.isExcluded) return; // Skip excluded if not shown

        const pathParts = item.path.split('/').filter(Boolean);
        let currentPath = '';
        // Ensure count entries exist for all parent paths
        for (let i = 0; i < pathParts.length - 1; i++) {
            currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i];
            if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0 };
        }
        // Ensure count entry exists for the root ("") if there are root items
        if (pathParts.length > 0 && counts[""] === undefined) counts[""] = { files: 0, totalSize: 0 };
    });


    // Build the structure and aggregate counts for included items
    flatTree.forEach(item => {
        // Determine if item should be part of the structure based on showExcluded flag
        if (!showExcludedFiles && item.isExcluded) return;

        const pathParts = item.path.split('/').filter(Boolean);
        let currentLevel = structure;
        let currentPath = '';

        pathParts.forEach((part, index) => {
            const isLastPart = index === pathParts.length - 1;

            if (isLastPart) {
                currentLevel[part] = item; // Assign the actual item (file or excluded dir marker)

                // Aggregate counts only if the item is a file and NOT excluded
                if (item.type === 'blob' && !item.isExcluded) {
                    const parentPath = pathParts.slice(0, -1).join('/');
                    const targetCountPath = (parentPath === "" && pathParts.length === 1) ? "" : parentPath;

                    if (counts[targetCountPath] !== undefined) {
                        counts[targetCountPath].files += 1;
                        counts[targetCountPath].totalSize += (item.size || 0);
                    } else {
                        // This case should ideally not happen due to the initialization loop, but log if it does.
                        console.warn(`Count object missing for parent path: '${targetCountPath}' while processing file: ${item.path}`);
                    }
                }
            } else {
                // Directory level
                currentPath = currentPath ? `${currentPath}/${part}` : part;
                if (!currentLevel[part]) {
                    // If the directory itself is an item (e.g., an excluded directory), use it.
                    // Otherwise, create an empty object for nesting.
                    const dirItem = flatTree.find(f => f.path === currentPath && f.type !== 'blob');
                    currentLevel[part] = dirItem ? dirItem : {};
                } else if (typeof currentLevel[part] !== 'object' || currentLevel[part] === null || currentLevel[part].type === 'blob') {
                    // Handle potential conflicts (e.g., file and folder with same name) - less likely with unique paths
                    console.warn(`Path conflict or unexpected item type for directory: ${part} at ${currentPath}`);
                    // Overwrite with an empty object to prioritize structure building
                    currentLevel[part] = {};
                }
                // Ensure counts object exists for this directory path if moving deeper
                if (counts[currentPath] === undefined) counts[currentPath] = { files: 0, totalSize: 0 };

                // Navigate deeper into the structure
                currentLevel = currentLevel[part];
            }
        });
    });


    // Aggregate counts up the tree (bottom-up)
    // Get paths and sort them by depth (deepest first)
    const sortedPaths = Object.keys(counts).sort((a, b) => (b.split('/')?.length ?? 0) - (a.split('/')?.length ?? 0));

    sortedPaths.forEach(path => {
        if (path === "") return; // Skip root
        const parts = path.split('/');
        if (parts.length > 0) {
            const parentPath = parts.slice(0, -1).join('/');
            // Check if parent exists in counts (it should, due to initialization and bottom-up processing)
            if (counts[parentPath] !== undefined) {
                counts[parentPath].files += counts[path].files;
                counts[parentPath].totalSize += counts[path].totalSize;
            } else {
                // This indicates a potential issue in the logic if parent counts weren't initialized or found.
                console.warn(`Parent count object missing for '${parentPath}' while aggregating from '${path}'`);
            }
        }
    });

    return { structure, counts };
}


// Main function to render the tree structure
function renderDirectoryStructureInternal(tree, container, extContainer) {
    console.log(`[TreeView] renderDirectoryStructureInternal called with ${tree.length} items.`);
    tree = Array.isArray(tree) ? tree : []; // Ensure tree is an array
    container.innerHTML = ''; // Clear previous tree
    extContainer.innerHTML = ''; // Clear previous extensions
    currentExtensionData = {}; // Reset extension data

    if (tree.length === 0) {
        const { currentRawTree } = getState();
        const message = currentRawTree.length > 0 ? 'No files remaining after filtering.' : 'Load a project to see the file tree.';
        container.innerHTML = `<p class="text-sm text-center text-gray-500 p-4">${message}</p>`;
        extContainer.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        return;
    }

    const rootUl = document.createElement('ul');
    rootUl.className = 'list-none p-0 m-0'; // Base styles from HTML
    container.appendChild(rootUl);

    const { structure: directoryStructure, counts: dirCounts } = buildStructureAndCounts(tree);
    const { showExcludedFiles } = getState(); // Get current state

    // --- Tree Node Creation Functions ---

    function createTreeNode(name, item, parentUl, currentPath = '', level = 0) {
        const li = document.createElement('li');
        // Note: Actual 'item' can be a file object, a folder object (empty {}), or an excluded folder item.
        const isDirectory = typeof item === 'object' && item !== null && (Object.keys(item).length === 0 || !item.type || item.type !== 'blob');
        const fullPath = currentPath ? `${currentPath}/${name}` : name;

        // Basic styling for list item
        li.className = 'py-0.5 relative'; // Adjust padding as needed

        if (isDirectory) {
            // Item represents a directory in the structure
            createDirectoryNode(li, name, item, parentUl, fullPath, level, dirCounts);
        } else if (item?.type === 'blob') {
            // Item is a file object
            createFileNode(li, name, item, level);
        } else {
            // Should not happen with buildStructureAndCounts logic, but log if it does.
            console.warn(`Skipping invalid item in tree structure: ${name} at ${currentPath}`, item);
            return; // Don't append invalid nodes
        }

        // Apply excluded styling AFTER node creation if the item itself is marked excluded
        if (item?.isExcluded) {
            li.classList.add('excluded-node');
            // Ensure all interactive elements within are disabled visually/functionally
            li.querySelectorAll('input, button').forEach(el => el.disabled = true);
        }

        parentUl.appendChild(li);
    }

    function createDirectoryNode(li, name, item, parentUl, fullPath, level, dirCounts) {
        const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0 }; // Counts of non-excluded files within
        const isEffectivelyEmpty = dirInfo.files === 0; // Based on non-excluded children count
        const children = typeof item === 'object' && item !== null && !item.type ? Object.entries(item) : []; // Get children if it's a structure node {}
        const hasVisibleChildren = children.length > 0 || (showExcludedFiles && item?.isExcluded && Object.keys(item).length > 0);

        li.classList.add('directory-node');
        // Maybe add 'empty-folder' class if dirInfo.files is 0 ?

        // --- Checkbox ---
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-1.5 directory-checkbox align-middle accent-blue-500 h-3.5 w-3.5'; // Adjusted style
        checkbox.checked = false; // Default state
        checkbox.indeterminate = false;
        // Disable checkbox if the directory itself is excluded OR if it contains NO non-excluded children files/folders
        checkbox.disabled = item?.isExcluded || dirInfo.files === 0; // Disable if excluded or effectively empty
        li.appendChild(checkbox);


        // --- Collapse Button (only if has children) ---
        let collapseButton;
        if (hasVisibleChildren) {
            collapseButton = createCollapseButton();
            li.appendChild(collapseButton);
        } else {
            // Add padding equivalent to button width for alignment
            li.insertAdjacentHTML('beforeend', '<span class="inline-block w-5 mr-1"></span>'); // Adjust width (w-5) to match button
        }


        // --- Icon ---
        appendIcon(li, 'folder', item?.isExcluded ? 'text-gray-500' : 'text-blue-400'); // Use accent color


        // --- Name ---
        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'font-medium text-sm text-gray-200 align-middle cursor-default'; // Adjusted style
        li.appendChild(nameSpan);


        // --- Count (only if not empty) ---
        if (!isEffectivelyEmpty) {
            const countSpan = document.createElement('span');
            countSpan.textContent = ` (${dirInfo.files}, ${formatBytes(dirInfo.totalSize)})`;
            countSpan.className = 'text-xs text-gray-500 align-middle ml-1'; // Adjusted style
            li.appendChild(countSpan);
        }

        // --- Child UL (only if has children) ---
        let ul;
        if (hasVisibleChildren) {
            ul = document.createElement('ul');
            ul.className = 'list-none m-0 pl-5 mt-1 border-l border-gray-700 tree-folder-ul'; // Adjusted style
            li.appendChild(ul);

            // Sort children: directories first, then alphabetically
            children.sort(([nameA, itemA], [nameB, itemB]) => {
                const isItemADir = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
                const isItemBDir = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
                if (isItemADir && !isItemBDir) return -1;
                if (!isItemADir && isItemBDir) return 1;
                return nameA.localeCompare(nameB);
            });

            // Recursively create child nodes
            children.forEach(([childName, childItem]) => {
                createTreeNode(childName, childItem, ul, fullPath, level + 1);
            });


            // --- Event Listeners ---
            addDirectoryCheckboxListener(checkbox, li);
            if (collapseButton && ul) {
                addCollapseButtonListener(collapseButton, ul);
                // Default collapse state (e.g., collapse levels > 1)
                if (level > 0) { // Example: Collapse all but root level initially
                    ul.classList.add('hidden');
                    updateCollapseIcon(collapseButton, true);
                }
            }

            // Update parent state after children are rendered and potentially checked
            setTimeout(() => updateParentCheckboxState(checkbox), 0);
        } else {
            // If no visible children, ensure checkbox reflects this (should be disabled already)
            checkbox.checked = false;
            checkbox.indeterminate = false;
            checkbox.disabled = true; // Explicitly disable again
        }
    }

    function createFileNode(li, name, item, level) {
        const isNodeExcluded = item?.isExcluded || false;
        li.classList.add('file-node');
        if (isNodeExcluded) li.classList.add('excluded-node');

        // --- Checkbox ---
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-1.5 file-checkbox align-middle accent-blue-500 h-3.5 w-3.5';
        const cleanPath = (item.path || '').replace(/\\/g, '/').replace(/^\//, '');
        checkbox.value = JSON.stringify({ path: cleanPath, urlType: item.urlType, url: item.url, size: item.size });

        // --- !!! SMART SELECTION LOGIC !!! ---
        // Define extensions commonly considered source/config/text files
        const defaultSelectedExtensions = [
            '.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs', // JavaScript/TypeScript
            '.py', '.pyw', // Python
            '.java', '.kt', '.kts', '.scala', // JVM Languages
            '.cs', // C#
            '.go', // Go
            '.rs', // Rust
            '.c', '.h', '.cpp', '.hpp', '.cxx', // C/C++
            '.swift', // Swift
            '.rb', // Ruby
            '.php', // PHP
            '.html', '.htm', '.xhtml', // HTML
            '.css', '.scss', '.sass', '.less', // CSS Preprocessors
            '.json', '.yaml', '.yml', '.toml', '.xml', // Config/Data
            '.md', '.txt', '.rst', // Text/Markdown
            'dockerfile', '.dockerignore', // Docker related (treat filename 'dockerfile' as extension)
            '.gitignore', '.npmignore', // Ignore files
            '.sh', '.bash', '.zsh', // Shell scripts
            '.sql', // SQL
            '.lua', // Lua
            '.pl', // Perl
            '.r', // R
            '.dart', // Dart
            '.vue', // Vue
            '.svelte', // Svelte
            // Add other common types as needed
        ];
        const nameLower = name.toLowerCase();
        const nameParts = nameLower.split('.');
        let fileExtension = '';
        if (nameLower === 'dockerfile') {
            fileExtension = 'dockerfile'; // Treat filename as extension
        } else if (nameParts.length > 1) {
            fileExtension = '.' + nameParts.pop();
        }
        // Check if the file is NOT excluded AND its extension is in the default list
        checkbox.checked = !isNodeExcluded && defaultSelectedExtensions.includes(fileExtension);

        checkbox.disabled = isNodeExcluded; // Disable if excluded
        li.appendChild(checkbox);

        // --- Padding for Collapse Button Alignment ---
        // Add padding equivalent to button width for alignment with folders
        li.insertAdjacentHTML('beforeend', '<span class="inline-block w-5 mr-1"></span>');


        // --- Icon ---
        const iconName = getIconForFile(name);
        appendIcon(li, iconName, isNodeExcluded ? 'text-gray-600' : 'text-sky-400'); // Use theme color


        // --- Name ---
        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'text-sm text-gray-300 align-middle cursor-default'; // Adjusted style
        li.appendChild(nameSpan);


        // --- Size ---
        const sizeSpan = document.createElement('span');
        sizeSpan.textContent = formatBytes(item.size);
        sizeSpan.className = 'text-xs text-gray-500 align-middle ml-2'; // Adjusted style
        li.appendChild(sizeSpan);

        // --- Index Only Control ---
        const indexOnlyControl = document.createElement('span');
        indexOnlyControl.className = 'index-only-control ml-2 inline-flex items-center'; // Adjusted style
        const indexOnlyCheckbox = document.createElement('input');
        indexOnlyCheckbox.type = 'checkbox';
        indexOnlyCheckbox.className = 'index-only-checkbox align-middle h-3 w-3 accent-teal-500'; // Adjusted style
        const uniqueId = `index-only-${cleanPath.replace(/[^a-zA-Z0-9_-]/g, '-')}`; // Sanitize ID
        indexOnlyCheckbox.id = uniqueId;
        indexOnlyCheckbox.disabled = !checkbox.checked || isNodeExcluded; // Disable if parent unchecked or node excluded
        indexOnlyControl.appendChild(indexOnlyCheckbox);

        const indexOnlyLabel = document.createElement('label');
        indexOnlyLabel.htmlFor = uniqueId;
        indexOnlyLabel.textContent = 'Index Only';
        indexOnlyLabel.className = 'ml-1 text-xs text-teal-400 align-middle cursor-pointer'; // Adjusted style
        indexOnlyControl.appendChild(indexOnlyLabel);
        li.appendChild(indexOnlyControl);

        // --- Event Listener for File Checkbox ---
        const updateVisualState = () => {
            li.classList.toggle('file-selected', checkbox.checked && !isNodeExcluded);
            indexOnlyCheckbox.disabled = isNodeExcluded || !checkbox.checked;
            // If parent becomes unchecked, uncheck index-only
            if (indexOnlyCheckbox.disabled) {
                indexOnlyCheckbox.checked = false;
            }
        };
        updateVisualState(); // Initial state

        checkbox.addEventListener('change', function () {
            if (this.disabled) return; // Ignore change if disabled
            updateVisualState();
            updateParentCheckboxState(this); // Update parent folder state
            updateExtensionCheckboxStateFromData(name); // Update extension filter state
        });

        // If initially checked, update parent state and extension state
        if (checkbox.checked) {
            setTimeout(() => {
                updateParentCheckboxState(checkbox);
                updateExtensionCheckboxStateFromData(name);
            }, 0);
        }

        // --- Track Extension for Filtering ---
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
        // Use specific classes for styling from main CSS
        button.className = 'mr-1 p-0 text-gray-500 hover:text-gray-300 focus:outline-none align-middle tree-collapse-btn bg-transparent border-none cursor-pointer';
        button.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>'; // Default open
        return button;
    }

    function appendIcon(element, iconName, colorClass = '') {
        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', iconName);
        // Use specific classes for styling from main CSS
        icon.className = `inline-block w-4 h-4 mr-1.5 align-middle ${colorClass}`;
        element.appendChild(icon);
    }

    // --- Event Listener Logic (Mostly Unchanged, ensure selectors are correct) ---
    function addDirectoryCheckboxListener(checkbox, li) {
        checkbox.addEventListener('change', function (event) {
            // Prevent infinite loops if triggered programmatically
            if (event.isTrigger) return;
            if (this.disabled) return; // Do nothing if disabled

            const isChecked = this.checked;
            // Select only DIRECT children checkboxes that are NOT disabled
            const childCheckboxes = li.querySelectorAll(':scope > ul > li > input[type="checkbox"]:not(:disabled)');

            childCheckboxes.forEach(childBox => {
                if (childBox.checked !== isChecked || childBox.indeterminate) {
                    childBox.checked = isChecked;
                    childBox.indeterminate = false; // Clear indeterminate state when parent forces state

                    // Dispatch a synthetic change event to trigger updates down the line (visuals, index-only)
                    // Mark it as triggered to avoid loops
                    const changeEvent = new Event('change', { bubbles: true });
                    changeEvent.isTrigger = true;
                    childBox.dispatchEvent(changeEvent);
                }
            });

            // Update this checkbox's parent folder state
            updateParentCheckboxState(this);
            // Update all extension filter states as multiple files might have changed
            updateAllExtensionCheckboxesStates();
        });
    }

    function addCollapseButtonListener(collapseButton, ul) {
        collapseButton.addEventListener('click', function () {
            const isHidden = ul.classList.toggle('hidden');
            updateCollapseIcon(this, isHidden);
            // Re-render Lucide icons ONLY for the button clicked (optimization)
            if (typeof lucide !== 'undefined') {
                try {
                    lucide.createIcons({ nodes: [this], attrs: { 'stroke-width': 1.5 } });
                } catch (e) { console.error("Lucide error on collapse:", e) }
            }
        });
    }

    function updateCollapseIcon(button, isHidden) {
        const icon = button.querySelector('[data-lucide]');
        if (icon) icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down');
    }


    function updateParentCheckboxState(childCheckbox) {
        if (!childCheckbox) return; // Safety check
        const li = childCheckbox.closest('li');
        if (!li) return;
        const parentUl = li.parentElement;
        // Check if parent is a tree folder UL and not the root
        if (!parentUl?.classList.contains('tree-folder-ul')) return;
        const parentLi = parentUl.closest('li.directory-node');
        if (!parentLi) return;
        const parentCheckbox = parentLi.querySelector(':scope > input.directory-checkbox');
        // Stop recursion if parent is disabled or doesn't exist
        if (!parentCheckbox || parentCheckbox.disabled) return;

        // Find DIRECT children checkboxes of the parent UL that are NOT disabled
        const siblingCheckboxes = Array.from(parentUl.querySelectorAll(':scope > li > input[type="checkbox"]:not(:disabled)'));

        if (siblingCheckboxes.length === 0) {
            // If no enabled children, parent cannot be checked or indeterminate
            parentCheckbox.checked = false;
            parentCheckbox.indeterminate = false;
            updateParentCheckboxState(parentCheckbox); // Recurse up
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


    // --- Extension Filter Rendering and Logic ---

    function createExtensionFilters(extensionData, extContainer) {
        extContainer.innerHTML = ''; // Clear previous

        const sortedExtensions = Object.entries(extensionData)
            .filter(([ext, data]) => data.count > 0) // Only show extensions present
            .sort(([extA, dataA], [extB, dataB]) => {
                // Sort primarily by count (desc), then alphabetically
                const countDiff = dataB.count - dataA.count;
                if (countDiff !== 0) return countDiff;
                return extA.localeCompare(extB);
            });

        if (sortedExtensions.length === 0) {
            extContainer.innerHTML = '<p class="text-sm text-gray-500">No file extensions found.</p>';
            return;
        }

        const ul = document.createElement('ul');
        // Use classes defined in main HTML for styling
        ul.className = 'list-none p-0 m-0 flex flex-wrap gap-x-4 gap-y-2';
        extContainer.appendChild(ul);

        sortedExtensions.forEach(([extension, data]) => {
            const li = document.createElement('li');
            li.className = 'inline-flex items-center'; // Use Flexbox for alignment

            const extCheckbox = document.createElement('input');
            extCheckbox.type = 'checkbox';
            // Use specific classes for styling from main CSS
            extCheckbox.className = 'mr-1.5 extension-filter-checkbox h-3.5 w-3.5 accent-teal-500';
            extCheckbox.value = extension;
            data.checkbox = extCheckbox; // Store reference back to the checkbox
            li.appendChild(extCheckbox);

            const extLabel = document.createElement('label');
            extLabel.htmlFor = extCheckbox.id; // Optional: Add unique ID for label association
            // Use specific classes for styling from main CSS
            extLabel.className = 'text-sm text-gray-300 cursor-pointer select-none';
            extLabel.textContent = `${extension} (${data.count})`;
            li.appendChild(extLabel);
            // Make label clickable
            extLabel.addEventListener('click', () => extCheckbox.click());


            ul.appendChild(li);

            // Add change listener to the extension checkbox
            extCheckbox.addEventListener('change', function () {
                if (this.disabled) return;
                const isChecked = this.checked;
                // Update all associated file checkboxes
                data.fileCheckboxes.forEach(fileCheckbox => {
                    if (!fileCheckbox.disabled) {
                        if (fileCheckbox.checked !== isChecked || fileCheckbox.indeterminate) {
                            fileCheckbox.checked = isChecked;
                            fileCheckbox.indeterminate = false; // Clear indeterminate state

                            // Dispatch synthetic change event to trigger parent updates etc.
                            const changeEvent = new Event('change', { bubbles: true });
                            changeEvent.isTrigger = true; // Mark as triggered
                            fileCheckbox.dispatchEvent(changeEvent);
                        }
                    }
                });
                // No need to update parent folder state here, file checkbox listeners handle that.
            });

            // Set initial state of the extension checkbox
            updateExtensionCheckboxState(extension);
        });
    }

    // Updates a single extension checkbox based on its associated file checkboxes
    function updateExtensionCheckboxState(extension) {
        const data = currentExtensionData[extension];
        if (!data || !data.checkbox) return; // No data or checkbox rendered for this extension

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

    // Helper to update an extension checkbox based on a file name change
    function updateExtensionCheckboxStateFromData(filename) {
        const nameParts = filename.split('.');
        const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '[no extension]';
        updateExtensionCheckboxState(extension);
    }


    // Helper to update all extension checkboxes
    function updateAllExtensionCheckboxesStates() {
        Object.keys(currentExtensionData).forEach(updateExtensionCheckboxState);
    }



    // --- Initial Rendering Call ---
    const rootEntries = Object.entries(directoryStructure).sort(([nameA, itemA], [nameB, itemB]) => {
        const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
        const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
        if (isDirA && !isDirB) return -1;
        if (!isDirA && isDirB) return 1;
        return nameA.localeCompare(nameB);
    });

    rootEntries.forEach(([name, item]) => {
        createTreeNode(name, item, rootUl, '', 0);
    });

    // Render extension filters into their dedicated panel container
    createExtensionFilters(currentExtensionData, extContainer);

    // Final icon rendering pass for the whole tree and extension panel
    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({ nodes: [container, extContainer], attrs: { 'stroke-width': 1.5 } });
        } catch (e) { console.error("Lucide error during final tree render:", e) }
    }
}


// --- Exported Functions (Adapting Interface) ---

export function displayFilteredTree(processedTree) {
    // Render tree into Navigator Pane
    const treeContainer = ui.directoryStructureDiv;
    // Render extensions into Extension Filter Panel's content area
    const extensionContainer = ui.extensionFiltersContent;

    if (!treeContainer || !extensionContainer) {
        console.error("Required containers for tree view or extensions not found.");
        return;
    }

    // Clear containers before rendering
    treeContainer.innerHTML = '';
    extensionContainer.innerHTML = '<p class="text-sm text-gray-500">Processing extensions...</p>';


    const { showExcludedFiles, currentRawTree } = getState();
    const hasFiles = currentRawTree.length > 0;
    console.log(`[TreeView] displayFilteredTree received processedTree with ${processedTree.length} items.`);
    console.log(`[TreeView] showExcludedFiles state: ${showExcludedFiles}`);
    const displayTree = showExcludedFiles ? processedTree : processedTree.filter(item => !item.isExcluded);
    console.log(`[TreeView] Rendering tree with ${displayTree.length} items.`);


    if (displayTree.length === 0) {
        const message = hasFiles ? 'No files remaining after filtering.' : 'No files loaded.';
        treeContainer.innerHTML = `<p class="text-sm text-center text-gray-500 p-4">${message}</p>`;
        extensionContainer.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>';
        hideElement(ui.generateTextButton);
        hideElement(ui.treeControlsDiv); // Hide tree controls if tree is empty
        console.log("[TreeView] displayTree is empty, rendering 'no files' message.");
    } else {
        console.log("[TreeView] Calling renderDirectoryStructureInternal...");
        // Sort the processed tree before rendering
        displayTree.sort(sortContents); // Assuming sortContents is compatible



        // Render the tree and extension filters
        renderDirectoryStructureInternal(displayTree, treeContainer, extensionContainer);

        // Show controls now that there's a tree
        showElement(ui.generateTextButton, 'flex'); // Show Generate button
        showElement(ui.treeControlsDiv); // Show tree controls
    }

    // Show/hide relevant panel trigger buttons based on whether files were loaded
    const panelButtons = [ui.commonExclusionsBtn, ui.customPatternsBtn, ui.sizeFiltersBtn, ui.outputOptionsBtn, ui.extensionFiltersBtn, ui.presetsConfigBtn];
    panelButtons.forEach(btn => {
        if (btn) { // Check if button exists
            if (hasFiles) showElement(btn, 'inline-flex');
            else hideElement(btn);
        }
    });
    // Reset button is always available? Or only when files loaded? User choice.
    if (ui.resetSettingsBtn) showElement(ui.resetSettingsBtn, 'inline-flex');

    // Final icon rendering (might be redundant if renderInternal handles it)
    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); // Render all icons
        } catch (e) { console.error("Lucide final render error:", e) }
    }
}


export function getSelectedFiles() {
    if (!ui.directoryStructureDiv) return [];

    // Select only file checkboxes that are checked and NOT within an excluded node
    const checkboxes = ui.directoryStructureDiv.querySelectorAll('li.file-node:not(.excluded-node) > input.file-checkbox:checked');

    return Array.from(checkboxes).map(checkbox => {
        try {
            const fileData = JSON.parse(checkbox.value);
            const li = checkbox.closest('li.file-node');
            const indexOnlyCheckbox = li ? li.querySelector('input.index-only-checkbox') : null;
            // Ensure indexOnly is explicitly false if checkbox not found or not checked
            fileData.indexOnly = indexOnlyCheckbox ? indexOnlyCheckbox.checked : false;
            return fileData;
        } catch (e) {
            console.error("Failed to parse checkbox value or find index-only checkbox:", checkbox.value, e);
            return null; // Return null for failed items
        }
    }).filter(Boolean); // Filter out any null results from errors
}


export function toggleAllFolders(expand) {
    if (!ui.directoryStructureDiv) return;
    // Target only ULs within non-excluded directory nodes
    const uls = ui.directoryStructureDiv.querySelectorAll('li.directory-node:not(.excluded-node) > ul.tree-folder-ul');
    const buttons = ui.directoryStructureDiv.querySelectorAll('li.directory-node:not(.excluded-node) > button.tree-collapse-btn');

    uls.forEach(ul => ul.classList.toggle('hidden', !expand));
    buttons.forEach(button => updateCollapseIcon(button, !expand)); // Update icon based on new state

    // Refresh icons for the buttons only (optimization)
    if (typeof lucide !== 'undefined') {
        try {
            lucide.createIcons({ nodes: Array.from(buttons), attrs: { 'stroke-width': 1.5 } });
        } catch (e) { console.error("Lucide toggleAllFolders error:", e) }
    }
}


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
        updateAllExtensionCheckboxesStates();
    }
}


export function handleSelectByPattern(selectState) {
    if (!ui.directoryStructureDiv || !ui.patternInput) return;
    const pattern = ui.patternInput.value.trim();
    if (!pattern) {
        // alert("Please enter a pattern."); // Avoid alerts
        console.warn("Pattern selection attempted with empty pattern.");
        // Optional: Add visual feedback to input field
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
            // Use the utility function for matching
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
        // Optional: Provide feedback if no files matched or no state changed
        showTemporaryFeedback(selectState ? ui.selectPatternBtn : ui.deselectPatternBtn, `No changes for "${pattern}"`, 1500);

    } else {
        // Update all extension filter states after pattern selection
        updateAllExtensionCheckboxesStates();
        // Optional: Provide feedback on success
        showTemporaryFeedback(selectState ? ui.selectPatternBtn : ui.deselectPatternBtn, `<i data-lucide="check" class="w-4 h-4"></i> Done`, 1000);

    }
    // Clear the pattern input after use? Optional.
    // ui.patternInput.value = '';
}