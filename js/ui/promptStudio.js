// File: js/ui/promptStudio.js

import * as ui from '../uiElements.js';
import { getState, setState } from '../state.js';
import { showTemporaryFeedback, showElement, hideElement } from './helpers.js';

let promptStudioMonacoEditor = null;
let isDropdownOpen = false;
let dropdownSelectedIndex = -1;
let variableCompletionProvider = null; // Store the provider disposable

const builtInTemplates = {
    'builtin_basic_analysis': {
        name: "[Built-in] Basic Analysis",
        content: `Analyze the following code context provided for project "{PROJECT_NAME}":

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: What is the main purpose and primary functionality of this code? Be concise.`
    },
    'builtin_bug_hunt': {
        name: "[Built-in] Bug Hunt",
        content: `Review the provided code context for potential bugs, focusing on the area described below.

Project: {PROJECT_NAME}
Focus Area: {FOCUS_AREA:textarea=Describe the specific area, e.g., "user authentication"}
Strict Mode: {STRICT_MODE:boolean=true}

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: Please list any potential bugs, errors, or logical flaws found related to the focus area. Explain why they are issues. If Strict Mode is true, be extra critical.`
    },
    'builtin_refactoring': {
        name: "[Built-in] Refactoring Suggestions",
        content: `Suggest refactoring improvements for the following code snippet(s) from project {PROJECT_NAME}.

Focus Area (Optional): {FOCUS_AREA:textarea=e.g., "improve readability", "optimize performance"}
Target Language Level: {TARGET_LANG:dropdown(ES6|ES2020|Latest)=Latest}

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: Explain the benefits of your suggestions, focusing on readability, performance, or maintainability, considering the target language level.`
    },
    'builtin_qa': {
        name: "[Built-in] Question Answering",
        content: `Based *only* on the code context provided below from project {PROJECT_NAME}, answer the following question accurately and concisely. If the answer is not present in the context, state that explicitly.

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Selected Files For Context:
{SELECTED_FILE_PATHS}

Question: {USER_QUESTION:textarea=Your specific question about the code}`
    },
    'builtin_explanation': {
        name: "[Built-in] Code Explanation",
        content: `Explain the following code snippet(s) from project {PROJECT_NAME}.

Focus Area (Optional): {FOCUS_AREA:textarea=e.g., "the main export function", "the Button component"}
Include Usage Examples: {INCLUDE_EXAMPLES:boolean=false}

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: Describe what the code does, how it works, and its purpose within the larger project if possible. Include usage examples if requested.`
    },
    'builtin_documentation': {
        name: "[Built-in] Generate Documentation",
        content: `Generate documentation for the provided code context from project {PROJECT_NAME}.

Documentation Format: {DOC_FORMAT:dropdown(Markdown|JSDoc|Python Docstring|XML)=Markdown}
Target Audience: {AUDIENCE:text=Developers}

Code Context:
\`\`\`
{CODE_OUTPUT}
\`\`\`

Task: Create clear and concise documentation in the specified format, suitable for the target audience.`
    }
};

let CORE_TEMPLATE_VARIABLES = []; // Will be defined inside initPromptStudioEditor


/**
 * Initializes the non-Monaco parts of Prompt Studio functionality.
 */
export function initializePromptStudio() {
    loadPromptTemplates();
    populateTemplateSelector();
    setupPromptStudioEventListeners();
    handleTemplateSelectionChange();
    console.log("Prompt Studio Initialized (UI Components). Editor initialization deferred.");
}

/**
 * Initializes the Monaco Editor instance specifically for the Prompt Studio.
 * This should be called *after* the main Monaco loader has finished.
 */
export function initPromptStudioEditor() {
    if (!ui.promptTemplateEditorContainer || typeof monaco === 'undefined') {
        console.error("Prompt Studio Monaco container missing or monaco object not defined.");
        if (ui.promptTemplateEditorContainer) ui.promptTemplateEditorContainer.textContent = "Failed to load editor.";
        return;
    }
    if (promptStudioMonacoEditor) {
        console.warn("Prompt Studio Monaco Editor already initialized.");
        return;
    }

    const CORE_TEMPLATE_VARIABLES = [
        // System Variables
        { label: '{CODE_OUTPUT}', insertText: '{CODE_OUTPUT}', documentation: 'The generated code output based on selections and formatting.', kind: monaco.languages.CompletionItemKind.Variable },
        { label: '{FILE_COUNT}', insertText: '{FILE_COUNT}', documentation: 'Total number of files included in the output.', kind: monaco.languages.CompletionItemKind.Variable },
        { label: '{TOTAL_LINES}', insertText: '{TOTAL_LINES}', documentation: 'Total lines of code in the generated output.', kind: monaco.languages.CompletionItemKind.Variable },
        { label: '{DATE}', insertText: '{DATE}', documentation: 'Current date (YYYY-MM-DD).', kind: monaco.languages.CompletionItemKind.Variable },
        { label: '{TIME}', insertText: '{TIME}', documentation: 'Current time (HH:MM:SS).', kind: monaco.languages.CompletionItemKind.Variable },
        { label: '{MAIN_LANGUAGES}', insertText: '{MAIN_LANGUAGES}', documentation: 'Comma-separated list of top detected languages.', kind: monaco.languages.CompletionItemKind.Variable },
        { label: '{PROJECT_NAME}', insertText: '{PROJECT_NAME}', documentation: 'Name of the loaded project folder/zip.', kind: monaco.languages.CompletionItemKind.Variable },
        { label: '{SELECTED_FILE_PATHS}', insertText: '{SELECTED_FILE_PATHS}', documentation: 'Newline-separated list of selected file paths.', kind: monaco.languages.CompletionItemKind.Variable },
        // Common User-Defined Variables (as Snippets/Fields for suggestion)
        { label: '{USER_QUESTION:textarea=}', insertText: '{USER_QUESTION:textarea=}', documentation: 'Common variable for user\'s specific question (creates textarea input).', kind: monaco.languages.CompletionItemKind.Snippet },
        { label: '{FOCUS_AREA:textarea=}', insertText: '{FOCUS_AREA:textarea=}', documentation: 'Common variable to specify focus area (creates textarea input).', kind: monaco.languages.CompletionItemKind.Snippet },
        { label: '{TASK_DESCRIPTION:textarea=}', insertText: '{TASK_DESCRIPTION:textarea=}', documentation: 'Common variable for overall task description (creates textarea input).', kind: monaco.languages.CompletionItemKind.Snippet },
        // Example Custom Variable
        { label: '{MY_CUSTOM_VARIABLE}', insertText: '{MY_CUSTOM_VARIABLE}', documentation: 'Example: Define your own variables like this.', kind: monaco.languages.CompletionItemKind.Snippet },
    ];

    try {
        if (!monaco.languages.getLanguages().some(lang => lang.id === 'prompt-template')) {
            monaco.languages.register({ id: 'prompt-template' });
            monaco.languages.setMonarchTokensProvider('prompt-template', {
                tokenizer: { root: [[/{([\w-]+)(?::([^=}]+))?(?:=([^}]+))?}/, 'variable.parameter.prompt'], [/[^{}]+/, '']] }
            });
            monaco.editor.defineTheme('prompt-template-theme', {
                base: 'vs-dark', inherit: true,
                rules: [{ token: 'variable.parameter.prompt', foreground: '0a84ff', fontStyle: 'bold' }],
                colors: { 'editor.background': '#1A1F2E' }
            });
        }

        promptStudioMonacoEditor = monaco.editor.create(ui.promptTemplateEditorContainer, {
            value: '',
            language: 'prompt-template',
            theme: 'prompt-template-theme',
            minimap: { enabled: false }, scrollBeyondLastLine: false, automaticLayout: true,
            wordWrap: 'on', renderWhitespace: "none", fontSize: 13,
            fontFamily: 'JetBrains Mono, Fira Code, monospace', tabSize: 2,
            scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
            lineNumbers: 'off', glyphMargin: false, folding: false,
            lineDecorationsWidth: 0, lineNumbersMinChars: 0,
            suggest: {
                // Attempt to fix suggestion cutoff by adding margin/padding
                showIcons: true, // Keep icons
                // These might help, but might require experimentation or CSS overrides if not effective
                // preview: true, // Enable preview if needed
                // snippetsPreventQuickSuggestions: false,
            }
        });

        promptStudioMonacoEditor.onDidChangeModelContent(handleEditorInput);

        if (variableCompletionProvider) variableCompletionProvider.dispose();
        variableCompletionProvider = monaco.languages.registerCompletionItemProvider('prompt-template', {
            provideCompletionItems: (model, position) => {
                const textUntilPosition = model.getValueInRange({
                    startLineNumber: 1, startColumn: 1,
                    endLineNumber: position.lineNumber, endColumn: position.column
                });

                const suggestions = [];
                let rangeToReplace;

                // Match potential variable trigger: '{' followed by zero or more word chars, right before the cursor
                const partialMatch = textUntilPosition.match(/\{\w*$/);

                if (partialMatch) {
                    // If we found a match like '{' or '{VAR...' right before the cursor
                    const matchStartIndex = textUntilPosition.length - partialMatch[0].length;
                    // The range to replace starts from the beginning of the match ('{') up to the current cursor position
                    rangeToReplace = new monaco.Range(
                        position.lineNumber,
                        matchStartIndex + 1, // Monaco columns are 1-based
                        position.lineNumber,
                        position.column
                    );
                } else {
                    // Not a direct variable trigger context, don't suggest variables based on '{'
                    return { suggestions: [] }; // Or return null if preferred
                }

                // Filter and add Core/Common suggestions
                CORE_TEMPLATE_VARIABLES.forEach(coreVar => {
                    const coreVarName = coreVar.label.substring(1, coreVar.label.length - 1);
                    const currentInput = partialMatch[0].substring(1); // Text after the '{'
                    // Suggest if the input is empty (just typed '{') or if the variable name starts with the input
                    if (currentInput === '' || coreVarName.toLowerCase().startsWith(currentInput.toLowerCase())) {
                        suggestions.push({
                            label: coreVar.label,
                            kind: coreVar.kind,
                            insertText: coreVar.insertText,
                            documentation: coreVar.documentation,
                            range: rangeToReplace // Use the calculated range
                        });
                    }
                });

                // Filter and add User Defined suggestions
                const editorVariables = parseTemplateForVariables(model.getValue()).map(v => v.name);
                const uniqueEditorVars = [...new Set(editorVariables)];
                uniqueEditorVars.forEach(varName => {
                    if (!CORE_TEMPLATE_VARIABLES.some(core => core.label === `{${varName}}`)) {
                        const label = `{${varName}}`;
                        const currentInput = partialMatch[0].substring(1);
                        if (currentInput === '' || varName.toLowerCase().startsWith(currentInput.toLowerCase())) {
                            suggestions.push({
                                label: label,
                                kind: monaco.languages.CompletionItemKind.Field,
                                insertText: label,
                                documentation: `User-defined variable: ${varName}`,
                                range: rangeToReplace // Use the calculated range
                            });
                        }
                    }
                });

                return { suggestions: suggestions };
            },
            // Trigger suggestions only when '{' is typed. Filtering logic handles partial matches.
            triggerCharacters: ['{']
        });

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
    if (ui.promptTemplateSelectDisplay) {
        ui.promptTemplateSelectDisplay.addEventListener('click', toggleDropdown);
        ui.promptTemplateSelectDisplay.addEventListener('keydown', handleDropdownKeydown);
    }
    if (ui.promptTemplateSelectOptions) {
        ui.promptTemplateSelectOptions.addEventListener('click', handleOptionClick);
    }
    document.addEventListener('click', handleOutsideClick);

    if (ui.savePromptTemplateBtn) {
        ui.savePromptTemplateBtn.addEventListener('click', handleSaveNewTemplate);
    }
    if (ui.updatePromptTemplateBtn) {
        ui.updatePromptTemplateBtn.addEventListener('click', handleUpdateTemplate);
    }
    if (ui.deletePromptTemplateBtn) {
        ui.deletePromptTemplateBtn.addEventListener('click', handleDeleteTemplate);
    }
    if (ui.importPromptTemplateBtn) { // New button listener
        ui.importPromptTemplateBtn.addEventListener('click', triggerImportTemplate);
    }
    if (ui.exportPromptTemplateBtn) { // New button listener
        ui.exportPromptTemplateBtn.addEventListener('click', exportSelectedTemplate);
    }


    const importInput = document.getElementById('promptTemplateImportInput');
    if (!importInput) {
        // Add hidden file input for import if it doesn't exist
        const newImportInput = document.createElement('input');
        newImportInput.type = 'file';
        newImportInput.accept = '.json';
        newImportInput.style.display = 'none';
        newImportInput.id = 'promptTemplateImportInput';
        document.body.appendChild(newImportInput);
        newImportInput.addEventListener('change', handleImportTemplateFile);
    } else {
        importInput.addEventListener('change', handleImportTemplateFile);
    }


    if (ui.toggleVariableReferenceBtn && ui.variableReferenceContent) {
        ui.toggleVariableReferenceBtn.addEventListener('click', handleToggleVariableReference);
        ui.variableReferenceContent.addEventListener('click', handleVariableBadgeClick);
    }

    if (ui.panelPromptStudio && typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(mutations => {
            mutations.forEach(mutation => {
                if (mutation.attributeName === 'class' && promptStudioMonacoEditor) {
                    const isVisible = ui.panelPromptStudio.classList.contains('visible');
                    if (isVisible) {
                        setTimeout(() => {
                            if (promptStudioMonacoEditor) promptStudioMonacoEditor.layout();
                        }, 450);
                    }
                }
            });
        });
        observer.observe(ui.panelPromptStudio, { attributes: true });
    }
}

function toggleDropdown() {
    if (!ui.promptTemplateSelectWrapper || !ui.promptTemplateSelectOptions) return;
    isDropdownOpen = !isDropdownOpen;
    ui.promptTemplateSelectWrapper.classList.toggle('open', isDropdownOpen);
    ui.promptTemplateSelectOptions.classList.toggle('hidden', !isDropdownOpen);
    ui.promptTemplateSelectDisplay.setAttribute('aria-expanded', isDropdownOpen);
    if (isDropdownOpen) {
        dropdownSelectedIndex = -1;
        highlightOption(dropdownSelectedIndex);
        const firstOption = ui.promptTemplateSelectOptions.querySelector('.option-item');
        if (firstOption) {
        } else {
            ui.promptTemplateSelectDisplay.focus();
        }
    }
}

function closeDropdown() {
    if (!isDropdownOpen) return;
    isDropdownOpen = false;
    if (ui.promptTemplateSelectWrapper) ui.promptTemplateSelectWrapper.classList.remove('open');
    if (ui.promptTemplateSelectOptions) ui.promptTemplateSelectOptions.classList.add('hidden');
    if (ui.promptTemplateSelectDisplay) ui.promptTemplateSelectDisplay.setAttribute('aria-expanded', 'false');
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
        case ' ':
            event.preventDefault();
            if (dropdownSelectedIndex >= 0 && dropdownSelectedIndex < options.length) {
                selectOption(options[dropdownSelectedIndex]);
            }
            break;
        case 'Tab':
            closeDropdown();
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

    const displayValue = ui.promptTemplateSelectDisplay.querySelector('.select-value');
    if (displayValue) {
        displayValue.textContent = text;
        displayValue.classList.remove('placeholder');
    }

    setState({ activePromptTemplateId: value });
    handleTemplateSelectionChange();

    closeDropdown();

    if (ui.promptTemplateSelectDisplay) ui.promptTemplateSelectDisplay.focus();
}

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
                            loadedTemplates[templateId] = {
                                name: templateData.name,
                                content: templateData.content,
                                tags: Array.isArray(templateData.tags) ? templateData.tags : [],
                            };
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
    optionsContainer.innerHTML = '';

    let activeTemplateName = "-- No Template (Direct Output) --";
    let activeIsPlaceholder = true;

    const noTemplateOption = document.createElement('div');
    noTemplateOption.className = 'option-item';
    noTemplateOption.dataset.value = "";
    noTemplateOption.textContent = "-- No Template (Direct Output) --";
    optionsContainer.appendChild(noTemplateOption);

    const builtInEntries = Object.entries(promptTemplates).filter(([id]) => id.startsWith('builtin_'));
    const customEntries = Object.entries(promptTemplates).filter(([id]) => !id.startsWith('builtin_'));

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

    const displayValue = ui.promptTemplateSelectDisplay.querySelector('.select-value');
    if (displayValue) {
        displayValue.textContent = activeTemplateName;
        displayValue.classList.toggle('placeholder', activeIsPlaceholder);
    }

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
    const { activePromptTemplateId, promptTemplates } = getState();
    const selectedTemplate = promptTemplates[activePromptTemplateId];

    if (promptStudioMonacoEditor) {
        promptStudioMonacoEditor.setValue(selectedTemplate ? selectedTemplate.content : '');
    }

    renderDynamicVariableInputs(selectedTemplate ? selectedTemplate.content : '');

    const isCustom = activePromptTemplateId && !activePromptTemplateId.startsWith('builtin_');
    if (ui.updatePromptTemplateBtn) ui.updatePromptTemplateBtn.disabled = !isCustom;
    if (ui.deletePromptTemplateBtn) ui.deletePromptTemplateBtn.disabled = !isCustom;
    if (ui.exportPromptTemplateBtn) ui.exportPromptTemplateBtn.disabled = !isCustom; // Disable export for built-in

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
            if (ui.exportPromptTemplateBtn) ui.exportPromptTemplateBtn.disabled = true;
        }
    } else {
        // If a custom template is selected, ensure update/export are enabled (if content exists)
        const contentExists = (promptStudioMonacoEditor?.getValue() ?? '').trim().length > 0;
        const isCustom = activePromptTemplateId && !activePromptTemplateId.startsWith('builtin_');
        if (ui.updatePromptTemplateBtn) ui.updatePromptTemplateBtn.disabled = !isCustom || !contentExists;
        if (ui.exportPromptTemplateBtn) ui.exportPromptTemplateBtn.disabled = !isCustom || !contentExists;
    }

    if (promptStudioMonacoEditor) {
        renderDynamicVariableInputs(promptStudioMonacoEditor.getValue());
    }
}
/**
 * Parses the template content for variables, including type hints and default values.
 */
function parseTemplateForVariables(templateContent) {
    if (!templateContent) return [];
    const regex = /\{([\w-]+)(?::(\w+)(?:\(([^)]+)\))?)?(?:=([^}]+))?\}/g;
    const variables = [];
    const ignoreVars = new Set(['CODE_OUTPUT', 'FILE_COUNT', 'TOTAL_LINES', 'DATE', 'TIME', 'MAIN_LANGUAGES', 'PROJECT_NAME', 'SELECTED_FILE_PATHS']);
    let match;
    while ((match = regex.exec(templateContent)) !== null) {
        const name = match[1];
        if (ignoreVars.has(name)) continue;
        variables.push({
            name: name,
            type: match[2] || 'text',
            options: match[3] ? match[3].split('|') : null,
            default: match[4] || '',
        });
    }
    const uniqueVariables = variables.reduce((acc, current) => {
        if (!acc.some(v => v.name === current.name)) {
            acc.push(current);
        }
        return acc;
    }, []);
    return uniqueVariables;
}


/**
 * Renders input fields for variables found in the current template, supporting different types.
 */
function renderDynamicVariableInputs(templateContent) {
    if (!ui.promptVariableInputsDiv) return;
    const variables = parseTemplateForVariables(templateContent);
    const currentValues = getState().promptTemplateVariables;
    ui.promptVariableInputsDiv.innerHTML = '';
    if (variables.length === 0) {
        hideElement(ui.promptVariableInputsDiv);
        return;
    }
    const heading = document.createElement('h4');
    heading.textContent = 'Template Inputs';
    heading.className = 'text-xs font-semibold text-[--text-secondary] uppercase tracking-wider mb-3 pt-4 border-t border-[--border-primary]';
    ui.promptVariableInputsDiv.appendChild(heading);
    variables.sort((a, b) => a.name.localeCompare(b.name)).forEach(varInfo => {
        const groupDiv = document.createElement('div');
        groupDiv.className = 'dynamic-input-group mb-4';
        const label = document.createElement('label');
        label.htmlFor = `prompt-var-${varInfo.name}`;
        label.className = 'config-label block text-sm font-medium text-[--text-primary] mb-1.5';
        label.textContent = `${varInfo.name.replace(/_/g, ' ')}:`;
        groupDiv.appendChild(label);
        let inputElement;
        const currentValue = currentValues[varInfo.name] ?? varInfo.default;
        switch (varInfo.type) {
            case 'textarea':
                inputElement = document.createElement('textarea');
                inputElement.className = 'apex-input apex-textarea w-full';
                inputElement.rows = 3;
                inputElement.style.minHeight = '60px';
                inputElement.placeholder = varInfo.default || `Details for {${varInfo.name}}`;
                inputElement.value = currentValue;
                break;
            case 'boolean':
            case 'toggle':
                inputElement = document.createElement('label');
                inputElement.className = 'apex-checkbox-label apex-toggle-switch';
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.id = `prompt-var-${varInfo.name}`;
                checkbox.className = 'apex-checkbox toggle-checkbox';
                checkbox.checked = currentValue === 'true' || (currentValue === '' && varInfo.default === 'true');
                checkbox.dataset.variableName = varInfo.name;
                inputElement.appendChild(checkbox);
                const switchSpan = document.createElement('span');
                inputElement.appendChild(switchSpan);
                inputElement = checkbox;
                groupDiv.appendChild(inputElement.parentElement);
                break;
            case 'dropdown':
            case 'select':
                inputElement = document.createElement('select');
                inputElement.className = 'apex-input apex-select w-full';
                if (varInfo.options && Array.isArray(varInfo.options)) {
                    varInfo.options.forEach(optValue => {
                        const option = document.createElement('option');
                        option.value = optValue;
                        option.textContent = optValue;
                        if (optValue === currentValue) option.selected = true;
                        inputElement.appendChild(option);
                    });
                } else {
                    const defaultOpt = document.createElement('option');
                    defaultOpt.textContent = "-- Invalid Options --";
                    defaultOpt.disabled = true;
                    inputElement.appendChild(defaultOpt);
                }
                break;
            case 'number':
                inputElement = document.createElement('input');
                inputElement.type = 'number';
                inputElement.className = 'apex-input w-full';
                inputElement.value = currentValue;
                inputElement.placeholder = varInfo.default || '0';
                if (varInfo.options && varInfo.options.length >= 1) inputElement.min = varInfo.options[0];
                if (varInfo.options && varInfo.options.length >= 2) inputElement.max = varInfo.options[1];
                if (varInfo.options && varInfo.options.length >= 3) inputElement.step = varInfo.options[2];
                break;
            case 'text':
            default:
                inputElement = document.createElement('input');
                inputElement.type = 'text';
                inputElement.className = 'apex-input w-full';
                inputElement.value = currentValue;
                inputElement.placeholder = varInfo.default || `Value for {${varInfo.name}}`;
                break;
        }
        inputElement.id = `prompt-var-${varInfo.name}`;
        inputElement.dataset.variableName = varInfo.name;
        inputElement.addEventListener('input', handleVariableInputChange);
        inputElement.addEventListener('change', handleVariableInputChange);
        if (varInfo.type !== 'boolean' && varInfo.type !== 'toggle') {
            groupDiv.appendChild(inputElement);
        }
        ui.promptVariableInputsDiv.appendChild(groupDiv);
    });
    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ nodes: [ui.promptVariableInputsDiv], attrs: { 'stroke-width': 1.5 } }); }
        catch (e) { console.error("Lucide error rendering dynamic inputs:", e); }
    }
    showElement(ui.promptVariableInputsDiv);
}


/**
 * Updates the state when a dynamic variable input changes.
 */
function handleVariableInputChange(event) {
    const inputElement = event.target;
    const varName = inputElement.dataset.variableName;
    if (varName) {
        const currentVars = { ...getState().promptTemplateVariables };
        if (inputElement.type === 'checkbox') {
            currentVars[varName] = inputElement.checked ? 'true' : 'false';
        } else {
            currentVars[varName] = inputElement.value;
        }
        setState({ promptTemplateVariables: currentVars });
    }
}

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
    const newTemplateData = { name: trimmedName, content: content, tags: [] };
    try {
        localStorage.setItem(storageKey, JSON.stringify(newTemplateData));
        const updatedTemplates = { ...promptTemplates, [newId]: newTemplateData };
        setState({ promptTemplates: updatedTemplates, activePromptTemplateId: newId });
        populateTemplateSelector();
        showTemporaryFeedback(ui.savePromptTemplateBtn, 'Saved!', 1500);
        handleTemplateSelectionChange();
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
    const updatedTemplateData = { ...templateToUpdate, content: content, tags: templateToUpdate.tags || [] };
    const storageKey = USER_PROMPT_TEMPLATE_PREFIX + activePromptTemplateId;
    try {
        localStorage.setItem(storageKey, JSON.stringify(updatedTemplateData));
        const updatedTemplates = { ...promptTemplates, [activePromptTemplateId]: updatedTemplateData };
        setState({ promptTemplates: updatedTemplates });
        populateTemplateSelector();
        showTemporaryFeedback(ui.updatePromptTemplateBtn, 'Updated!', 1500);
        handleTemplateSelectionChange();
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
            populateTemplateSelector();
            showTemporaryFeedback(ui.deletePromptTemplateBtn, 'Deleted!', 1500);
            handleTemplateSelectionChange();
        } catch (error) { console.error("Error deleting prompt template:", error); alert("Could not delete template."); }
    }
}

/**
 * Triggers the hidden file input for importing a template.
 */
export function triggerImportTemplate() {
    const importInput = document.getElementById('promptTemplateImportInput');
    if (importInput) {
        importInput.value = '';
        importInput.click();
    } else {
        console.error("Import template file input not found.");
        alert("Import functionality not available (Input element missing).");
    }
}

/**
 * Handles the file selection event when a template file is chosen.
 */
function handleImportTemplateFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const importedData = JSON.parse(e.target.result);
            if (importedData && typeof importedData.name === 'string' && typeof importedData.content === 'string') {
                saveImportedTemplate(importedData);
            } else {
                throw new Error("Invalid template file format. Required fields: 'name', 'content'.");
            }
        } catch (error) {
            console.error("Error importing template:", error);
            alert(`Failed to import template: ${error.message}`);
        }
    };
    reader.onerror = (e) => {
        alert("Error reading template file.");
        console.error("File reading error:", e.target.error);
    };
    reader.readAsText(file);
}

/**
 * Saves an imported template after validation.
 */
function saveImportedTemplate(importedData) {
    const { promptTemplates, USER_PROMPT_TEMPLATE_PREFIX } = getState();
    const trimmedName = importedData.name.trim();
    const existingId = Object.keys(promptTemplates).find(id => promptTemplates[id].name === trimmedName && !id.startsWith('builtin_'));

    if (existingId) {
        if (confirm(`A custom template named "${trimmedName}" already exists. Overwrite it?`)) {
            const storageKey = USER_PROMPT_TEMPLATE_PREFIX + existingId;
            const templateToSave = { name: trimmedName, content: importedData.content, tags: Array.isArray(importedData.tags) ? importedData.tags : [] };
            localStorage.setItem(storageKey, JSON.stringify(templateToSave));
            const updatedTemplates = { ...promptTemplates, [existingId]: templateToSave };
            setState({ promptTemplates: updatedTemplates, activePromptTemplateId: existingId });
            populateTemplateSelector();
            handleTemplateSelectionChange();
            alert(`Template "${trimmedName}" updated.`);
        } else {
            alert("Import cancelled.");
        }
    } else {
        const newId = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const storageKey = USER_PROMPT_TEMPLATE_PREFIX + newId;
        const newTemplateData = {
            name: trimmedName,
            content: importedData.content,
            tags: Array.isArray(importedData.tags) ? importedData.tags : [],
        };
        localStorage.setItem(storageKey, JSON.stringify(newTemplateData));
        const updatedTemplates = { ...promptTemplates, [newId]: newTemplateData };
        setState({ promptTemplates: updatedTemplates, activePromptTemplateId: newId });
        populateTemplateSelector();
        handleTemplateSelectionChange();
        alert(`Template "${trimmedName}" imported successfully!`);
    }
}

/**
 * Exports the currently selected custom prompt template to a JSON file download.
 */
export function exportSelectedTemplate() {
    const { activePromptTemplateId, promptTemplates } = getState();
    if (!activePromptTemplateId || activePromptTemplateId.startsWith('builtin_')) {
        alert("Please select a custom template to export.");
        return;
    }
    const templateData = promptTemplates[activePromptTemplateId];
    if (!templateData) {
        alert("Selected template data not found.");
        return;
    }
    try {
        const exportData = {
            name: templateData.name,
            content: templateData.content,
            tags: templateData.tags || [],
            exportedAt: new Date().toISOString(),
            sourceApp: "CodeLLM Quantum Flow"
        };
        const configString = JSON.stringify(exportData, null, 2);
        const blob = new Blob([configString], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const filename = `codellm_prompt_${templateData.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        console.log(`Template "${templateData.name}" exported successfully.`);
        if (ui.exportPromptTemplateBtn) showTemporaryFeedback(ui.exportPromptTemplateBtn, 'Exported!', 1500);
    } catch (error) {
        console.error("Error exporting template:", error);
        alert("Could not export template.");
    }
}


export async function getFinalPromptOutput(codeOutput) {
    const { activePromptTemplateId, promptTemplates, promptTemplateVariables, currentRawTree } = getState();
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
    const projectName = getProjectName(currentRawTree);
    const selectedFilePathsList = latestProcessedContents.map(f => f.path).join('\n');
    processedContent = processedContent.replaceAll('{FILE_COUNT}', fileCount.toString());
    processedContent = processedContent.replaceAll('{TOTAL_LINES}', totalLines.toLocaleString());
    processedContent = processedContent.replaceAll('{DATE}', new Date().toLocaleDateString());
    processedContent = processedContent.replaceAll('{TIME}', new Date().toLocaleTimeString());
    processedContent = processedContent.replaceAll('{MAIN_LANGUAGES}', mainLanguages);
    processedContent = processedContent.replaceAll('{PROJECT_NAME}', projectName);
    processedContent = processedContent.replaceAll('{SELECTED_FILE_PATHS}', selectedFilePathsList);
    const parsedVars = parseTemplateForVariables(template.content);
    parsedVars.forEach(varInfo => {
        const replaceRegex = new RegExp(`\\{${varInfo.name}(?::[^=}]+)?(?:=[^}]+)?\\}`, 'g');
        const value = promptTemplateVariables[varInfo.name] ?? varInfo.default;
        if (processedContent.match(replaceRegex)) {
            processedContent = processedContent.replace(replaceRegex, value || '');
        }
    });
    return processedContent;
}

function getProjectName(rawTree) {
    if (!rawTree || rawTree.length === 0) return "Untitled Project";
    const firstPath = rawTree[0]?.path;
    if (!firstPath) return "Untitled Project";
    return firstPath.split('/')[0] || "Project Root";
}


function getMainLanguages(processedFilesData) {
    if (!processedFilesData || processedFilesData.length === 0) return 'N/A';
    const langCounts = processedFilesData.reduce((acc, file) => { const lang = file.languageHint || 'other'; acc[lang] = (acc[lang] || 0) + 1; return acc; }, {});
    const sortedLangs = Object.entries(langCounts).filter(([lang]) => lang !== 'other').sort(([, countA], [, countB]) => countB - countA);
    return sortedLangs.slice(0, 3).map(([lang]) => lang).join(', ') || 'N/A';
}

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