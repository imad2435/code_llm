// No changes needed in this file's content.
// It provides shared utility functions used by the local flow.
// Ensure it's still present and correctly imported by js/index.js.

// Display directory structure

function displayDirectoryStructure(tree) {
    // Ensure tree is an array and filter for blobs only before sorting
    tree = Array.isArray(tree) ? tree.filter(item => item.type === 'blob').sort(sortContents) : [];

    const container = document.getElementById('directoryStructure');
    container.innerHTML = ''; // Clear previous structure
    const rootUl = document.createElement('ul');
    rootUl.className = 'list-none p-0 m-0'; // Basic styling reset
    container.appendChild(rootUl);

    // Common extensions to check by default (adjust as needed)
    const commonExtensions = ['.js', '.py', '.java', '.c', '.cpp', '.h', '.hpp', '.cs', '.html', '.css', '.scss', '.ts', '.tsx', '.jsx', '.rb', '.php', '.go', '.rs', '.swift', '.kt', '.md', '.json', '.yaml', '.yml', '.xml', '.sh', '.txt'];
    const directoryStructure = {};
    const extensionCheckboxes = {}; // Map extension -> { checkbox, children: [fileCheckboxes] }

    // Build nested directory structure object
    tree.forEach(item => {
        // Ensure path uses forward slashes and handle root representation
        const path = item.path.replace(/\\/g, '/');
        const pathParts = path.split('/').filter(part => part !== ''); // Remove empty parts from leading/trailing/double slashes

        let currentLevel = directoryStructure;

        pathParts.forEach((part, index) => {
            if (!currentLevel[part]) {
                // If it's the last part, store the file item, otherwise create an empty object for the directory
                currentLevel[part] = index === pathParts.length - 1 ? item : {};
            }
            // Move to the next level
            currentLevel = currentLevel[part];
        });
    });

    // Recursive function to create DOM nodes for the tree
    function createTreeNode(name, item, parentUl, level = 0) {
        const li = document.createElement('li');
        li.className = 'my-1'; // Adjust spacing as needed

        const isDirectory = typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob');

        if (isDirectory) {
            createDirectoryNode(li, name, item, parentUl, level);
        } else if (item && item.type === 'blob') { // Ensure it's a valid file item
            createFileNode(li, name, item, level);
        } else {
            // Skip invalid entries
            console.warn("Skipping invalid item in tree:", name, item);
            return;
        }

        parentUl.appendChild(li);
    }

    // Create nodes for directories
    function createDirectoryNode(li, name, item, parentUl, level) {
        li.classList.add('directory-node');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-2 directory-checkbox align-middle';
        li.appendChild(checkbox);

        const collapseButton = createCollapseButton();
        li.appendChild(collapseButton);

        appendIcon(li, 'folder', 'text-yellow-600'); // Added color hint
        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'font-medium text-gray-700 align-middle';
        li.appendChild(nameSpan);

        const ul = document.createElement('ul');
        ul.className = 'ml-6 mt-1 pl-2 border-l border-gray-300'; // Indentation and guide line
        li.appendChild(ul);

        // Sort directory entries: folders first, then files, alphabetically
        const entries = Object.entries(item).sort(([nameA, itemA], [nameB, itemB]) => {
            const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
            const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
            if (isDirA && !isDirB) return -1; // Directories first
            if (!isDirA && isDirB) return 1; // Files after directories
            return nameA.localeCompare(nameB); // Alphabetical sort
        });

        for (const [childName, childItem] of entries) {
            createTreeNode(childName, childItem, ul, level + 1);
        }

        addDirectoryCheckboxListener(checkbox, li);
        addCollapseButtonListener(collapseButton, ul);

        // Set initial state after children are added
        updateParentCheckboxState(checkbox);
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
        // Store necessary info in value. Ensure path consistency.
        const cleanPath = item.path.replace(/\\/g, '/').replace(/^\//, '');
        checkbox.value = JSON.stringify({ url: item.url, path: cleanPath, urlType: item.urlType });

        // Determine file extension
        const nameParts = name.split('.');
        const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '';
        const dotExtension = extension ? '.' + extension : '';

        // Check if it's a common extension for default selection
        checkbox.checked = commonExtensions.includes(dotExtension);

        // Register extension for filtering
        if (extension) {
            if (!(extension in extensionCheckboxes)) {
                extensionCheckboxes[extension] = {
                    checkbox: null, // Placeholder, will be created later
                    children: []
                };
            }
            extensionCheckboxes[extension].children.push(checkbox);
        }

        li.appendChild(checkbox);
        appendIcon(li, 'file', 'text-blue-600'); // Added color hint

        const nameSpan = document.createElement('span');
        nameSpan.textContent = name;
        nameSpan.className = 'text-gray-600 align-middle';
        li.appendChild(nameSpan);

        // Add listener to update parent/extension states when this checkbox changes
        checkbox.addEventListener('change', function () {
            updateParentCheckboxState(this);
            updateExtensionCheckboxState(extension);
        });
    }

    // Helper to create collapse button
    function createCollapseButton() {
        const collapseButton = document.createElement('button');
        collapseButton.type = 'button'; // Important for forms
        collapseButton.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>';
        collapseButton.className = 'mr-1 text-gray-500 hover:text-gray-700 focus:outline-none align-middle';
        return collapseButton;
    }

    // Helper to append Lucide icons
    function appendIcon(element, iconName, colorClass = '') {
        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', iconName);
        icon.className = `inline-block w-4 h-4 mr-1 align-middle ${colorClass}`;
        element.appendChild(icon);
    }

    // Listener for directory checkbox changes
    function addDirectoryCheckboxListener(checkbox, li) {
        checkbox.addEventListener('change', function () {
            const isChecked = this.checked;
            // Find direct children checkboxes (files and nested directories)
            const childCheckboxes = li.querySelectorAll(':scope > ul > li > input[type="checkbox"]');
            childCheckboxes.forEach(childBox => {
                if (childBox.checked !== isChecked || childBox.indeterminate) {
                    childBox.checked = isChecked;
                    childBox.indeterminate = false;
                    // Manually trigger change event for nested directories/files to update their state
                    childBox.dispatchEvent(new Event('change', { bubbles: true }));
                }
            });
            // Update extension filters after bulk change
            updateAllExtensionCheckboxesStates();
        });
    }

    // Listener for collapse button clicks
    function addCollapseButtonListener(collapseButton, ul) {
        collapseButton.addEventListener('click', function () {
            const isHidden = ul.classList.toggle('hidden');
            updateCollapseIcon(this, isHidden);
            lucide.createIcons(); // Re-render the changed icon
        });
    }

    // Helper to update collapse icon state
    function updateCollapseIcon(button, isHidden) {
        const icon = button.querySelector('[data-lucide]');
        if (icon) {
            icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down');
        }
    }

    // Recursive function to update parent checkbox state (checked/indeterminate)
    function updateParentCheckboxState(checkbox) {
        if (!checkbox) return;
        const li = checkbox.closest('li');
        if (!li) return;
        const parentUl = li.parentElement;
        if (!parentUl || parentUl.tagName !== 'UL') return;
        const parentLi = parentUl.closest('li.directory-node');
        if (!parentLi) return; // Reached root or structure error

        const parentCheckbox = parentLi.querySelector(':scope > input.directory-checkbox');
        if (!parentCheckbox) return; // Should not happen

        // Get all direct child checkboxes (files and directories)
        const siblingCheckboxes = Array.from(parentUl.querySelectorAll(':scope > li > input[type="checkbox"]'));
        if (siblingCheckboxes.length === 0) {
            parentCheckbox.checked = false;
            parentCheckbox.indeterminate = false;
            // Recurse upwards
            updateParentCheckboxState(parentCheckbox);
            return;
        }

        const checkedCount = siblingCheckboxes.filter(cb => cb.checked).length;
        const indeterminateCount = siblingCheckboxes.filter(cb => cb.indeterminate).length;

        let newCheckedState = false;
        let newIndeterminateState = false;

        if (indeterminateCount > 0) {
            newIndeterminateState = true;
        } else if (checkedCount === 0) {
            // All children unchecked
        } else if (checkedCount === siblingCheckboxes.length) {
            newCheckedState = true; // All children checked
        } else {
            newIndeterminateState = true; // Some children checked
        }

        // Update only if state changed to prevent infinite loops
        if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) {
            parentCheckbox.checked = newCheckedState;
            parentCheckbox.indeterminate = newIndeterminateState;
            // Recurse upwards
            updateParentCheckboxState(parentCheckbox);
        }
    }

    // Create and manage extension filter checkboxes
    function createExtensionCheckboxesContainer() {
        const container = document.getElementById('extentionCheckboxes');
        container.innerHTML = ''; // Clear previous filters
        container.className = 'mt-4 p-3 border border-gray-200 rounded bg-gray-50'; // Style the container

        if (Object.keys(extensionCheckboxes).length === 0) {
            container.innerHTML = '<p class="text-sm text-gray-500">No file extensions found for filtering.</p>';
            return;
        }

        const label = document.createElement('label');
        label.textContent = 'Filter by file extensions:';
        label.className = 'block text-sm font-medium text-gray-700 mb-2';
        container.appendChild(label);

        const ul = document.createElement('ul');
        ul.className = 'list-none p-0 m-0 flex flex-wrap gap-x-4 gap-y-1'; // Use flexbox for layout
        container.appendChild(ul);

        // Sort extensions, e.g., alphabetically or by count
        const sortedExtensions = Object.entries(extensionCheckboxes).sort(([, dataA], [, dataB]) => dataB.children.length - dataA.children.length);

        sortedExtensions.forEach(([extension, data]) => {
            const li = document.createElement('li');
            li.className = 'inline-flex items-center'; // Align items nicely

            const extCheckbox = document.createElement('input');
            extCheckbox.type = 'checkbox';
            extCheckbox.className = 'mr-1 extension-filter-checkbox';
            extCheckbox.value = extension;
            data.checkbox = extCheckbox; // Store reference

            li.appendChild(extCheckbox);

            const extLabel = document.createElement('span');
            extLabel.textContent = `.${extension} (${data.children.length})`; // Show count
            extLabel.className = 'text-sm text-gray-600';
            li.appendChild(extLabel);

            ul.appendChild(li);

            // Add listener for extension checkbox
            extCheckbox.addEventListener('change', function () {
                const isChecked = this.checked;
                data.children.forEach(childFileCheckbox => {
                    if (childFileCheckbox.checked !== isChecked || childFileCheckbox.indeterminate) {
                        childFileCheckbox.checked = isChecked;
                        childFileCheckbox.indeterminate = false; // Clear indeterminate when set by filter
                        // Trigger change on file checkbox to update parent directories
                        childFileCheckbox.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
            });

            // Set initial state for this extension checkbox
            updateExtensionCheckboxState(extension);
        });
    }

    // Update the state of a single extension filter checkbox
    function updateExtensionCheckboxState(extension) {
        if (!extension || !extensionCheckboxes[extension] || !extensionCheckboxes[extension].checkbox) {
            return; // No checkbox for this extension or invalid input
        }
        const data = extensionCheckboxes[extension];
        const checkbox = data.checkbox;
        const children = data.children;

        if (children.length === 0) {
            checkbox.checked = false;
            checkbox.indeterminate = false;
            return;
        }

        const checkedCount = children.filter(cb => cb.checked).length;
        // Note: We don't check indeterminate state of children for the filter checkbox

        let newCheckedState = false;
        let newIndeterminateState = false;

        if (checkedCount === 0) {
            // All files of this type unchecked
        } else if (checkedCount === children.length) {
            newCheckedState = true; // All files of this type checked
        } else {
            newIndeterminateState = true; // Some files of this type checked
        }

        // Update only if state changed
        if (checkbox.checked !== newCheckedState || checkbox.indeterminate !== newIndeterminateState) {
            checkbox.checked = newCheckedState;
            checkbox.indeterminate = newIndeterminateState;
        }
    }

    // Helper to update all extension checkboxes (e.g., after a directory check changes many files)
    function updateAllExtensionCheckboxesStates() {
        Object.keys(extensionCheckboxes).forEach(updateExtensionCheckboxState);
    }

    // --- Main execution for displayDirectoryStructure ---

    // Build the initial DOM tree from the root
    const rootEntries = Object.entries(directoryStructure).sort(([nameA, itemA], [nameB, itemB]) => {
        const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob');
        const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob');
        if (isDirA && !isDirB) return -1;
        if (!isDirA && isDirB) return 1;
        return nameA.localeCompare(nameB);
    });

    rootEntries.forEach(([name, item]) => {
        createTreeNode(name, item, rootUl, 0);
    });

    // Create the extension filter checkboxes section
    createExtensionCheckboxesContainer();

    // Render Lucide icons used in the structure
    lucide.createIcons();
}


// Sort contents primarily for display: directories first, then files, alphabetically.
// Note: This sort is slightly different from the one inside createDirectoryNode, focused on flat list.
function sortContents(a, b) {
    if (!a || !b || !a.path || !b.path) return 0; // Basic safety check

    const aPath = a.path.replace(/\\/g, '/');
    const bPath = b.path.replace(/\\/g, '/');
    const aIsDir = a.type === 'tree'; // Assuming 'tree' for dirs if available, else infer
    const bIsDir = b.type === 'tree'; // Assuming 'tree' for dirs if available, else infer

    // Simple directory vs file sort (can be refined if type isn't always present)
    // This might not be needed if displayDirectoryStructure handles sorting internally.
    // Let's rely on localeCompare for path sorting which works well for directory structure.
    return aPath.localeCompare(bPath);


    // More complex sort (if needed, but localeCompare is often sufficient for paths):
    /*
    const aParts = aPath.split('/');
    const bParts = bPath.split('/');
    const minLength = Math.min(aParts.length, bParts.length);

    for (let i = 0; i < minLength; i++) {
        if (aParts[i] !== bParts[i]) {
            // If one path ends here but the other continues, the shorter path (file or dir) comes first usually?
            // Example: 'src/' vs 'src/app.js'. 'src/' should perhaps come first if sorting dirs first.
            // Let's stick to simple localeCompare for paths, it's generally intuitive.
            return aParts[i].localeCompare(bParts[i]);
        }
    }
    // If paths share a common prefix, the shorter path comes first
    return aParts.length - bParts.length;
    */
}

// Get selected files from the directory structure (only file checkboxes)
function getSelectedFiles() {
    const checkboxes = document.querySelectorAll('#directoryStructure input.file-checkbox:checked');
    return Array.from(checkboxes).map(checkbox => {
        try {
            return JSON.parse(checkbox.value);
        } catch (e) {
            console.error("Failed to parse checkbox value:", checkbox.value, e);
            return null; // Skip invalid values
        }
    }).filter(item => item !== null); // Filter out any nulls from parsing errors
}

// Format repository contents into a single text with directory index
function formatRepoContents(contents) {
    let outputText = '';
    let indexText = '';

    // Ensure contents is an array and sort by path
    contents = Array.isArray(contents) ? contents.sort((a, b) => (a.path || '').localeCompare(b.path || '')) : [];

    // --- Build Directory Index ---
    const tree = {};
    contents.forEach(item => {
        if (!item || !item.path) return; // Skip invalid items
        const parts = item.path.split('/');
        let currentLevel = tree;
        parts.forEach((part, i) => {
            if (!part) return; // Skip empty parts (e.g., from double slashes)
            if (!currentLevel[part]) {
                // If it's the last part, mark as file (null), otherwise create dir object
                currentLevel[part] = i === parts.length - 1 ? null : {};
            }
            // Ensure we don't overwrite a directory with a file if paths conflict (e.g., 'foo' and 'foo/bar')
            if (i < parts.length - 1 && currentLevel[part] === null) {
                currentLevel[part] = {}; // Upgrade null (file marker) to directory object
            }
            currentLevel = currentLevel[part];
        });
    });

    // Recursive function to build the index string
    function buildIndexString(node, prefix = '', level = 0) {
        let result = '';
        // Sort entries: directories first, then files, alphabetically
        const entries = Object.entries(node).sort(([nameA, subNodeA], [nameB, subNodeB]) => {
            const isDirA = subNodeA !== null;
            const isDirB = subNodeB !== null;
            if (isDirA && !isDirB) return -1;
            if (!isDirA && isDirB) return 1;
            return nameA.localeCompare(nameB);
        });

        entries.forEach(([name, subNode], idx) => {
            const isLastItem = idx === entries.length - 1;
            const connector = isLastItem ? '└── ' : '├── ';
            const linePrefix = level > 0 ? prefix + connector : ''; // No prefix for root items
            const childPrefix = level > 0 ? prefix + (isLastItem ? '    ' : '│   ') : '';

            result += `${linePrefix}${name}\n`;
            if (subNode !== null) { // It's a directory
                result += buildIndexString(subNode, childPrefix, level + 1);
            }
        });
        return result;
    }

    indexText = buildIndexString(tree);
    if (!indexText) {
        indexText = "(No files selected or directory structure could not be determined)\n";
    }

    // --- Append File Contents ---
    contents.forEach((item) => {
        if (item && item.path && typeof item.text === 'string') {
            // Use a clear separator
            outputText += `\n\n#----------------------------------\n`;
            outputText += `# File: ${item.path}\n`;
            outputText += `#----------------------------------\n\n`;
            outputText += item.text.trim() + '\n'; // Trim whitespace and ensure newline at end
        }
    });

    // --- Combine Index and Contents ---
    const formattedText = `Selected Files Directory Structure:\n\n${indexText}\n${outputText}`;

    // --- Calculate Token Count ---
    try {
        // Ensure gpt-tokenizer is loaded (it's loaded async in HTML)
        if (typeof GPTTokenizer_cl100k_base !== 'undefined') {
            const { encode } = GPTTokenizer_cl100k_base;
            const tokensCount = encode(formattedText).length;
            document.getElementById('tokenCount').innerHTML = `Approximate Token Count: ${tokensCount} <a href="https://github.com/niieani/gpt-tokenizer" target="_blank" class="text-blue-500 hover:text-blue-700 underline">(using cl100k_base)</a>`;
        } else {
            document.getElementById('tokenCount').innerHTML = 'Token count unavailable (tokenizer not loaded).';
        }
    } catch (error) {
        document.getElementById('tokenCount').innerHTML = 'Error calculating token count.';
        console.error("Error using tokenizer:", error);
    }

    return formattedText;
}


// Export the functions to be used in index.js
export { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents };