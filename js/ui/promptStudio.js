// File: js/ui/promptStudio.js

import * as ui from '../uiElements.js';
import { getState, setState } from '../state.js';
import { showTemporaryFeedback, showElement, hideElement } from './helpers.js';

let promptStudioMonacoEditor = null; // To hold the editor instance
let isDropdownOpen = false;
let dropdownSelectedIndex = -1; // For keyboard nav

// --- Built-in Templates (Simplified) ---
const builtInTemplates = {
    'builtin_basic_analysis': {
        name: "[Built-in] Basic Analysis",
        content: `Analyze the following code context:

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: What is the main purpose and primary functionality of this code? Be concise.`
    },
    'builtin_bug_hunt': {
        name: "[Built-in] Bug Hunt",
        content: `Review the provided code context for potential bugs, focusing on the area described below.

Focus Area: {FOCUS_AREA: Describe the specific area, e.g., "user authentication"}

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: Please list any potential bugs, errors, or logical flaws found related to the focus area. Explain why they are issues.`
    },
    'builtin_refactoring': {
        name: "[Built-in] Refactoring Suggestions",
        content: `Suggest refactoring improvements for the following code snippet(s).

Focus Area (Optional): {FOCUS_AREA: e.g., "improve readability", "optimize performance"}

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: Explain the benefits of your suggestions, focusing on readability, performance, or maintainability.`
    },
    'builtin_qa': {
        name: "[Built-in] Question Answering",
        content: `Based *only* on the code context provided below, answer the following question accurately and concisely. If the answer is not present in the context, state that explicitly.

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Question: {USER_QUESTION: Your specific question about the code}`
    },
    'builtin_explanation': {
        name: "[Built-in] Code Explanation",
        content: `Explain the following code snippet(s).

Focus Area (Optional): {FOCUS_AREA: e.g., "the main export function", "the Button component"}

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: Describe what the code does, how it works, and its purpose within the larger project if possible.`
    }
};

// --- Initialization ---

/**
 * Initializes the non-Monaco parts of Prompt Studio functionality.
 */
export function initializePromptStudio() {
    loadPromptTemplates();
    // initializeMonacoEditor(); // Monaco initialization moved
    populateTemplateSelector(); // Populate dropdown AFTER loading templates
    setupPromptStudioEventListeners();
    handleTemplateSelectionChange(); // Set initial state based on dropdown/loaded templates
    console.log("Prompt Studio Initialized (UI Components). Editor initialization deferred.");
}

/**
 * Initializes the Monaco Editor instance specifically for the Prompt Studio.
 * This should be called *after* the main Monaco loader has finished.
 */
export function initPromptStudioEditor() {
    // Check if monaco object exists now, and container exists
    if (!ui.promptTemplateEditorContainer || typeof monaco === 'undefined') {
        console.error("Prompt Studio Monaco container missing or monaco object not defined.");
        if (ui.promptTemplateEditorContainer) ui.promptTemplateEditorContainer.textContent = "Failed to load editor.";
        return;
    }
    // Prevent re-initialization
    if (promptStudioMonacoEditor) {
        console.warn("Prompt Studio Monaco Editor already initialized.");
        return;
    }

    try {
        // Define a simple custom language for prompt variables (only if not already defined)
        if (!monaco.languages.getLanguages().some(lang => lang.id === 'prompt-template')) {
            monaco.languages.register({ id: 'prompt-template' });
            monaco.languages.setMonarchTokensProvider('prompt-template', {
                tokenizer: { root: [[/{(\w+(:[^}]+)?)}/, 'variable.parameter.prompt'], [/[^{}]+/, '']] } // Slightly improved regex
            });
            monaco.editor.defineTheme('prompt-template-theme', {
                base: 'vs-dark', inherit: true,
                rules: [{ token: 'variable.parameter.prompt', foreground: '0a84ff', fontStyle: 'bold' }], // Accent color
                colors: { 'editor.background': '#1A1F2E' } // Match --bg-secondary
            });
        }

        promptStudioMonacoEditor = monaco.editor.create(ui.promptTemplateEditorContainer, {
            value: '', // Initial value set by handleTemplateSelectionChange later
            language: 'prompt-template',
            theme: 'prompt-template-theme',
            minimap: { enabled: false }, scrollBeyondLastLine: false, automaticLayout: true,
            wordWrap: 'on', renderWhitespace: "none", fontSize: 13,
            fontFamily: 'JetBrains Mono, Fira Code, monospace', tabSize: 2,
            scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
            lineNumbers: 'off', glyphMargin: false, folding: false,
            lineDecorationsWidth: 0, lineNumbersMinChars: 0
        });

        // Add listener for editor content changes
        promptStudioMonacoEditor.onDidChangeModelContent(handleEditorInput); // No arrow func needed here

        // Set initial content based on current selection AFTER editor is created
        handleTemplateSelectionChange();

        console.log("Prompt Studio Monaco Editor Initialized.");

    } catch (editorError) {
        console.error("Failed to initialize Prompt Studio Monaco Editor:", editorError);
        ui.promptTemplateEditorContainer.textContent = "Error loading template editor.";
    }
}

/**
 * Sets up event listeners specific to the Prompt Studio panel.
 */
function setupPromptStudioEventListeners() {
    // Custom Dropdown Listeners
    if (ui.promptTemplateSelectDisplay) {
        ui.promptTemplateSelectDisplay.addEventListener('click', toggleDropdown);
        ui.promptTemplateSelectDisplay.addEventListener('keydown', handleDropdownKeydown);
    }
    if (ui.promptTemplateSelectOptions) {
        // Use event delegation for option clicks
        ui.promptTemplateSelectOptions.addEventListener('click', handleOptionClick);
        // Add mouseover for potential highlighting (if needed)
    }
    // Close dropdown on outside click
    document.addEventListener('click', handleOutsideClick);

    // Button Listeners
    if (ui.savePromptTemplateBtn) {
        ui.savePromptTemplateBtn.addEventListener('click', handleSaveNewTemplate);
    }
    if (ui.updatePromptTemplateBtn) {
        ui.updatePromptTemplateBtn.addEventListener('click', handleUpdateTemplate);
    }
    if (ui.deletePromptTemplateBtn) {
        ui.deletePromptTemplateBtn.addEventListener('click', handleDeleteTemplate);
    }

    // Variable Reference Listeners
    if (ui.toggleVariableReferenceBtn && ui.variableReferenceContent) {
        ui.toggleVariableReferenceBtn.addEventListener('click', handleToggleVariableReference);
        // Use event delegation for badge clicks
        ui.variableReferenceContent.addEventListener('click', handleVariableBadgeClick);
    }

    // Listen to panel visibility changes to layout Monaco
    if (ui.panelPromptStudio && typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(mutations => {
            mutations.forEach(mutation => {
                if (mutation.attributeName === 'class' && promptStudioMonacoEditor) {
                    const isVisible = ui.panelPromptStudio.classList.contains('visible');
                    if (isVisible) {
                        // Needs a slight delay for the CSS transition to finish and element to have size
                        setTimeout(() => {
                            if (promptStudioMonacoEditor) promptStudioMonacoEditor.layout();
                        }, 450); // Match panel transition duration + buffer
                    }
                }
            });
        });
        observer.observe(ui.panelPromptStudio, { attributes: true });
    }
}

// --- Custom Dropdown Logic ---

function toggleDropdown() {
    if (!ui.promptTemplateSelectWrapper || !ui.promptTemplateSelectOptions) return;
    isDropdownOpen = !isDropdownOpen;
    ui.promptTemplateSelectWrapper.classList.toggle('open', isDropdownOpen);
    ui.promptTemplateSelectOptions.classList.toggle('hidden', !isDropdownOpen);
    ui.promptTemplateSelectDisplay.setAttribute('aria-expanded', isDropdownOpen);
    if (isDropdownOpen) {
        // Reset keyboard selection index when opening
        dropdownSelectedIndex = -1;
        highlightOption(dropdownSelectedIndex); // Clear any previous highlight
        // Focus the options container for keyboard nav, or the first item
        const firstOption = ui.promptTemplateSelectOptions.querySelector('.option-item');
        if (firstOption) {
            // firstOption.focus(); // Focusing list items can be tricky with scroll
        } else {
            ui.promptTemplateSelectDisplay.focus(); // Fallback focus
        }
    }
}

function closeDropdown() {
    if (!isDropdownOpen) return;
    isDropdownOpen = false;
    if (ui.promptTemplateSelectWrapper) ui.promptTemplateSelectWrapper.classList.remove('open');
    if (ui.promptTemplateSelectOptions) ui.promptTemplateSelectOptions.classList.add('hidden');
    if (ui.promptTemplateSelectDisplay) ui.promptTemplateSelectDisplay.setAttribute('aria-expanded', 'false');
    // Maybe return focus to the display element
    // if (ui.promptTemplateSelectDisplay) ui.promptTemplateSelectDisplay.focus();
}

function handleOutsideClick(event) {
    if (ui.promptTemplateSelectWrapper && !ui.promptTemplateSelectWrapper.contains(event.target)) {
        closeDropdown();
    }
}

function handleDropdownKeydown(event) {
    if (!isDropdownOpen && (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown')) {
        event.preventDefault();
        toggleDropdown();
        return;
    }
    if (!isDropdownOpen) return;

    const options = ui.promptTemplateSelectOptions.querySelectorAll('.option-item');
    if (!options.length) return;

    switch (event.key) {
        case 'Escape':
            closeDropdown();
            break;
        case 'ArrowDown':
            event.preventDefault();
            dropdownSelectedIndex = (dropdownSelectedIndex + 1) % options.length;
            highlightOption(dropdownSelectedIndex);
            break;
        case 'ArrowUp':
            event.preventDefault();
            dropdownSelectedIndex = (dropdownSelectedIndex - 1 + options.length) % options.length;
            highlightOption(dropdownSelectedIndex);
            break;
        case 'Enter':
        case ' ': // Space to select highlighted
            event.preventDefault();
            if (dropdownSelectedIndex >= 0 && dropdownSelectedIndex < options.length) {
                selectOption(options[dropdownSelectedIndex]);
            }
            break;
        case 'Tab':
            closeDropdown(); // Allow tabbing out
            break;
    }
}

function highlightOption(index) {
    const options = ui.promptTemplateSelectOptions.querySelectorAll('.option-item');
    options.forEach((opt, i) => {
        opt.classList.toggle('highlighted', i === index);
        if (i === index) {
            opt.scrollIntoView({ block: 'nearest' });
        }
    });
}

function handleOptionClick(event) {
    const targetOption = event.target.closest('.option-item');
    if (targetOption) {
        selectOption(targetOption);
    }
}

function selectOption(optionElement) {
    const value = optionElement.dataset.value;
    const text = optionElement.textContent;

    // Update display
    const displayValue = ui.promptTemplateSelectDisplay.querySelector('.select-value');
    if (displayValue) {
        displayValue.textContent = text;
        displayValue.classList.remove('placeholder');
    }

    // Update state (simulating select change)
    setState({ activePromptTemplateId: value });
    handleTemplateSelectionChange(); // Trigger update logic

    // Close dropdown
    closeDropdown();

    // Return focus to the display element
    if (ui.promptTemplateSelectDisplay) ui.promptTemplateSelectDisplay.focus();
}


// --- Template Loading & Management ---

/**
 * Loads built-in templates and user-saved templates from localStorage.
 */
function loadPromptTemplates() {
    const { USER_PROMPT_TEMPLATE_PREFIX } = getState();
    const loadedTemplates = { ...builtInTemplates };

    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key.startsWith(USER_PROMPT_TEMPLATE_PREFIX)) {
                const templateId = key.substring(USER_PROMPT_TEMPLATE_PREFIX.length);
                const item = localStorage.getItem(key);
                if (item) {
                    try {
                        const templateData = JSON.parse(item);
                        if (templateData && typeof templateData.name === 'string' && typeof templateData.content === 'string') {
                            loadedTemplates[templateId] = templateData;
                        } else { console.warn(`Invalid template data in localStorage: ${key}`); }
                    } catch (parseError) { console.warn(`Error parsing template from localStorage (key: ${key}):`, parseError); }
                }
            }
        }
    } catch (storageError) { console.error("Error accessing localStorage for prompt templates:", storageError); }

    setState({ promptTemplates: loadedTemplates });
}

/**
 * Populates the custom template selector dropdown list.
 */
function populateTemplateSelector() {
    if (!ui.promptTemplateSelectOptions || !ui.promptTemplateSelectDisplay) return;

    const { promptTemplates, activePromptTemplateId } = getState();
    const optionsContainer = ui.promptTemplateSelectOptions;
    optionsContainer.innerHTML = ''; // Clear existing options

    let activeTemplateName = "-- No Template (Direct Output) --";
    let activeIsPlaceholder = true;

    // Add the "No Template" option
    const noTemplateOption = document.createElement('div');
    noTemplateOption.className = 'option-item';
    noTemplateOption.dataset.value = "";
    noTemplateOption.textContent = "-- No Template (Direct Output) --";
    optionsContainer.appendChild(noTemplateOption);

    // Separate built-in and custom templates
    const builtInEntries = Object.entries(promptTemplates).filter(([id]) => id.startsWith('builtin_'));
    const customEntries = Object.entries(promptTemplates).filter(([id]) => !id.startsWith('builtin_'));

    // Add Built-in group
    if (builtInEntries.length > 0) {
        const builtInLabel = document.createElement('div');
        builtInLabel.className = 'option-group-label';
        builtInLabel.textContent = 'Built-in Templates';
        optionsContainer.appendChild(builtInLabel);
        builtInEntries.sort(([, a], [, b]) => a.name.localeCompare(b.name));
        builtInEntries.forEach(([id, template]) => {
            const option = document.createElement('div');
            option.className = 'option-item';
            option.dataset.value = id;
            option.dataset.type = 'builtin';
            option.textContent = template.name;
            optionsContainer.appendChild(option);
            if (id === activePromptTemplateId) {
                activeTemplateName = template.name;
                activeIsPlaceholder = false;
            }
        });
    }

    // Add Custom group
    if (customEntries.length > 0) {
        const customLabel = document.createElement('div');
        customLabel.className = 'option-group-label';
        customLabel.textContent = 'My Templates';
        optionsContainer.appendChild(customLabel);
        customEntries.sort(([, a], [, b]) => a.name.localeCompare(b.name));
        customEntries.forEach(([id, template]) => {
            const option = document.createElement('div');
            option.className = 'option-item';
            option.dataset.value = id;
            option.dataset.type = 'custom';
            option.textContent = template.name;
            optionsContainer.appendChild(option);
            if (id === activePromptTemplateId) {
                activeTemplateName = template.name;
                activeIsPlaceholder = false;
            }
        });
    }

    // Update display value based on activePromptTemplateId
    const displayValue = ui.promptTemplateSelectDisplay.querySelector('.select-value');
    if (displayValue) {
        displayValue.textContent = activeTemplateName;
        displayValue.classList.toggle('placeholder', activeIsPlaceholder);
    }

    // Highlight the selected option in the list if dropdown is open (unlikely on initial load)
    const selectedOption = optionsContainer.querySelector(`.option-item[data-value="${activePromptTemplateId}"]`);
    if (selectedOption) {
        selectedOption.classList.add('selected');
    }
}

/**
 * Handles changes driven by selecting an option in the custom dropdown.
 * Updates the editor content and dynamic variable inputs.
 */
function handleTemplateSelectionChange() {
    // Note: The actual selection logic is now in selectOption()
    // This function mainly updates the UI *after* the state has been set.

    const { activePromptTemplateId, promptTemplates } = getState();
    const selectedTemplate = promptTemplates[activePromptTemplateId];

    if (promptStudioMonacoEditor) {
        promptStudioMonacoEditor.setValue(selectedTemplate ? selectedTemplate.content : '');
    }

    renderDynamicVariableInputs(selectedTemplate ? selectedTemplate.content : '');

    const isCustom = activePromptTemplateId && !activePromptTemplateId.startsWith('builtin_');
    if (ui.updatePromptTemplateBtn) ui.updatePromptTemplateBtn.disabled = !isCustom;
    if (ui.deletePromptTemplateBtn) ui.deletePromptTemplateBtn.disabled = !isCustom;

    // Ensure correct option is marked as selected in the list
    const options = ui.promptTemplateSelectOptions.querySelectorAll('.option-item');
    options.forEach(opt => {
        opt.classList.toggle('selected', opt.dataset.value === activePromptTemplateId);
    });

}

/**
* Handles user input in the template editor (Monaco instance).
* Disables "Update Selected" if a built-in template is modified.
*/
function handleEditorInput() {
    const { activePromptTemplateId } = getState();
    if (activePromptTemplateId && activePromptTemplateId.startsWith('builtin_')) {
        const currentEditorContent = promptStudioMonacoEditor?.getValue() ?? '';
        const originalContent = getState().promptTemplates[activePromptTemplateId]?.content ?? null;

        if (currentEditorContent !== originalContent) {
            if (ui.updatePromptTemplateBtn) ui.updatePromptTemplateBtn.disabled = true;
            // Consider adding a visual indicator that built-in template was modified
        }
        // No else needed, it might have been disabled already if custom wasn't selected
    }

    // Re-render variable inputs on editor change
    if (promptStudioMonacoEditor) {
        renderDynamicVariableInputs(promptStudioMonacoEditor.getValue());
    }
}


// --- Dynamic Variable Input Handling ---

/**
 * Parses the template content for variables. (No changes needed from previous version)
 */
function parseTemplateForVariables(templateContent) {
    if (!templateContent) return [];
    const regex = /{(\w+)}/g;
    const matches = new Set();
    const ignoreVars = new Set(['CODE_OUTPUT', 'FILE_COUNT', 'TOTAL_LINES', 'TOTAL_TOKENS', 'DATE', 'TIME', 'MAIN_LANGUAGES', 'PROJECT_STRUCTURE_INDEX']);

    let match;
    while ((match = regex.exec(templateContent)) !== null) {
        const varName = match[1];
        if (!ignoreVars.has(varName)) {
            matches.add(varName);
        }
    }
    return Array.from(matches);
}

/**
 * Renders input fields for variables found in the current template. (Using refined version)
 */
function renderDynamicVariableInputs(templateContent) {
    if (!ui.promptVariableInputsDiv) return;

    const variables = parseTemplateForVariables(templateContent);
    const currentValues = getState().promptTemplateVariables;
    ui.promptVariableInputsDiv.innerHTML = ''; // Clear previous inputs

    if (variables.length === 0) {
        hideElement(ui.promptVariableInputsDiv);
        return;
    }

    const heading = document.createElement('h4');
    heading.textContent = 'Template Inputs';
    heading.className = 'text-xs font-semibold text-[--text-secondary] uppercase tracking-wider mb-3 pt-4 border-t border-[--border-primary]'; // Added padding/border
    ui.promptVariableInputsDiv.appendChild(heading);

    const commonVarHints = { USER_QUESTION: "Your specific question about the code", FOCUS_AREA: "e.g., 'auth logic', 'database queries'", TASK_DESCRIPTION: "Describe the overall task for the LLM", OUTPUT_FORMAT_REQUEST: "e.g., 'Provide answer in Markdown list'" };

    variables.sort().forEach(varName => {
        const groupDiv = document.createElement('div');
        groupDiv.className = 'dynamic-input-group mb-4'; // Increased margin

        const label = document.createElement('label');
        label.htmlFor = `prompt-var-${varName}`;
        label.className = 'config-label block text-sm font-medium text-[--text-primary] mb-1';
        label.textContent = `${varName.replace(/_/g, ' ')}:`;
        groupDiv.appendChild(label);

        const useTextarea = ['USER_QUESTION', 'TASK_DESCRIPTION', 'FOCUS_AREA'].includes(varName);
        const inputElement = document.createElement(useTextarea ? 'textarea' : 'input');

        inputElement.id = `prompt-var-${varName}`;
        inputElement.className = `apex-input w-full ${useTextarea ? 'apex-textarea' : ''}`;
        inputElement.dataset.variableName = varName;
        inputElement.value = currentValues[varName] || '';
        inputElement.placeholder = commonVarHints[varName] || `Value for {${varName}}`;

        if (useTextarea) { inputElement.rows = 3; inputElement.style.minHeight = '60px'; }
        else { inputElement.type = 'text'; }

        inputElement.addEventListener('input', handleVariableInputChange);
        groupDiv.appendChild(inputElement);
        ui.promptVariableInputsDiv.appendChild(groupDiv);
    });

    showElement(ui.promptVariableInputsDiv);
}


/**
 * Updates the state when a dynamic variable input changes. (No changes needed)
 */
function handleVariableInputChange(event) {
    const inputElement = event.target;
    const varName = inputElement.dataset.variableName;
    if (varName) {
        const currentVars = { ...getState().promptTemplateVariables };
        currentVars[varName] = inputElement.value;
        setState({ promptTemplateVariables: currentVars });
    }
}


// --- Template Saving/Updating/Deleting ---

/**
 * Handles saving the current editor content as a new custom template.
 */
function handleSaveNewTemplate() {
    if (!promptStudioMonacoEditor) return;
    const content = promptStudioMonacoEditor.getValue().trim();
    if (!content) { alert("Template content cannot be empty."); return; }

    const name = prompt("Enter a name for this new prompt template:");
    if (!name || name.trim().length === 0) { console.warn("Template save cancelled: No name provided."); return; }
    const trimmedName = name.trim();
    const { promptTemplates, USER_PROMPT_TEMPLATE_PREFIX } = getState();

    const newId = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const storageKey = USER_PROMPT_TEMPLATE_PREFIX + newId;

    const nameExists = Object.values(promptTemplates).some(t => t.name === trimmedName);
    if (nameExists && !confirm(`A template named "${trimmedName}" already exists. Save anyway with a unique ID?`)) { return; }

    const newTemplateData = { name: trimmedName, content: content };

    try {
        localStorage.setItem(storageKey, JSON.stringify(newTemplateData));
        const updatedTemplates = { ...promptTemplates, [newId]: newTemplateData };
        setState({ promptTemplates: updatedTemplates, activePromptTemplateId: newId });
        populateTemplateSelector(); // Repopulate custom dropdown
        showTemporaryFeedback(ui.savePromptTemplateBtn, 'Saved!', 1500);
        handleTemplateSelectionChange(); // Update UI state
    } catch (error) { console.error("Error saving new prompt template:", error); alert("Could not save template."); }
}

/**
 * Handles updating the currently selected custom template.
 */
function handleUpdateTemplate() {
    const { activePromptTemplateId, promptTemplates, USER_PROMPT_TEMPLATE_PREFIX } = getState();
    if (!activePromptTemplateId || activePromptTemplateId.startsWith('builtin_') || !promptTemplates[activePromptTemplateId] || !promptStudioMonacoEditor) { console.warn("Cannot update: No valid custom template selected or editor missing."); return; }

    const content = promptStudioMonacoEditor.getValue().trim();
    if (!content) { alert("Template content cannot be empty."); return; }

    const templateToUpdate = promptTemplates[activePromptTemplateId];
    const updatedTemplateData = { ...templateToUpdate, content: content };
    const storageKey = USER_PROMPT_TEMPLATE_PREFIX + activePromptTemplateId;

    try {
        localStorage.setItem(storageKey, JSON.stringify(updatedTemplateData));
        const updatedTemplates = { ...promptTemplates, [activePromptTemplateId]: updatedTemplateData };
        setState({ promptTemplates: updatedTemplates });
        // Update the display name in the dropdown in case it changed (though unlikely here)
        populateTemplateSelector();
        showTemporaryFeedback(ui.updatePromptTemplateBtn, 'Updated!', 1500);
        handleTemplateSelectionChange(); // Re-sync UI state
    } catch (error) { console.error("Error updating prompt template:", error); alert("Could not update template."); }
}

/**
 * Handles deleting the currently selected custom template.
 */
function handleDeleteTemplate() {
    const { activePromptTemplateId, promptTemplates, USER_PROMPT_TEMPLATE_PREFIX } = getState();
    if (!activePromptTemplateId || activePromptTemplateId.startsWith('builtin_') || !promptTemplates[activePromptTemplateId]) { console.warn("Cannot delete: No valid custom template selected."); return; }

    const templateToDelete = promptTemplates[activePromptTemplateId];
    if (confirm(`Are you sure you want to delete the template "${templateToDelete.name}"?`)) {
        const storageKey = USER_PROMPT_TEMPLATE_PREFIX + activePromptTemplateId;
        try {
            localStorage.removeItem(storageKey);
            const updatedTemplates = { ...promptTemplates };
            delete updatedTemplates[activePromptTemplateId];
            setState({ promptTemplates: updatedTemplates, activePromptTemplateId: '' });
            populateTemplateSelector(); // Repopulate dropdown
            showTemporaryFeedback(ui.deletePromptTemplateBtn, 'Deleted!', 1500);
            handleTemplateSelectionChange(); // Update UI to "No Template" state
        } catch (error) { console.error("Error deleting prompt template:", error); alert("Could not delete template."); }
    }
}


// --- Output Generation (No changes needed from previous correct version) ---
export async function getFinalPromptOutput(codeOutput) {
    const { activePromptTemplateId, promptTemplates, promptTemplateVariables } = getState();
    const template = promptTemplates[activePromptTemplateId];

    if (!activePromptTemplateId || !template) { return codeOutput; }

    let processedContent = template.content;
    const codeOutputPlaceholder = '{CODE_OUTPUT}';
    if (processedContent.includes(codeOutputPlaceholder)) { processedContent = processedContent.replaceAll(codeOutputPlaceholder, codeOutput || ''); }
    else { console.warn("[PromptStudio] {CODE_OUTPUT} placeholder not found!"); }

    const { latestProcessedContents } = getState();
    const fileCount = latestProcessedContents.length;
    const totalLines = (codeOutput || '').split('\n').length;
    const mainLanguages = getMainLanguages(latestProcessedContents);

    processedContent = processedContent.replaceAll('{FILE_COUNT}', fileCount.toString());
    processedContent = processedContent.replaceAll('{TOTAL_LINES}', totalLines.toLocaleString());
    processedContent = processedContent.replaceAll('{DATE}', new Date().toLocaleDateString());
    processedContent = processedContent.replaceAll('{TIME}', new Date().toLocaleTimeString());
    processedContent = processedContent.replaceAll('{MAIN_LANGUAGES}', mainLanguages);

    for (const [varName, varValue] of Object.entries(promptTemplateVariables)) {
        const placeholderRegex = new RegExp(`\\{${varName}\\}`, 'g');
        if (processedContent.match(placeholderRegex)) { processedContent = processedContent.replace(placeholderRegex, varValue || ''); }
    }
    return processedContent;
}

function getMainLanguages(processedFilesData) {
    if (!processedFilesData || processedFilesData.length === 0) return 'N/A';
    const langCounts = processedFilesData.reduce((acc, file) => { const lang = file.languageHint || 'other'; acc[lang] = (acc[lang] || 0) + 1; return acc; }, {});
    const sortedLangs = Object.entries(langCounts).filter(([lang]) => lang !== 'other').sort(([, countA], [, countB]) => countB - countA);
    return sortedLangs.slice(0, 3).map(([lang]) => lang).join(', ') || 'N/A';
}

// --- Variable Reference Toggle & Insertion ---

/**
 * Handles toggling the visibility of the variable reference section.
 */
function handleToggleVariableReference() {
    if (!ui.variableReferenceContent || !ui.toggleVariableReferenceBtn) return;
    const isHidden = ui.variableReferenceContent.classList.toggle('hidden');
    ui.toggleVariableReferenceBtn.setAttribute('aria-expanded', !isHidden);
    const icon = ui.toggleVariableReferenceBtn.querySelector('i[data-lucide]');
    if (icon) {
        icon.setAttribute('data-lucide', isHidden ? 'chevron-down' : 'chevron-up');
        if (typeof lucide !== 'undefined') { try { lucide.createIcons({ nodes: [icon] }); } catch (e) { console.error("Lucide error:", e); } }
    }
    // Render badge icons when expanded
    if (!isHidden && typeof lucide !== 'undefined') {
        try { lucide.createIcons({ nodes: ui.variableReferenceContent.querySelectorAll('.variable-badge i') }); } catch (e) { console.error("Lucide error:", e); }
    }
}

/**
 * Handles clicking on a variable badge in the reference section.
 */
function handleVariableBadgeClick(event) {
    const badge = event.target.closest('.variable-badge');
    if (!badge || !promptStudioMonacoEditor) return;

    const variableToInsert = badge.dataset.variable;
    if (!variableToInsert) return;

    promptStudioMonacoEditor.focus();
    const selection = promptStudioMonacoEditor.getSelection();
    const range = new monaco.Range(selection.startLineNumber, selection.startColumn, selection.endLineNumber, selection.endColumn);
    const op = { range: range, text: variableToInsert, forceMoveMarkers: true };
    promptStudioMonacoEditor.executeEdits("variable-inserter", [op]);
}