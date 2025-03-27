/**
 * Formats bytes into a human-readable string (B, KB, MB, GB).
 * @param {number} bytes - The number of bytes.
 * @param {number} [decimals=1] - Number of decimal places.
 * @returns {string} Formatted file size string.
 */
function formatBytes(bytes, decimals = 1) {
    if (bytes === 0 || bytes === null || typeof bytes === 'undefined') return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    // Handle potential edge case where bytes < 1 (though unlikely for file sizes)
    if (bytes < 1) return parseFloat(bytes.toFixed(dm)) + ' ' + sizes[0];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    // Ensure index doesn't go out of bounds for extremely large numbers if needed
    const index = Math.min(i, sizes.length - 1);
    return parseFloat((bytes / Math.pow(k, index)).toFixed(dm)) + ' ' + sizes[index];
}


/**
 * Recursively builds a nested structure representing the directory tree
 * and calculates file counts and total sizes for each directory.
 * @param {Array} flatTree - Flat list of file items { path, size, ... }.
 * @returns {object} - { structure: nested object, counts: { path: { files: number, size: number } } }
 */
function buildStructureAndCounts(flatTree) {
    const structure = {};
    const counts = {}; // Store counts per directory path

    // Initialize counts for all potential directory paths from the flat list
    flatTree.forEach(item => {
        const pathParts = item.path.split('/').filter(Boolean);
        let currentPath = '';
        // Iterate up to the parent directory of the item
        for (let i = 0; i < pathParts.length - 1; i++) {
            currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i];
            if (!counts[currentPath]) {
                counts[currentPath] = { files: 0, totalSize: 0 };
            }
        }
        // Also ensure the root "" path exists if there are files directly in root
        if (pathParts.length > 1 && !counts[""]) {
            counts[""] = { files: 0, totalSize: 0 }; // Represents the root
        }
    });


    // Build structure and accumulate initial file counts/sizes at their direct location
    flatTree.forEach(item => {
        const pathParts = item.path.split('/').filter(Boolean);
        let currentLevel = structure;
        let currentPath = '';

        pathParts.forEach((part, index) => {
            const isLastPart = index === pathParts.length - 1;

            if (isLastPart) {
                // It's the file itself
                currentLevel[part] = item; // Store the full file item
                // Add file's size and count (as 1) to its immediate parent directory count
                const parentPath = pathParts.slice(0, -1).join('/');
                if (counts[parentPath] !== undefined) { // Handle root case where parentPath is ""
                    counts[parentPath].files += 1;
                    counts[parentPath].totalSize += (item.size || 0);
                } else if (parentPath === "" && pathParts.length === 1) {
                    // File is in the root, ensure root count exists
                    if (!counts[""]) counts[""] = { files: 0, totalSize: 0 };
                    counts[""].files += 1;
                    counts[""].totalSize += (item.size || 0);
                }

            } else {
                // It's a directory part
                if (!currentLevel[part]) {
                    currentLevel[part] = {}; // Create directory object if it doesn't exist
                }
                // Ensure we handle cases where a file and directory have the same name prefix (less likely with good input)
                if (typeof currentLevel[part] !== 'object' || currentLevel[part] === null || currentLevel[part].type === 'blob') {
                    // If a file was somehow placed here, or it's not an object, force it to be a directory object.
                    // This might indicate an issue with the input 'flatTree' if it happens often.
                    if (currentLevel[part] && currentLevel[part].type === 'blob') {
                        console.warn(`Path conflict: Directory path component '${part}' clashes with a file item at the same level. Overwriting with directory structure.`);
                    }
                    currentLevel[part] = {};
                }
                currentLevel = currentLevel[part];
                currentPath = currentPath ? `${currentPath}/${part}` : part;
                // Initialize count for this directory if not done already (redundant due to pre-initialization, but safe)
                if (!counts[currentPath]) {
                    counts[currentPath] = { files: 0, totalSize: 0 };
                }
            }
        });
    });

    // Refine counts: Propagate counts from subdirectories upwards
    // Iterate paths from longest to shortest to ensure children are processed before parents
    const sortedPaths = Object.keys(counts).sort((a, b) => b.split('/').length - a.split('/').length);

    sortedPaths.forEach(path => {
        if (path === "") return; // Skip root path itself in this propagation step
        const parts = path.split('/');
        if (parts.length > 0) { // Should always be true unless path is ""
            const parentPath = parts.slice(0, -1).join('/');
            // Check if parentPath exists in counts (it should, including the "" root path)
            if (counts[parentPath] !== undefined) {
                // Add the child directory's counts to its parent
                // Note: We only add counts from DIRECT subdirectories in this refined step.
                // Files were already added in the previous loop.
                // This avoids double-counting files.
                // Let's rethink: The initial loop adds *files* to their *direct* parent.
                // This loop needs to add *directory totals* to *their* direct parent.
                counts[parentPath].files += counts[path].files; // Add subdirectory's file count
                counts[parentPath].totalSize += counts[path].totalSize; // Add subdirectory's total size
            }
        }
    });

    return { structure, counts };
}


/**
 * Displays the directory structure in the DOM.
 * @param {Array} tree - Flat list of file items { path, type, url, urlType, size }.
 * @param {HTMLElement} container - The container element for the directory structure.
 * @param {HTMLElement} extContainer - The container for extension filters.
 */
function displayDirectoryStructure(tree, container, extContainer) {
    // Ensure tree is an array
    tree = Array.isArray(tree) ? tree : [];

    container.innerHTML = ''; // Clear previous structure
    const rootUl = document.createElement('ul');
    rootUl.className = 'list-none p-0 m-0';
    container.appendChild(rootUl);

    // Define common code extensions for default selection
    const commonExtensions = ['.js', '.py', '.java', '.c', '.cpp', '.h', '.hpp', '.cs', '.html', '.css', '.scss', '.ts', '.tsx', '.jsx', '.rb', '.php', '.go', '.rs', '.swift', '.kt', '.md', '.json', '.yaml', '.yml', '.xml', '.sh', '.txt'];
    const extensionCheckboxes = {}; // Map extension -> { checkbox, children: [fileCheckboxes] }

    // Build nested structure and get file counts/sizes per directory
    const { structure: directoryStructure, counts: dirCounts } = buildStructureAndCounts(tree);

    // Recursive function to create DOM nodes
    function createTreeNode(name, item, parentUl, currentPath = '', level = 0) {
        const li = document.createElement('li');
        li.className = 'my-1';

        const fullPath = currentPath ? `${currentPath}/${name}` : name;
        // Determine if item represents a directory based on structure (is an object, not a file item)
        const isDirectory = typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob');

        if (isDirectory) {
            createDirectoryNode(li, name, item, parentUl, fullPath, level);
        } else if (item && item.type === 'blob') { // It's a file item
            createFileNode(li, name, item, level);
        } else {
            // Skip null items or unexpected types that might appear in structure
            console.warn(`Skipping invalid item in structure: ${name} at path ${currentPath}`);
            return;
        }

        parentUl.appendChild(li);
    }

    // Create nodes for directories
    function createDirectoryNode(li, name, item, parentUl, fullPath, level) {
        // Get count info for this specific directory path
        const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0 };
        // Determine if the directory is effectively empty (contains no files within its subtree)
        const isEmpty = dirInfo.files === 0;

        li.classList.add('directory-node');
        if (isEmpty) {
            li.classList.add('empty-folder');
        }

        // Directory checkbox
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-2 directory-checkbox align-middle';
        // Directories start unchecked/indeterminate until children states are propagated
        checkbox.checked = false;
        checkbox.indeterminate = false;
        li.appendChild(checkbox);

        // Collapse/Expand button
        const collapseButton = createCollapseButton();
        collapseButton.classList.add('tree-collapse-btn'); // Class for global control
        li.appendChild(collapseButton);

        // Folder Icon
        appendIcon(li, 'folder', isEmpty ? 'text-yellow-400 opacity-60' : 'text-yellow-600'); // Style empty folders

        // Directory Name
        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'font-medium text-gray-700 align-middle';
        li.appendChild(nameSpan);

        // File count and total size for the directory subtree
        const countSpan = document.createElement('span');
        countSpan.textContent = `(${dirInfo.files} file${dirInfo.files !== 1 ? 's' : ''}, ${formatBytes(dirInfo.totalSize)})`;
        countSpan.className = 'file-count align-middle';
        li.appendChild(countSpan);

        // UL for children
        const ul = document.createElement('ul');
        ul.className = 'ml-6 mt-1 pl-2 border-l border-gray-300 tree-folder-ul'; // Class for global control
        li.appendChild(ul);

        // Sort directory entries: folders first, then files, alphabetically
        const entries = Object.entries(item).sort(([nameA, itemA], [nameB, itemB]) => {
            const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
            const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
            if (isDirA && !isDirB) return -1; // Directories first
            if (!isDirA && isDirB) return 1; // Files after directories
            return nameA.localeCompare(nameB); // Alphabetical sort otherwise
        });

        // Recursively create child nodes
        for (const [childName, childItem] of entries) {
            createTreeNode(childName, childItem, ul, fullPath, level + 1);
        }

        // Add event listeners AFTER children are potentially created
        addDirectoryCheckboxListener(checkbox, li);
        addCollapseButtonListener(collapseButton, ul);

        // --- REMOVED initial update call from here ---
        // updateParentCheckboxState(checkbox); // DON'T CALL HERE - children states aren't ready

        // Collapse deeper levels by default
        if (level > 1) {
            ul.classList.add('hidden');
            updateCollapseIcon(collapseButton, true);
        }
    }

    // Create nodes for files
    function createFileNode(li, name, item, level) {
        li.classList.add('file-node');

        // File checkbox
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-2 file-checkbox align-middle';
        // Ensure path is clean (should be already, but double-check)
        const cleanPath = (item.path || '').replace(/\\/g, '/').replace(/^\//, '');
        checkbox.value = JSON.stringify({ url: item.url, path: cleanPath, urlType: item.urlType });

        // Determine extension for default checking and filtering
        const nameParts = name.split('.');
        const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '';
        const dotExtension = extension ? '.' + extension : ''; // e.g., '.js'

        // Set initial checked state based on common extensions
        checkbox.checked = commonExtensions.includes(dotExtension);

        // Add to extension filter map if applicable
        if (extension) {
            if (!(extension in extensionCheckboxes)) {
                // Initialize if first time seeing this extension
                extensionCheckboxes[extension] = { checkbox: null, children: [] };
            }
            extensionCheckboxes[extension].children.push(checkbox);
        }

        li.appendChild(checkbox); // Add checkbox to LI

        // File Icon
        appendIcon(li, 'file', 'text-blue-600');

        // File Name
        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'text-gray-600 align-middle';
        li.appendChild(nameSpan);

        // File Size
        const sizeSpan = document.createElement('span');
        sizeSpan.textContent = formatBytes(item.size);
        sizeSpan.className = 'file-size align-middle';
        li.appendChild(sizeSpan);

        // --- START FIX ---
        // If the checkbox was checked by default, trigger the parent update mechanism
        if (checkbox.checked) {
            // Use setTimeout to ensure this runs after the current JS execution context,
            // giving the browser time to potentially finish rendering and attach listeners.
            setTimeout(() => {
                updateParentCheckboxState(checkbox); // Propagate state upwards
                updateExtensionCheckboxState(extension); // Update filter checkbox state
            }, 0);
        }
        // --- END FIX ---


        // Add change listener for user interactions AND for programmatic changes (like select all)
        checkbox.addEventListener('change', function () {
            updateParentCheckboxState(this); // Update parent directory checkboxes
            updateExtensionCheckboxState(extension); // Update extension filter checkbox
        });
    }

    function createCollapseButton() {
        const button = document.createElement('button');
        button.type = 'button';
        // Set initial icon (expanded)
        button.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>';
        button.className = 'mr-1 text-gray-500 hover:text-gray-700 focus:outline-none align-middle';
        return button;
    }

    function appendIcon(element, iconName, colorClass = '') {
        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', iconName);
        icon.className = `inline-block w-4 h-4 mr-1 align-middle ${colorClass}`;
        element.appendChild(icon);
    }

    function addDirectoryCheckboxListener(checkbox, li) {
        checkbox.addEventListener('change', function (event) {
            // Prevent infinite loops if triggered programmatically
            if (event.isTrigger) return;

            const isChecked = this.checked;
            // When a directory is manually checked/unchecked, apply the state to all descendants
            const childCheckboxes = li.querySelectorAll(':scope > ul input[type="checkbox"]'); // Select ALL descendants
            let stateChanged = false;

            childCheckboxes.forEach(childBox => {
                // Only change if needed, prevents unnecessary event dispatching
                if (childBox.checked !== isChecked || childBox.indeterminate) {
                    childBox.checked = isChecked;
                    childBox.indeterminate = false; // Explicitly set state

                    // Programmatically trigger 'change' on children so their listeners update further down/up/extensions
                    const changeEvent = new Event('change', { bubbles: true });
                    // changeEvent.isTrigger = true; // Mark as programmatic (optional, for complex debugging)
                    childBox.dispatchEvent(changeEvent);
                    stateChanged = true;
                }
            });

            // If direct interaction caused changes, update parent and extensions
            if (stateChanged) {
                updateParentCheckboxState(this); // Ensure parent reflects this change
                updateAllExtensionCheckboxesStates(); // Update all filters
            } else if (!this.indeterminate) {
                // If the state didn't change descendants but indeterminate was cleared by user click
                updateParentCheckboxState(this);
            }
        });
    }

    function addCollapseButtonListener(collapseButton, ul) {
        collapseButton.addEventListener('click', function () {
            // Toggle visibility of the child UL
            const isHidden = ul.classList.toggle('hidden');
            // Update the button's icon
            updateCollapseIcon(this, isHidden);
            // Re-render Lucide icons if necessary (usually needed after changing attributes)
            lucide.createIcons();
        });
    }

    function updateCollapseIcon(button, isHidden) {
        const icon = button.querySelector('[data-lucide]');
        if (icon) {
            // Change icon based on visibility state
            icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down');
        }
    }

    // Updates a parent directory's checkbox based on the state of its immediate children
    function updateParentCheckboxState(childCheckbox) {
        if (!childCheckbox) return;
        const li = childCheckbox.closest('li'); // The LI containing the child checkbox
        if (!li) return;
        const parentUl = li.parentElement; // The UL containing this LI
        if (!parentUl || !parentUl.classList.contains('tree-folder-ul')) return; // Stop if we've reached the root or not in a folder UL
        const parentLi = parentUl.closest('li.directory-node'); // The parent directory's LI
        if (!parentLi) return; // Should have a parent LI if inside tree-folder-ul

        const parentCheckbox = parentLi.querySelector(':scope > input.directory-checkbox'); // The parent directory's checkbox
        if (!parentCheckbox) return; // Should always find it

        // Get all immediate children checkboxes (files and directories) within the parent UL
        const siblingCheckboxes = Array.from(parentUl.querySelectorAll(':scope > li > input[type="checkbox"]'));
        if (siblingCheckboxes.length === 0) {
            // Directory is empty, should be unchecked
            parentCheckbox.checked = false;
            parentCheckbox.indeterminate = false;
            updateParentCheckboxState(parentCheckbox); // Recurse upwards
            return;
        }

        // Count states of immediate children
        const checkedCount = siblingCheckboxes.filter(cb => cb.checked).length;
        const indeterminateCount = siblingCheckboxes.filter(cb => cb.indeterminate).length;
        const totalCount = siblingCheckboxes.length;

        let newCheckedState = false;
        let newIndeterminateState = false;

        if (indeterminateCount > 0) {
            // If any child is indeterminate, the parent must be indeterminate
            newIndeterminateState = true;
        } else if (checkedCount === 0) {
            // If no children are checked (and none indeterminate), parent is unchecked
            newCheckedState = false;
        } else if (checkedCount === totalCount) {
            // If all children are checked (and none indeterminate), parent is checked
            newCheckedState = true;
        } else {
            // If some are checked but not all (and none indeterminate), parent is indeterminate
            newIndeterminateState = true;
        }

        // Only update and recurse if the state actually changes
        if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) {
            parentCheckbox.checked = newCheckedState;
            parentCheckbox.indeterminate = newIndeterminateState;
            updateParentCheckboxState(parentCheckbox); // Recurse upwards
        }
    }

    // Creates the extension filter section
    function createExtensionCheckboxesContainer() {
        extContainer.innerHTML = ''; // Clear previous filters
        extContainer.className = 'mt-4 p-3 border border-gray-200 rounded bg-gray-50';

        if (Object.keys(extensionCheckboxes).length === 0) {
            extContainer.innerHTML = '<p class="text-sm text-gray-500">No file extensions found for filtering.</p>';
            return;
        }

        const label = document.createElement('label');
        label.textContent = 'Filter by file extensions:';
        label.className = 'block text-sm font-medium text-gray-700 mb-2';
        extContainer.appendChild(label);

        const ul = document.createElement('ul');
        ul.className = 'list-none p-0 m-0 flex flex-wrap gap-x-4 gap-y-1';
        extContainer.appendChild(ul);

        // Sort extensions by count (most frequent first) or alphabetically
        const sortedExtensions = Object.entries(extensionCheckboxes).sort(([extA, dataA], [extB, dataB]) => {
            // Primary sort: count descending
            const countDiff = dataB.children.length - dataA.children.length;
            if (countDiff !== 0) return countDiff;
            // Secondary sort: extension alphabetically
            return extA.localeCompare(extB);
        });

        sortedExtensions.forEach(([extension, data]) => {
            const li = document.createElement('li');
            li.className = 'inline-flex items-center';

            const extCheckbox = document.createElement('input');
            extCheckbox.type = 'checkbox';
            extCheckbox.className = 'mr-1 extension-filter-checkbox h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded'; // Apply consistent styling
            extCheckbox.value = extension;
            data.checkbox = extCheckbox; // Store reference

            li.appendChild(extCheckbox);

            const extLabel = document.createElement('span');
            extLabel.textContent = `.${extension} (${data.children.length})`;
            extLabel.className = 'text-sm text-gray-600 cursor-pointer'; // Make label clickable
            extLabel.onclick = () => extCheckbox.click(); // Click label toggles checkbox
            li.appendChild(extLabel);

            ul.appendChild(li);

            // Listener for extension filter checkboxes
            extCheckbox.addEventListener('change', function () {
                const isChecked = this.checked;
                // Check/uncheck all associated file checkboxes
                data.children.forEach(childFileCheckbox => {
                    if (childFileCheckbox.checked !== isChecked || childFileCheckbox.indeterminate) {
                        childFileCheckbox.checked = isChecked;
                        childFileCheckbox.indeterminate = false; // Clear indeterminate state
                        // Dispatch change event so parent directories update
                        childFileCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
            });
            // Set initial state AFTER attaching listener
            updateExtensionCheckboxState(extension);
        });
    }

    // Updates the state (checked/indeterminate) of a single extension filter checkbox
    function updateExtensionCheckboxState(extension) {
        if (!extension || !extensionCheckboxes[extension] || !extensionCheckboxes[extension].checkbox) return;

        const data = extensionCheckboxes[extension];
        const checkbox = data.checkbox;
        const children = data.children; // Associated file checkboxes

        if (children.length === 0) {
            checkbox.checked = false;
            checkbox.indeterminate = false;
            return;
        }

        const checkedCount = children.filter(cb => cb.checked).length;
        const totalCount = children.length;
        let newCheckedState = false;
        let newIndeterminateState = false;

        if (checkedCount === 0) { } // All unchecked
        else if (checkedCount === totalCount) { newCheckedState = true; } // All checked
        else { newIndeterminateState = true; } // Some checked

        // Only update if state changes
        if (checkbox.checked !== newCheckedState || checkbox.indeterminate !== newIndeterminateState) {
            checkbox.checked = newCheckedState;
            checkbox.indeterminate = newIndeterminateState;
        }
    }

    // Updates all extension filter checkboxes (used after mass select/deselect)
    function updateAllExtensionCheckboxesStates() {
        Object.keys(extensionCheckboxes).forEach(updateExtensionCheckboxState);
    }

    // --- Main execution flow for displayDirectoryStructure ---

    // Build the initial tree structure in the DOM recursively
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

    // NOTE: The fix involves calling updateParentCheckboxState from createFileNode via setTimeout
    // No explicit post-processing loop is needed here anymore.

    // Create the extension filters section based on collected data
    createExtensionCheckboxesContainer();

    // Render all Lucide icons used in the structure
    lucide.createIcons();
}

// Sort contents (files/folders) for consistent display
// Primarily alphabetical path sort, could be refined if strict folder-first needed everywhere
function sortContents(a, b) {
    if (!a || !b || !a.path || !b.path) return 0;
    const aPath = a.path.replace(/\\/g, '/');
    const bPath = b.path.replace(/\\/g, '/');
    // Simple path comparison works well for nesting
    return aPath.localeCompare(bPath);
}

// Get selected file data from checked file checkboxes
function getSelectedFiles() {
    const checkboxes = document.querySelectorAll('#directoryStructure input.file-checkbox:checked');
    return Array.from(checkboxes).map(checkbox => {
        try {
            // Parse the JSON stored in the checkbox value attribute
            return JSON.parse(checkbox.value);
        } catch (e) {
            console.error("Failed to parse checkbox value:", checkbox.value, e);
            return null; // Return null for invalid entries
        }
    }).filter(item => item !== null); // Filter out any nulls from parsing errors
}


/**
 * Adds line numbers to a string.
 * @param {string} text The input text.
 * @returns {string} Text with line numbers prepended.
 */
function addLineNumbersToText(text) {
    // Return input directly if not a non-empty string
    if (typeof text !== 'string' || text === '') return text;
    const lines = text.split('\n');
    // Determine the padding needed for line numbers (based on total lines)
    const maxLineNum = lines.length;
    const padding = String(maxLineNum).length;
    // Map each line to format with padded line number
    return lines.map((line, index) => {
        const lineNumber = String(index + 1).padStart(padding, ' ');
        return `${lineNumber}: ${line}`;
    }).join('\n'); // Join lines back with newline characters
}


/**
 * Formats the collected file contents into a single string based on options.
 * Calculates approximate token count.
 * @param {Array} contents - Array of { path: string, text: string }.
 * @param {object} options - Formatting options.
 * @param {boolean} options.includeIndex - Whether to include the directory index.
 * @param {boolean} options.addLineNumbers - Whether to add line numbers to file content.
 * @param {string} options.fileSeparator - Format string for the file separator ({path} placeholder).
 * @returns {string} The final formatted text.
 */
function formatRepoContents(contents, options) {
    let outputText = '';
    let indexText = ''; // For the directory structure index

    // Ensure defaults if options are missing or incomplete
    const {
        includeIndex = true,
        addLineNumbers = false,
        fileSeparator = '#--- File: {path} ---#' // Default separator format
    } = options || {};

    // Ensure contents is an array and sort by path for consistent output order
    contents = Array.isArray(contents) ? contents.sort((a, b) => (a.path || '').localeCompare(b.path || '')) : [];

    // --- Build Directory Index (if requested) ---
    if (includeIndex) {
        const tree = {}; // Build a nested object representing the structure of selected files
        contents.forEach(item => {
            if (!item || !item.path) return; // Skip invalid items
            const parts = item.path.split('/');
            let currentLevel = tree;
            parts.forEach((part, i) => {
                if (!part) return; // Skip empty parts (e.g., from "//")
                const isLastPart = i === parts.length - 1;
                if (!currentLevel[part]) {
                    // If part doesn't exist, create it. Mark as null if it's the file, {} if directory part.
                    currentLevel[part] = isLastPart ? null : {};
                } else if (!isLastPart && currentLevel[part] === null) {
                    // If a file placeholder exists where a directory should be, convert to directory
                    currentLevel[part] = {};
                }
                // Move to the next level if it's an object (directory)
                if (typeof currentLevel[part] === 'object' && currentLevel[part] !== null) {
                    currentLevel = currentLevel[part];
                }
            });
        });

        // Recursive function to build the ASCII-like tree string
        function buildIndexString(node, prefix = '', level = 0) {
            let result = '';
            // Sort entries: directories first, then files, alphabetically
            const entries = Object.entries(node).sort(([nameA, subNodeA], [nameB, subNodeB]) => {
                const isDirA = subNodeA !== null; const isDirB = subNodeB !== null;
                if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1;
                return nameA.localeCompare(nameB);
            });
            entries.forEach(([name, subNode], idx) => {
                const isLastItem = idx === entries.length - 1;
                // Determine connector based on position
                const connector = isLastItem ? '└── ' : '├── ';
                // Indentation for the current line
                const linePrefix = level > 0 ? prefix + connector : ''; // No connector for root items
                // Prefix for children of the current node
                const childPrefix = level > 0 ? prefix + (isLastItem ? '    ' : '│   ') : '';

                // Add the current item's line
                result += `${linePrefix}${name}\n`;

                // If it's a directory (subNode is an object), recurse
                if (subNode !== null) {
                    result += buildIndexString(subNode, childPrefix, level + 1);
                }
            });
            return result;
        }
        // Build the index string starting from the root
        indexText = buildIndexString(tree).trimEnd(); // Trim final newline if any
        if (!indexText && contents.length > 0) {
            // Handle case where files might be in root, resulting in empty string from buildIndexString
            indexText = contents.map(c => c.path).join('\n');
        } else if (!indexText) {
            indexText = "(No files selected or directory structure could not be determined)";
        }
        indexText = `Selected Files Directory Structure:\n\n${indexText}\n`; // Add surrounding text
    }

    // --- Append File Contents ---
    contents.forEach((item) => {
        // Ensure item is valid and has string content
        if (item && item.path && typeof item.text === 'string') {
            // Create the separator, replacing {path} placeholder
            const separator = fileSeparator.replace('{path}', item.path);
            // Add separator and newlines
            outputText += `\n\n${separator}\n\n`;

            let fileContent = item.text;
            // Add line numbers if requested
            if (addLineNumbers) {
                fileContent = addLineNumbersToText(fileContent);
            }
            // Append content, trim trailing whitespace, ensure single newline at end
            outputText += fileContent.trimEnd() + '\n';
        }
    });

    // --- Combine Index and Contents ---
    // Trim leading newlines from outputText if there's no index part
    const finalFormattedText = includeIndex ? `${indexText}\n${outputText}` : outputText.trimStart();

    // --- Calculate Token Count ---
    const tokenCountElement = document.getElementById('tokenCount'); // Cache element lookup
    try {
        // Check if the specific tokenizer is loaded
        if (typeof GPTTokenizer_cl100k_base !== 'undefined') {
            const { encode } = GPTTokenizer_cl100k_base; // Destructure encode function
            // Encode the final text to get token count
            const tokensCount = encode(finalFormattedText).length;
            // Display count and link to tokenizer source
            tokenCountElement.innerHTML = `Approximate Token Count: ${tokensCount} <a href="https://github.com/niieani/gpt-tokenizer" target="_blank" class="text-blue-500 hover:text-blue-700 underline">(using cl100k_base)</a>`;
        } else {
            // Tokenizer not available message
            tokenCountElement.innerHTML = 'Token count unavailable (tokenizer not loaded).';
        }
    } catch (error) {
        // Handle errors during tokenization
        tokenCountElement.innerHTML = '<span class="text-red-500">Error calculating token count.</span>';
        console.error("Error using tokenizer:", error);
    }

    return finalFormattedText; // Return the combined text
}


// Export functions used by index.js
export {
    displayDirectoryStructure,
    sortContents,
    getSelectedFiles,
    formatRepoContents,
    formatBytes // Also export helper if needed elsewhere (though maybe not)
};