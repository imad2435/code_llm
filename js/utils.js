/**
 * Formats bytes into a human-readable string (B, KB, MB, GB).
 * @param {number} bytes - The number of bytes.
 * @param {number} [decimals=2] - Number of decimal places.
 * @returns {string} Formatted file size string.
 */
function formatBytes(bytes, decimals = 1) {
    if (bytes === 0 || bytes === null || typeof bytes === 'undefined') return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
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

    // Initialize counts for all potential directory paths
    flatTree.forEach(item => {
        const pathParts = item.path.split('/').filter(Boolean);
        let currentPath = '';
        for (let i = 0; i < pathParts.length - 1; i++) {
            currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i];
            if (!counts[currentPath]) {
                counts[currentPath] = { files: 0, totalSize: 0 };
            }
        }
    });

    // Build structure and accumulate counts
    flatTree.forEach(item => {
        const pathParts = item.path.split('/').filter(Boolean);
        let currentLevel = structure;
        let currentPath = '';

        pathParts.forEach((part, index) => {
            // Update counts for the parent directory
            if (index > 0) {
                const parentPath = pathParts.slice(0, index).join('/');
                if (counts[parentPath]) {
                    counts[parentPath].files += 1;
                    counts[parentPath].totalSize += (item.size || 0);
                }
            }

            if (index === pathParts.length - 1) {
                // It's the file itself
                currentLevel[part] = item; // Store the full file item
            } else {
                // It's a directory
                if (!currentLevel[part]) {
                    currentLevel[part] = {}; // Create directory object if it doesn't exist
                }
                // Ensure we handle cases where a file and directory have the same name prefix
                if (typeof currentLevel[part] !== 'object' || currentLevel[part] === null) {
                    // This case should ideally not happen if input is just files, but safeguard it.
                    // If a file was placed here, convert to dir. This might lose file info if names clash.
                    console.warn(`Path conflict or unexpected structure at: ${currentPath}/${part}`);
                    currentLevel[part] = {};
                }
                currentLevel = currentLevel[part];
                currentPath = currentPath ? `${currentPath}/${part}` : part;
                // Initialize count for this directory if not done already
                if (!counts[currentPath]) {
                    counts[currentPath] = { files: 0, totalSize: 0 };
                }
            }
        });
    });

    // Refine counts: A directory's count should include counts from subdirectories
    // Iterate paths from longest to shortest to propagate counts upwards
    const sortedPaths = Object.keys(counts).sort((a, b) => b.length - a.length);
    sortedPaths.forEach(path => {
        const parts = path.split('/');
        if (parts.length > 1) {
            const parentPath = parts.slice(0, -1).join('/');
            if (counts[parentPath]) {
                counts[parentPath].files += counts[path].files;
                counts[parentPath].totalSize += counts[path].totalSize;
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

    const commonExtensions = ['.js', '.py', '.java', '.c', '.cpp', '.h', '.hpp', '.cs', '.html', '.css', '.scss', '.ts', '.tsx', '.jsx', '.rb', '.php', '.go', '.rs', '.swift', '.kt', '.md', '.json', '.yaml', '.yml', '.xml', '.sh', '.txt'];
    const extensionCheckboxes = {}; // Map extension -> { checkbox, children: [fileCheckboxes] }

    // Build nested structure and get file counts/sizes per directory
    const { structure: directoryStructure, counts: dirCounts } = buildStructureAndCounts(tree);

    // Recursive function to create DOM nodes
    function createTreeNode(name, item, parentUl, currentPath = '', level = 0) {
        const li = document.createElement('li');
        li.className = 'my-1';

        const fullPath = currentPath ? `${currentPath}/${name}` : name;
        const isDirectory = typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob');

        if (isDirectory) {
            createDirectoryNode(li, name, item, parentUl, fullPath, level);
        } else if (item && item.type === 'blob') {
            createFileNode(li, name, item, level);
        } else {
            return; // Skip invalid items
        }

        parentUl.appendChild(li);
    }

    // Create nodes for directories
    function createDirectoryNode(li, name, item, parentUl, fullPath, level) {
        const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0 };
        const isEmpty = dirInfo.files === 0;

        li.classList.add('directory-node');
        if (isEmpty) {
            li.classList.add('empty-folder');
        }

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-2 directory-checkbox align-middle';
        li.appendChild(checkbox);

        const collapseButton = createCollapseButton();
        collapseButton.classList.add('tree-collapse-btn'); // Class for global control
        li.appendChild(collapseButton);

        appendIcon(li, 'folder', isEmpty ? 'text-yellow-400 opacity-60' : 'text-yellow-600'); // Style empty folders

        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'font-medium text-gray-700 align-middle';
        li.appendChild(nameSpan);

        // Add file count
        const countSpan = document.createElement('span');
        countSpan.textContent = `(${dirInfo.files} file${dirInfo.files !== 1 ? 's' : ''})`;
        countSpan.className = 'file-count align-middle';
        li.appendChild(countSpan);

        const ul = document.createElement('ul');
        ul.className = 'ml-6 mt-1 pl-2 border-l border-gray-300 tree-folder-ul'; // Class for global control
        li.appendChild(ul);

        // Sort directory entries: folders first, then files, alphabetically
        const entries = Object.entries(item).sort(([nameA, itemA], [nameB, itemB]) => {
            const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
            const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
            if (isDirA && !isDirB) return -1;
            if (!isDirA && isDirB) return 1;
            return nameA.localeCompare(nameB);
        });

        for (const [childName, childItem] of entries) {
            createTreeNode(childName, childItem, ul, fullPath, level + 1);
        }

        addDirectoryCheckboxListener(checkbox, li);
        addCollapseButtonListener(collapseButton, ul);

        updateParentCheckboxState(checkbox); // Set initial state based on children
        if (level > 1) { // Collapse deeper levels by default
            ul.classList.add('hidden');
            updateCollapseIcon(collapseButton, true);
        }
    }

    // Create nodes for files
    function createFileNode(li, name, item, level) {
        li.classList.add('file-node');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-2 file-checkbox align-middle';
        const cleanPath = item.path.replace(/\\/g, '/').replace(/^\//, '');
        checkbox.value = JSON.stringify({ url: item.url, path: cleanPath, urlType: item.urlType });

        const nameParts = name.split('.');
        const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '';
        const dotExtension = extension ? '.' + extension : '';

        checkbox.checked = commonExtensions.includes(dotExtension);

        if (extension) {
            if (!(extension in extensionCheckboxes)) {
                extensionCheckboxes[extension] = { checkbox: null, children: [] };
            }
            extensionCheckboxes[extension].children.push(checkbox);
        }

        li.appendChild(checkbox);
        appendIcon(li, 'file', 'text-blue-600');

        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'text-gray-600 align-middle';
        li.appendChild(nameSpan);

        // Add file size
        const sizeSpan = document.createElement('span');
        sizeSpan.textContent = formatBytes(item.size);
        sizeSpan.className = 'file-size align-middle';
        li.appendChild(sizeSpan);

        checkbox.addEventListener('change', function () {
            updateParentCheckboxState(this);
            updateExtensionCheckboxState(extension);
        });
    }

    function createCollapseButton() {
        const button = document.createElement('button');
        button.type = 'button';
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
        checkbox.addEventListener('change', function () {
            const isChecked = this.checked;
            const childCheckboxes = li.querySelectorAll(':scope > ul > li > input[type="checkbox"]');
            let stateChanged = false;
            childCheckboxes.forEach(childBox => {
                if (childBox.checked !== isChecked || childBox.indeterminate) {
                    childBox.checked = isChecked;
                    childBox.indeterminate = false;
                    childBox.dispatchEvent(new Event('change', { bubbles: true }));
                    stateChanged = true;
                }
            });
            // Only update extensions if a child state actually changed
            if (stateChanged) {
                updateAllExtensionCheckboxesStates();
            }
        });
    }

    function addCollapseButtonListener(collapseButton, ul) {
        collapseButton.addEventListener('click', function () {
            const isHidden = ul.classList.toggle('hidden');
            updateCollapseIcon(this, isHidden);
            lucide.createIcons();
        });
    }

    function updateCollapseIcon(button, isHidden) {
        const icon = button.querySelector('[data-lucide]');
        if (icon) {
            icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down');
        }
    }

    function updateParentCheckboxState(checkbox) {
        if (!checkbox) return;
        const li = checkbox.closest('li');
        if (!li) return;
        const parentUl = li.parentElement;
        if (!parentUl || parentUl.tagName !== 'UL') return;
        const parentLi = parentUl.closest('li.directory-node');
        if (!parentLi) return;

        const parentCheckbox = parentLi.querySelector(':scope > input.directory-checkbox');
        if (!parentCheckbox) return;

        const siblingCheckboxes = Array.from(parentUl.querySelectorAll(':scope > li > input[type="checkbox"]'));
        if (siblingCheckboxes.length === 0) {
            parentCheckbox.checked = false;
            parentCheckbox.indeterminate = false;
            updateParentCheckboxState(parentCheckbox); // Recurse
            return;
        }

        const checkedCount = siblingCheckboxes.filter(cb => cb.checked).length;
        const indeterminateCount = siblingCheckboxes.filter(cb => cb.indeterminate).length;

        let newCheckedState = false;
        let newIndeterminateState = false;

        if (indeterminateCount > 0) {
            newIndeterminateState = true;
        } else if (checkedCount === 0) {
            // All unchecked
        } else if (checkedCount === siblingCheckboxes.length) {
            newCheckedState = true; // All checked
        } else {
            newIndeterminateState = true; // Some checked
        }

        if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) {
            parentCheckbox.checked = newCheckedState;
            parentCheckbox.indeterminate = newIndeterminateState;
            updateParentCheckboxState(parentCheckbox); // Recurse
        }
    }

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

        const sortedExtensions = Object.entries(extensionCheckboxes).sort(([, dataA], [, dataB]) => dataB.children.length - dataA.children.length);

        sortedExtensions.forEach(([extension, data]) => {
            const li = document.createElement('li');
            li.className = 'inline-flex items-center';

            const extCheckbox = document.createElement('input');
            extCheckbox.type = 'checkbox';
            extCheckbox.className = 'mr-1 extension-filter-checkbox';
            extCheckbox.value = extension;
            data.checkbox = extCheckbox;

            li.appendChild(extCheckbox);

            const extLabel = document.createElement('span');
            extLabel.textContent = `.${extension} (${data.children.length})`;
            extLabel.className = 'text-sm text-gray-600';
            li.appendChild(extLabel);

            ul.appendChild(li);

            extCheckbox.addEventListener('change', function () {
                const isChecked = this.checked;
                data.children.forEach(childFileCheckbox => {
                    if (childFileCheckbox.checked !== isChecked || childFileCheckbox.indeterminate) {
                        childFileCheckbox.checked = isChecked;
                        childFileCheckbox.indeterminate = false;
                        childFileCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
            });
            updateExtensionCheckboxState(extension); // Set initial state
        });
    }

    function updateExtensionCheckboxState(extension) {
        if (!extension || !extensionCheckboxes[extension] || !extensionCheckboxes[extension].checkbox) return;
        const data = extensionCheckboxes[extension];
        const checkbox = data.checkbox;
        const children = data.children;
        if (children.length === 0) {
            checkbox.checked = false;
            checkbox.indeterminate = false;
            return;
        }
        const checkedCount = children.filter(cb => cb.checked).length;
        let newCheckedState = false;
        let newIndeterminateState = false;
        if (checkedCount === 0) { }
        else if (checkedCount === children.length) { newCheckedState = true; }
        else { newIndeterminateState = true; }
        if (checkbox.checked !== newCheckedState || checkbox.indeterminate !== newIndeterminateState) {
            checkbox.checked = newCheckedState;
            checkbox.indeterminate = newIndeterminateState;
        }
    }

    function updateAllExtensionCheckboxesStates() {
        Object.keys(extensionCheckboxes).forEach(updateExtensionCheckboxState);
    }

    // --- Main execution for displayDirectoryStructure ---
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

    createExtensionCheckboxesContainer(); // Create filters section

    lucide.createIcons(); // Render all icons at the end
}

// Sort contents for display purposes (directories first, then files, alphabetically)
function sortContents(a, b) {
    if (!a || !b || !a.path || !b.path) return 0;
    const aPath = a.path.replace(/\\/g, '/');
    const bPath = b.path.replace(/\\/g, '/');
    // Basic path comparison usually works well for nested structures
    return aPath.localeCompare(bPath);
}

// Get selected file data from checkboxes
function getSelectedFiles() {
    const checkboxes = document.querySelectorAll('#directoryStructure input.file-checkbox:checked');
    return Array.from(checkboxes).map(checkbox => {
        try {
            return JSON.parse(checkbox.value);
        } catch (e) {
            console.error("Failed to parse checkbox value:", checkbox.value, e);
            return null;
        }
    }).filter(item => item !== null);
}


/**
 * Adds line numbers to a string.
 * @param {string} text The input text.
 * @returns {string} Text with line numbers prepended.
 */
function addLineNumbersToText(text) {
    if (typeof text !== 'string') return text;
    const lines = text.split('\n');
    // Determine the padding needed for line numbers
    const maxLineNum = lines.length;
    const padding = String(maxLineNum).length;
    return lines.map((line, index) => {
        const lineNumber = String(index + 1).padStart(padding, ' ');
        return `${lineNumber}: ${line}`;
    }).join('\n');
}


/**
 * Formats the collected file contents into a single string based on options.
 * @param {Array} contents - Array of { path: string, text: string }.
 * @param {object} options - Formatting options.
 * @param {boolean} options.includeIndex - Whether to include the directory index.
 * @param {boolean} options.addLineNumbers - Whether to add line numbers to file content.
 * @param {string} options.fileSeparator - Format string for the file separator ({path} placeholder).
 * @returns {string} The final formatted text.
 */
function formatRepoContents(contents, options) {
    let outputText = '';
    let indexText = '';

    // Ensure defaults if options are missing
    const {
        includeIndex = true,
        addLineNumbers = false,
        fileSeparator = '#--- File: {path} ---#'
    } = options || {};

    // Ensure contents is an array and sort by path
    contents = Array.isArray(contents) ? contents.sort((a, b) => (a.path || '').localeCompare(b.path || '')) : [];

    // --- Build Directory Index (if requested) ---
    if (includeIndex) {
        const tree = {};
        contents.forEach(item => {
            if (!item || !item.path) return;
            const parts = item.path.split('/');
            let currentLevel = tree;
            parts.forEach((part, i) => {
                if (!part) return;
                if (!currentLevel[part]) {
                    currentLevel[part] = i === parts.length - 1 ? null : {};
                }
                if (i < parts.length - 1 && currentLevel[part] === null) {
                    currentLevel[part] = {}; // Ensure directory node
                }
                if (typeof currentLevel[part] === 'object') {
                    currentLevel = currentLevel[part];
                }
            });
        });

        function buildIndexString(node, prefix = '', level = 0) {
            let result = '';
            const entries = Object.entries(node).sort(([nameA, subNodeA], [nameB, subNodeB]) => {
                const isDirA = subNodeA !== null; const isDirB = subNodeB !== null;
                if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1;
                return nameA.localeCompare(nameB);
            });
            entries.forEach(([name, subNode], idx) => {
                const isLastItem = idx === entries.length - 1;
                const connector = isLastItem ? '└── ' : '├── ';
                const linePrefix = level > 0 ? prefix + connector : (name ? name + '\n' : ''); // Adjust root prefix
                const childPrefix = level > 0 ? prefix + (isLastItem ? '    ' : '│   ') : '';

                if (level > 0 || name) { // Avoid double printing root when empty prefix
                    result += `${linePrefix}${level > 0 ? name : ''}\n`;
                }
                if (subNode !== null) { // Directory
                    result += buildIndexString(subNode, childPrefix, level + 1);
                }
            });
            return result;
        }
        indexText = buildIndexString(tree).trim(); // Trim final newline if any
        if (!indexText) {
            indexText = "(No files selected or directory structure could not be determined)";
        }
        indexText = `Selected Files Directory Structure:\n\n${indexText}\n`;
    }

    // --- Append File Contents ---
    contents.forEach((item) => {
        if (item && item.path && typeof item.text === 'string') {
            // Create the separator, replacing {path}
            const separator = fileSeparator.replace('{path}', item.path);
            outputText += `\n\n${separator}\n\n`;

            let fileContent = item.text;
            // Add line numbers if requested
            if (addLineNumbers) {
                fileContent = addLineNumbersToText(fileContent);
            }

            outputText += fileContent.trimEnd() + '\n'; // Ensure single newline at end of content
        }
    });

    // --- Combine Index and Contents ---
    const formattedText = includeIndex ? `${indexText}\n${outputText}` : outputText.trimStart(); // Trim leading newlines if no index

    // --- Calculate Token Count ---
    try {
        if (typeof GPTTokenizer_cl100k_base !== 'undefined') {
            const { encode } = GPTTokenizer_cl100k_base;
            const tokensCount = encode(formattedText).length;
            document.getElementById('tokenCount').innerHTML = `Approximate Token Count: ${tokensCount} <a href="https://github.com/niieani/gpt-tokenizer" target="_blank" class="text-blue-500 hover:text-blue-700 underline">(using cl100k_base)</a>`;
        } else {
            document.getElementById('tokenCount').innerHTML = 'Token count unavailable (tokenizer not loaded).';
        }
    } catch (error) {
        document.getElementById('tokenCount').innerHTML = '<span class="text-red-500">Error calculating token count.</span>';
        console.error("Error using tokenizer:", error);
    }

    return formattedText;
}


// Export functions used by index.js
export {
    displayDirectoryStructure,
    sortContents,
    getSelectedFiles,
    formatRepoContents,
    formatBytes // Export helper
};