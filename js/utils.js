//--- File: code_llm/js/utils.js ---//
// Simple map for common language hints
const languageHints = { js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', py: 'python', java: 'java', c: 'c', h: 'c', cpp: 'cpp', hpp: 'cpp', cxx: 'cpp', cs: 'csharp', html: 'html', htm: 'html', css: 'css', scss: 'scss', sass: 'sass', rb: 'ruby', php: 'php', go: 'go', rs: 'rust', swift: 'swift', kt: 'kotlin', kts: 'kotlin', md: 'markdown', json: 'json', yaml: 'yaml', yml: 'yaml', xml: 'xml', sh: 'bash', bash: 'bash', zsh: 'bash', sql: 'sql', dockerfile: 'dockerfile', ps1: 'powershell', lua: 'lua', pl: 'perl', r: 'r', dart: 'dart', jl: 'julia' };

// MODIFIED: Added mapping for file extensions to Lucide icon names
const fileIconMapping = {
    js: 'file-json-2', jsx: 'file-json-2', ts: 'file-type', tsx: 'file-type', // Using 'file-type' for TS
    py: 'file-code', java: 'file-code', c: 'file-code', h: 'file-code', cpp: 'file-code', hpp: 'file-code', cxx: 'file-code', cs: 'file-code',
    html: 'file-code-2', htm: 'file-code-2',
    css: 'file-cog', scss: 'file-cog', sass: 'file-cog',
    rb: 'gem', // Using 'gem' for Ruby
    php: 'file-code',
    go: 'file-code',
    rs: 'file-code', // Rust - no specific icon, use generic code
    swift: 'file-code',
    kt: 'file-code', kts: 'file-code',
    md: 'file-text', rst: 'file-text', txt: 'file-text',
    json: 'file-json',
    yaml: 'file-cog-2', yml: 'file-cog-2', toml: 'file-cog-2', // Using cog-like icons for config
    xml: 'file-code',
    sh: 'terminal-square', bash: 'terminal-square', zsh: 'terminal-square',
    sql: 'database',
    dockerfile: 'box', // Using 'box' for Dockerfiles
    gitignore: 'shield-off', npmignore: 'shield-off', dockerignore: 'shield-off', // Using shield-off for ignore files
    lock: 'lock', // e.g., package-lock.json, composer.lock
    env: 'list-filter', // .env files
    // Images
    png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', svg: 'image', webp: 'image', bmp: 'image', ico: 'image',
    // Compressed
    zip: 'file-archive', gz: 'file-archive', tar: 'file-archive', rar: 'file-archive', '7z': 'file-archive',
    // Others
    pdf: 'file-spreadsheet', // Using spreadsheet icon for PDF as placeholder
    default: 'file' // Default icon
};

// MODIFIED: Helper function to get the icon name
function getIconForFile(filename) {
    if (!filename || typeof filename !== 'string') return fileIconMapping.default;
    const lowerFilename = filename.toLowerCase();

    // Handle specific filenames first (like Dockerfile, .gitignore)
    if (lowerFilename === 'dockerfile') return fileIconMapping.dockerfile;
    if (lowerFilename === '.gitignore') return fileIconMapping.gitignore;
    if (lowerFilename === '.npmignore') return fileIconMapping.npmignore;
    if (lowerFilename === '.dockerignore') return fileIconMapping.dockerignore;
    if (lowerFilename.endsWith('.lock')) return fileIconMapping.lock;
    if (lowerFilename.startsWith('.env')) return fileIconMapping.env;


    const parts = lowerFilename.split('.');
    if (parts.length < 2) return fileIconMapping.default; // No extension
    const extension = parts.pop();
    return fileIconMapping[extension] || fileIconMapping.default;
}
// END MODIFICATION


function getLanguageHint(filePath) { if (!filePath || typeof filePath !== 'string') return ''; const parts = filePath.split('.'); if (parts.length < 2) { const filename = filePath.split('/').pop().toLowerCase(); if (filename === 'dockerfile') return 'dockerfile'; return ''; } const extension = parts.pop().toLowerCase(); return languageHints[extension] || ''; }
function formatBytes(bytes, decimals = 1) { if (bytes === 0 || bytes === null || typeof bytes === 'undefined') return '0 Bytes'; const k = 1024; const dm = decimals < 0 ? 0 : decimals; const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']; if (bytes < 1) return parseFloat(bytes.toFixed(dm)) + ' ' + sizes[0]; const i = Math.floor(Math.log(bytes) / Math.log(k)); const index = Math.min(i, sizes.length - 1); return parseFloat((bytes / Math.pow(k, index)).toFixed(dm)) + ' ' + sizes[index]; }
function buildStructureAndCounts(flatTree) { const structure = {}; const counts = {}; flatTree.forEach(item => { const pathParts = item.path.split('/').filter(Boolean); let currentPath = ''; for (let i = 0; i < pathParts.length - 1; i++) { currentPath = currentPath ? `${currentPath}/${pathParts[i]}` : pathParts[i]; if (!counts[currentPath]) counts[currentPath] = { files: 0, totalSize: 0 }; } if (pathParts.length > 1 && !counts[""]) counts[""] = { files: 0, totalSize: 0 }; }); flatTree.forEach(item => { const pathParts = item.path.split('/').filter(Boolean); let currentLevel = structure; let currentPath = ''; pathParts.forEach((part, index) => { const isLastPart = index === pathParts.length - 1; if (isLastPart) { currentLevel[part] = item; const parentPath = pathParts.slice(0, -1).join('/'); if (counts[parentPath] !== undefined) { counts[parentPath].files += 1; counts[parentPath].totalSize += (item.size || 0); } else if (parentPath === "" && pathParts.length === 1) { if (!counts[""]) counts[""] = { files: 0, totalSize: 0 }; counts[""].files += 1; counts[""].totalSize += (item.size || 0); } } else { if (!currentLevel[part]) currentLevel[part] = {}; if (typeof currentLevel[part] !== 'object' || currentLevel[part] === null || currentLevel[part].type === 'blob') { if (currentLevel[part]?.type === 'blob') console.warn(`Path conflict: '${part}'`); currentLevel[part] = {}; } currentLevel = currentLevel[part]; currentPath = currentPath ? `${currentPath}/${part}` : part; if (!counts[currentPath]) counts[currentPath] = { files: 0, totalSize: 0 }; } }); }); const sortedPaths = Object.keys(counts).sort((a, b) => b.split('/').length - a.split('/').length); sortedPaths.forEach(path => { if (path === "") return; const parts = path.split('/'); if (parts.length > 0) { const parentPath = parts.slice(0, -1).join('/'); if (counts[parentPath] !== undefined) { counts[parentPath].files += counts[path].files; counts[parentPath].totalSize += counts[path].totalSize; } } }); return { structure, counts }; }
function displayDirectoryStructure(tree, container, extContainer) {
    tree = Array.isArray(tree) ? tree : []; container.innerHTML = ''; extContainer.innerHTML = ''; if (tree.length === 0) { container.innerHTML = '<p class="text-gray-500 p-4">No files to display.</p>'; extContainer.innerHTML = '<p class="text-sm text-gray-500">No extensions.</p>'; return; } const rootUl = document.createElement('ul'); rootUl.className = 'list-none p-0 m-0'; container.appendChild(rootUl); const commonExtensions = ['.js', '.py', '.java', '.c', '.cpp', '.h', '.hpp', '.cs', '.html', '.css', '.scss', '.ts', '.tsx', '.jsx', '.rb', '.php', '.go', '.rs', '.swift', '.kt', '.md', '.json', '.yaml', '.yml', '.xml', '.sh', '.txt']; const extensionCheckboxes = {}; const { structure: directoryStructure, counts: dirCounts } = buildStructureAndCounts(tree); function createTreeNode(name, item, parentUl, currentPath = '', level = 0) { const li = document.createElement('li'); li.className = 'my-1'; const fullPath = currentPath ? `${currentPath}/${name}` : name; const isDirectory = typeof item === 'object' && item !== null && (!item.type || item.type !== 'blob'); if (isDirectory) createDirectoryNode(li, name, item, parentUl, fullPath, level); else if (item?.type === 'blob') createFileNode(li, name, item, level); else console.warn(`Skipping invalid item: ${name} at ${currentPath}`); if (li.hasChildNodes()) parentUl.appendChild(li); } function createDirectoryNode(li, name, item, parentUl, fullPath, level) { const dirInfo = dirCounts[fullPath] || { files: 0, totalSize: 0 }; const isEmpty = dirInfo.files === 0; li.classList.add('directory-node'); if (isEmpty) li.classList.add('empty-folder'); const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.className = 'mr-2 directory-checkbox align-middle'; checkbox.checked = false; checkbox.indeterminate = false; li.appendChild(checkbox); const collapseButton = createCollapseButton(); collapseButton.classList.add('tree-collapse-btn'); li.appendChild(collapseButton); appendIcon(li, 'folder', isEmpty ? 'text-yellow-400 opacity-60' : 'text-yellow-600'); const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'font-medium text-gray-700 align-middle'; li.appendChild(nameSpan); const countSpan = document.createElement('span'); countSpan.textContent = `(${dirInfo.files} file${dirInfo.files !== 1 ? 's' : ''}, ${formatBytes(dirInfo.totalSize)})`; countSpan.className = 'file-count align-middle'; li.appendChild(countSpan); const ul = document.createElement('ul'); ul.className = 'ml-6 mt-1 pl-2 border-l border-gray-300 tree-folder-ul'; li.appendChild(ul); const entries = Object.entries(item).sort(([nameA, itemA], [nameB, itemB]) => { const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob'); const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob'); if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); }); for (const [childName, childItem] of entries) createTreeNode(childName, childItem, ul, fullPath, level + 1); addDirectoryCheckboxListener(checkbox, li); addCollapseButtonListener(collapseButton, ul); if (level > 1) { ul.classList.add('hidden'); updateCollapseIcon(collapseButton, true); } }
    // MODIFIED: createFileNode uses getIconForFile
    function createFileNode(li, name, item, level) {
        li.classList.add('file-node');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'mr-2 file-checkbox align-middle';
        const cleanPath = (item.path || '').replace(/\\/g, '/').replace(/^\//, '');
        // Store size in value as well for metadata inclusion if needed later
        checkbox.value = JSON.stringify({ path: cleanPath, urlType: item.urlType, url: item.url, size: item.size });
        const nameParts = name.split('.');
        const extension = nameParts.length > 1 ? nameParts.pop().toLowerCase() : '';
        const dotExtension = extension ? '.' + extension : '';
        checkbox.checked = commonExtensions.includes(dotExtension);

        if (extension) { if (!(extension in extensionCheckboxes)) extensionCheckboxes[extension] = { checkbox: null, children: [] }; extensionCheckboxes[extension].children.push(checkbox); }

        li.appendChild(checkbox);
        // Get and append the specific file icon
        const iconName = getIconForFile(name);
        appendIcon(li, iconName, 'text-blue-600'); // Apply a default color, maybe adjust later

        const nameSpan = document.createElement('span'); nameSpan.textContent = name; nameSpan.className = 'text-gray-600 align-middle'; li.appendChild(nameSpan);
        const sizeSpan = document.createElement('span'); sizeSpan.textContent = formatBytes(item.size); sizeSpan.className = 'file-size align-middle'; li.appendChild(sizeSpan);
        const updateVisualState = () => { li.classList.toggle('file-selected', checkbox.checked); }; updateVisualState();
        checkbox.addEventListener('change', function () { updateVisualState(); updateParentCheckboxState(this); updateExtensionCheckboxState(extension); });
        if (checkbox.checked) { setTimeout(() => { updateParentCheckboxState(checkbox); updateExtensionCheckboxState(extension); }, 0); }
    }
    // END MODIFICATION
    function createCollapseButton() { const button = document.createElement('button'); button.type = 'button'; button.innerHTML = '<i data-lucide="chevron-down" class="w-4 h-4 align-middle"></i>'; button.className = 'mr-1 text-gray-500 hover:text-gray-700 focus:outline-none align-middle'; return button; } function appendIcon(element, iconName, colorClass = '') { const icon = document.createElement('i'); icon.setAttribute('data-lucide', iconName); icon.className = `inline-block w-4 h-4 mr-1 align-middle ${colorClass}`; element.appendChild(icon); } function addDirectoryCheckboxListener(checkbox, li) { checkbox.addEventListener('change', function (event) { if (event.isTrigger) return; const isChecked = this.checked; const childCheckboxes = li.querySelectorAll(':scope > ul input[type="checkbox"]'); let stateChanged = false; childCheckboxes.forEach(childBox => { if (childBox.checked !== isChecked || childBox.indeterminate) { childBox.checked = isChecked; childBox.indeterminate = false; const changeEvent = new Event('change', { bubbles: true }); childBox.dispatchEvent(changeEvent); stateChanged = true; } }); if (stateChanged) { updateParentCheckboxState(this); updateAllExtensionCheckboxesStates(); } else if (!this.indeterminate) { updateParentCheckboxState(this); } }); } function addCollapseButtonListener(collapseButton, ul) { collapseButton.addEventListener('click', function () { const isHidden = ul.classList.toggle('hidden'); updateCollapseIcon(this, isHidden); if (typeof lucide !== 'undefined') lucide.createIcons(); }); } function updateCollapseIcon(button, isHidden) { const icon = button.querySelector('[data-lucide]'); if (icon) icon.setAttribute('data-lucide', isHidden ? 'chevron-right' : 'chevron-down'); } function updateParentCheckboxState(childCheckbox) { if (!childCheckbox) return; const li = childCheckbox.closest('li'); if (!li) return; const parentUl = li.parentElement; if (!parentUl?.classList.contains('tree-folder-ul')) return; const parentLi = parentUl.closest('li.directory-node'); if (!parentLi) return; const parentCheckbox = parentLi.querySelector(':scope > input.directory-checkbox'); if (!parentCheckbox) return; const siblingCheckboxes = Array.from(parentUl.querySelectorAll(':scope > li > input[type="checkbox"]')); if (siblingCheckboxes.length === 0) { parentCheckbox.checked = false; parentCheckbox.indeterminate = false; updateParentCheckboxState(parentCheckbox); return; } const checkedCount = siblingCheckboxes.filter(cb => cb.checked).length; const indeterminateCount = siblingCheckboxes.filter(cb => cb.indeterminate).length; const totalCount = siblingCheckboxes.length; let newCheckedState = false; let newIndeterminateState = false; if (indeterminateCount > 0) newIndeterminateState = true; else if (checkedCount === 0) newCheckedState = false; else if (checkedCount === totalCount) newCheckedState = true; else newIndeterminateState = true; if (parentCheckbox.checked !== newCheckedState || parentCheckbox.indeterminate !== newIndeterminateState) { parentCheckbox.checked = newCheckedState; parentCheckbox.indeterminate = newIndeterminateState; updateParentCheckboxState(parentCheckbox); } } function createExtensionCheckboxesContainer() { extContainer.innerHTML = ''; if (Object.keys(extensionCheckboxes).length === 0) { extContainer.innerHTML = '<p class="text-sm text-gray-500">No extensions found.</p>'; return; } const ul = document.createElement('ul'); ul.className = 'list-none p-0 m-0 flex flex-wrap gap-x-4 gap-y-1'; extContainer.appendChild(ul); const sortedExtensions = Object.entries(extensionCheckboxes).sort(([extA, dataA], [extB, dataB]) => { const countDiff = dataB.children.length - dataA.children.length; if (countDiff !== 0) return countDiff; return extA.localeCompare(extB); }); sortedExtensions.forEach(([extension, data]) => { const li = document.createElement('li'); li.className = 'inline-flex items-center'; const extCheckbox = document.createElement('input'); extCheckbox.type = 'checkbox'; extCheckbox.className = 'mr-1 extension-filter-checkbox h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded'; extCheckbox.value = extension; data.checkbox = extCheckbox; li.appendChild(extCheckbox); const extLabel = document.createElement('span'); extLabel.textContent = `.${extension} (${data.children.length})`; extLabel.className = 'text-sm text-gray-600 cursor-pointer'; extLabel.onclick = () => extCheckbox.click(); li.appendChild(extLabel); ul.appendChild(li); extCheckbox.addEventListener('change', function () { const isChecked = this.checked; data.children.forEach(childFileCheckbox => { if (childFileCheckbox.checked !== isChecked || childFileCheckbox.indeterminate) { childFileCheckbox.checked = isChecked; childFileCheckbox.indeterminate = false; childFileCheckbox.dispatchEvent(new Event('change', { bubbles: true })); } }); }); updateExtensionCheckboxState(extension); }); } function updateExtensionCheckboxState(extension) { if (!extension || !extensionCheckboxes[extension]?.checkbox) return; const data = extensionCheckboxes[extension]; const checkbox = data.checkbox; const children = data.children; if (children.length === 0) { checkbox.checked = false; checkbox.indeterminate = false; return; } const checkedCount = children.filter(cb => cb.checked).length; const totalCount = children.length; let newCheckedState = false; let newIndeterminateState = false; if (checkedCount === 0) { } else if (checkedCount === totalCount) newCheckedState = true; else newIndeterminateState = true; if (checkbox.checked !== newCheckedState || checkbox.indeterminate !== newIndeterminateState) { checkbox.checked = newCheckedState; checkbox.indeterminate = newIndeterminateState; } } function updateAllExtensionCheckboxesStates() { Object.keys(extensionCheckboxes).forEach(updateExtensionCheckboxState); } const rootEntries = Object.entries(directoryStructure).sort(([nameA, itemA], [nameB, itemB]) => { const isDirA = typeof itemA === 'object' && itemA !== null && (!itemA.type || itemA.type !== 'blob'); const isDirB = typeof itemB === 'object' && itemB !== null && (!itemB.type || itemB.type !== 'blob'); if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); }); rootEntries.forEach(([name, item]) => createTreeNode(name, item, rootUl, '', 0)); createExtensionCheckboxesContainer(); if (typeof lucide !== 'undefined') lucide.createIcons(); // Ensure icons are rendered
}
function sortContents(a, b) { if (!a?.path || !b?.path) return 0; const aPath = a.path.replace(/\\/g, '/'); const bPath = b.path.replace(/\\/g, '/'); return aPath.localeCompare(bPath); }
function getSelectedFiles() { const checkboxes = document.querySelectorAll('#directoryStructure input.file-checkbox:checked'); return Array.from(checkboxes).map(checkbox => { try { return JSON.parse(checkbox.value); } catch (e) { console.error("Failed to parse checkbox value:", checkbox.value, e); return null; } }).filter(Boolean); }
function addLineNumbersToText(text) { if (typeof text !== 'string' || text === '') return text; const lines = text.split('\n'); const maxLineNum = lines.length; const padding = String(maxLineNum).length; return lines.map((line, index) => `${String(index + 1).padStart(padding, ' ')}: ${line}`).join('\n'); }

/**
 * Formats the collected file contents into a single string based on options.
 * Calculates approximate token count using the loaded tokenizer.
 * @param {Array} contents - Array of { path: string, text: string, size: number }.
 * @param {object} options - Formatting options.
 * @param {Function} [tokenCountUpdater] - Callback function to update token count UI.
 * @returns {string} The final formatted text.
 */
function formatRepoContents(contents, options, tokenCountUpdater = () => { }) {
    let outputText = ''; let indexText = '';
    const {
        includeIndex = true, addLineNumbers = false, wrapCodeBlocks = false, skipBinaryContent = false,
        fileSeparator = '//--- File: {path} ---//', includeSizeMetadata = false,
        indexBranch = '├── ', indexEnd = '└── ', indexPipe = '│   ', indexSpace = '    '
    } = options || {};

    let processedContents = Array.isArray(contents) ? contents.sort((a, b) => (a.path || '').localeCompare(b.path || '')) : [];

    if (includeIndex) {
        const tree = {}; processedContents.forEach(item => { if (!item?.path) return; const parts = item.path.split('/'); let currentLevel = tree; parts.forEach((part, i) => { if (!part) return; const isLastPart = i === parts.length - 1; if (!currentLevel[part]) currentLevel[part] = isLastPart ? null : {}; else if (!isLastPart && currentLevel[part] === null) currentLevel[part] = {}; if (typeof currentLevel[part] === 'object' && currentLevel[part] !== null) currentLevel = currentLevel[part]; }); });
        function buildIndexString(node, prefix = '', level = 0) { let result = ''; const entries = Object.entries(node).sort(([nameA, subNodeA], [nameB, subNodeB]) => { const isDirA = subNodeA !== null; const isDirB = subNodeB !== null; if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); }); entries.forEach(([name, subNode], idx) => { const isLastItem = idx === entries.length - 1; const connector = isLastItem ? indexEnd : indexBranch; const linePrefix = level > 0 ? prefix + connector : ''; const childPrefix = level > 0 ? prefix + (isLastItem ? indexSpace : indexPipe) : ''; result += `${linePrefix}${name}\n`; if (subNode !== null) result += buildIndexString(subNode, childPrefix, level + 1); }); return result; }
        indexText = buildIndexString(tree).trimEnd(); if (!indexText && processedContents.length > 0) indexText = processedContents.map(c => c.path).join('\n'); else if (!indexText) indexText = "(No files selected or structure could not be determined)"; indexText = `Selected Files Directory Structure:\n\n${indexText}\n`;
    }

    processedContents.forEach((item) => {
        if (item?.path && typeof item.text === 'string') {
            const isSkippedOrError = item.text.startsWith('### SKIPPED') || item.text.startsWith('### ERROR');
            if (skipBinaryContent && isSkippedOrError) return;
            let currentSeparator = fileSeparator.replace('{path}', item.path);
            if (includeSizeMetadata) { const sizeFormatted = formatBytes(item.size); if (currentSeparator.includes('{size}')) { currentSeparator = currentSeparator.replace('{size}', sizeFormatted); } else { const suffix = " ---//"; if (currentSeparator.endsWith(suffix)) { currentSeparator = currentSeparator.slice(0, -suffix.length) + ` (Size: ${sizeFormatted})` + suffix; } else { currentSeparator += ` (Size: ${sizeFormatted})`; } } }
            outputText += `\n\n${currentSeparator}\n`;
            let fileContent = item.text;
            if (addLineNumbers && !isSkippedOrError) fileContent = addLineNumbersToText(fileContent);
            if (wrapCodeBlocks) { const langHint = isSkippedOrError ? '' : getLanguageHint(item.path); outputText += `\n\`\`\`${langHint}\n${fileContent.trimEnd()}\n\`\`\`\n`; } else { outputText += `\n${fileContent.trimEnd()}\n`; }
        }
    });

    const finalFormattedText = includeIndex ? `${indexText}\n${outputText}` : outputText.trimStart();

    try { if (typeof GPTTokenizer_o200k_base !== 'undefined') { const { encode } = GPTTokenizer_o200k_base; const tokensCount = encode(finalFormattedText).length; tokenCountUpdater(tokensCount); } else { console.warn("GPTTokenizer_o200k_base not found."); tokenCountUpdater(undefined); } }
    catch (error) { console.error("Error using tokenizer:", error); tokenCountUpdater(null); }

    return finalFormattedText;
}

export { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents, formatBytes, getIconForFile }; // Export new helper