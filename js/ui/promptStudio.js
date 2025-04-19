// File: js/ui/promptStudio.js

import * as ui from '../uiElements.js';
import { getState, setState } from '../state.js';
import { showTemporaryFeedback, showElement, hideElement } from './helpers.js';

// --- Built-in Templates ---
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
 * Initializes the Prompt Studio functionality.
 * Loads templates, populates selector, sets up event listeners.
 */
export function initializePromptStudio() {
    loadPromptTemplates(); // Load initially
    populateTemplateSelector();
    setupPromptStudioEventListeners();
    // Set initial state based on default selection ("No Template")
    handleTemplateSelectionChange();
    console.log("Prompt Studio Initialized.");
}

/**
 * Sets up event listeners specific to the Prompt Studio panel.
 */
function setupPromptStudioEventListeners() {
    if (ui.promptTemplateSelect) {
        ui.promptTemplateSelect.addEventListener('change', handleTemplateSelectionChange);
    }
    if (ui.savePromptTemplateBtn) {
        ui.savePromptTemplateBtn.addEventListener('click', handleSaveNewTemplate);
    }
    if (ui.updatePromptTemplateBtn) {
        ui.updatePromptTemplateBtn.addEventListener('click', handleUpdateTemplate);
    }
    if (ui.deletePromptTemplateBtn) {
        ui.deletePromptTemplateBtn.addEventListener('click', handleDeleteTemplate);
    }
    if (ui.promptTemplateEditor) {
        // Add listener to detect changes and potentially invalidate selection if built-in is modified
        ui.promptTemplateEditor.addEventListener('input', handleEditorInput);
    }
    if (ui.toggleVariableReferenceBtn && ui.variableReferenceContent) { // New Listener
        ui.toggleVariableReferenceBtn.addEventListener('click', handleToggleVariableReference);
    }
}

// --- Template Loading & Management ---

/**
 * Loads built-in templates and user-saved templates from localStorage.
 */
function loadPromptTemplates() {
    const { USER_PROMPT_TEMPLATE_PREFIX } = getState();
    const loadedTemplates = { ...builtInTemplates }; // Start with built-ins

    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key.startsWith(USER_PROMPT_TEMPLATE_PREFIX)) {
                const templateId = key.substring(USER_PROMPT_TEMPLATE_PREFIX.length);
                const item = localStorage.getItem(key);
                if (item) {
                    try {
                        const templateData = JSON.parse(item);
                        // Basic validation
                        if (templateData && typeof templateData.name === 'string' && typeof templateData.content === 'string') {
                            loadedTemplates[templateId] = templateData;
                        } else {
                            console.warn(`Invalid template data found in localStorage for key: ${key}`);
                        }
                    } catch (parseError) {
                        console.warn(`Error parsing template from localStorage (key: ${key}):`, parseError);
                    }
                }
            }
        }
    } catch (storageError) {
        console.error("Error accessing localStorage while loading prompt templates:", storageError);
    }

    setState({ promptTemplates: loadedTemplates });
}

/**
 * Populates the template selector dropdown.
 */
function populateTemplateSelector() {
    if (!ui.promptTemplateSelect) return;

    const { promptTemplates, activePromptTemplateId } = getState();
    const currentSelectedValue = activePromptTemplateId || ui.promptTemplateSelect.value || ''; // Preserve selection if possible

    ui.promptTemplateSelect.innerHTML = ''; // Clear existing options

    // Add the "No Template" option
    const noTemplateOption = document.createElement('option');
    noTemplateOption.value = "";
    noTemplateOption.textContent = "-- No Template (Direct Output) --";
    ui.promptTemplateSelect.appendChild(noTemplateOption);

    // Separate built-in and custom templates
    const builtInEntries = Object.entries(promptTemplates).filter(([id]) => id.startsWith('builtin_'));
    const customEntries = Object.entries(promptTemplates).filter(([id]) => !id.startsWith('builtin_'));

    // Add Built-in group
    if (builtInEntries.length > 0) {
        const builtInGroup = document.createElement('optgroup');
        builtInGroup.label = "Built-in Templates";
        builtInEntries.sort(([, a], [, b]) => a.name.localeCompare(b.name)); // Sort by name
        builtInEntries.forEach(([id, template]) => {
            const option = document.createElement('option');
            option.value = id;
            option.textContent = template.name;
            option.dataset.type = 'builtin';
            builtInGroup.appendChild(option);
        });
        ui.promptTemplateSelect.appendChild(builtInGroup);
    }

    // Add Custom group
    if (customEntries.length > 0) {
        const customGroup = document.createElement('optgroup');
        customGroup.label = "My Templates";
        customEntries.sort(([, a], [, b]) => a.name.localeCompare(b.name)); // Sort by name
        customEntries.forEach(([id, template]) => {
            const option = document.createElement('option');
            option.value = id;
            option.textContent = template.name;
            option.dataset.type = 'custom';
            customGroup.appendChild(option);
        });
        ui.promptTemplateSelect.appendChild(customGroup);
    }

    // Restore previous selection if valid
    if (promptTemplates[currentSelectedValue]) {
        ui.promptTemplateSelect.value = currentSelectedValue;
    } else {
        ui.promptTemplateSelect.value = ""; // Default to "No Template"
    }
    // Trigger change handler manually to update UI based on selection
    handleTemplateSelectionChange();
}

/**
 * Handles changes in the template selector dropdown.
 * Updates the editor content and dynamic variable inputs.
 */
function handleTemplateSelectionChange() {
    if (!ui.promptTemplateSelect || !ui.promptTemplateEditor) return;

    const selectedId = ui.promptTemplateSelect.value;
    const { promptTemplates } = getState();
    const selectedTemplate = promptTemplates[selectedId];

    setState({ activePromptTemplateId: selectedId });

    if (selectedTemplate) {
        ui.promptTemplateEditor.value = selectedTemplate.content;
        renderDynamicVariableInputs(selectedTemplate.content);
    } else {
        // "No Template" selected
        ui.promptTemplateEditor.value = '';
        renderDynamicVariableInputs(''); // Clear dynamic inputs
    }

    // Enable/disable update/delete buttons based on selection type
    const isCustom = selectedId && !selectedId.startsWith('builtin_');
    if (ui.updatePromptTemplateBtn) ui.updatePromptTemplateBtn.disabled = !isCustom;
    if (ui.deletePromptTemplateBtn) ui.deletePromptTemplateBtn.disabled = !isCustom;
}

/**
* Handles user input in the template editor.
* If a built-in template is modified, it should reset the dropdown
* to prevent accidental "Update Selected" on a built-in.
*/
function handleEditorInput() {
    const { activePromptTemplateId } = getState();
    if (activePromptTemplateId && activePromptTemplateId.startsWith('builtin_')) {
        const currentEditorContent = ui.promptTemplateEditor.value;
        const originalContent = getState().promptTemplates[activePromptTemplateId]?.content;
        // If content differs, potentially indicate modification or deselect
        // For simplicity, we can just disable the "Update" button again if needed,
        // or reset the dropdown slightly more aggressively. Let's just ensure 'Update' remains disabled.
        if (ui.updatePromptTemplateBtn) ui.updatePromptTemplateBtn.disabled = true;
        // A small visual cue could be added here too if desired.
    }

    // Re-render variable inputs in case variables were added/removed manually
    if (ui.promptTemplateEditor) {
        renderDynamicVariableInputs(ui.promptTemplateEditor.value);
    }
}


// --- Dynamic Variable Input Handling ---

/**
 * Parses the template content to find all variable placeholders like {VAR_NAME}.
 * @param {string} templateContent - The content of the prompt template.
 * @returns {string[]} An array of unique variable names found (excluding CODE_OUTPUT and built-ins).
 */
function parseTemplateForVariables(templateContent) {
    if (!templateContent) return [];
    const regex = /{(\w+)}/g;
    const matches = new Set();
    let match;
    const ignoreVars = new Set(['CODE_OUTPUT', 'FILE_COUNT', 'TOTAL_LINES', 'TOTAL_TOKENS', 'DATE', 'TIME', 'MAIN_LANGUAGES', 'PROJECT_STRUCTURE_INDEX']);

    while ((match = regex.exec(templateContent)) !== null) {
        const varName = match[1];
        if (!ignoreVars.has(varName)) {
            matches.add(varName);
        }
    }
    return Array.from(matches);
}


/**
 * Updates the state when a dynamic variable input changes.
 * @param {Event} event - The input event.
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
    if (!ui.promptTemplateEditor) return;
    const content = ui.promptTemplateEditor.value.trim();
    if (!content) {
        alert("Template content cannot be empty.");
        return;
    }

    const name = prompt("Enter a name for this new prompt template:");
    if (!name || name.trim().length === 0) {
        console.warn("Template save cancelled: No name provided.");
        return;
    }
    const trimmedName = name.trim();
    const { promptTemplates, USER_PROMPT_TEMPLATE_PREFIX } = getState();

    // Generate a unique ID (e.g., using timestamp or random string)
    const newId = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const storageKey = USER_PROMPT_TEMPLATE_PREFIX + newId;

    // Check for duplicate names (optional but good practice)
    const nameExists = Object.values(promptTemplates).some(t => t.name === trimmedName);
    if (nameExists) {
        if (!confirm(`A template named "${trimmedName}" already exists. Save anyway with a unique ID?`)) {
            return;
        }
    }

    const newTemplateData = { name: trimmedName, content: content };

    try {
        localStorage.setItem(storageKey, JSON.stringify(newTemplateData));
        // Update state and UI
        const updatedTemplates = { ...promptTemplates, [newId]: newTemplateData };
        setState({ promptTemplates: updatedTemplates, activePromptTemplateId: newId }); // Select the new template
        populateTemplateSelector(); // Repopulate to show the new template
        showTemporaryFeedback(ui.savePromptTemplateBtn, 'Saved!', 1500);
        // Manually trigger selection change handler to update buttons etc.
        handleTemplateSelectionChange();
    } catch (error) {
        console.error("Error saving new prompt template:", error);
        alert("Could not save template. Storage might be full or unavailable.");
    }
}

/**
 * Handles updating the currently selected custom template.
 */
function handleUpdateTemplate() {
    const { activePromptTemplateId, promptTemplates, USER_PROMPT_TEMPLATE_PREFIX } = getState();
    if (!activePromptTemplateId || activePromptTemplateId.startsWith('builtin_') || !promptTemplates[activePromptTemplateId]) {
        console.warn("Cannot update: No valid custom template selected.");
        return;
    }
    if (!ui.promptTemplateEditor) return;

    const content = ui.promptTemplateEditor.value.trim();
    if (!content) {
        alert("Template content cannot be empty.");
        return;
    }

    const templateToUpdate = promptTemplates[activePromptTemplateId];
    const updatedTemplateData = { ...templateToUpdate, content: content }; // Keep original name
    const storageKey = USER_PROMPT_TEMPLATE_PREFIX + activePromptTemplateId;

    try {
        localStorage.setItem(storageKey, JSON.stringify(updatedTemplateData));
        // Update state
        const updatedTemplates = { ...promptTemplates, [activePromptTemplateId]: updatedTemplateData };
        setState({ promptTemplates: updatedTemplates });
        // No need to repopulate selector, just show feedback
        showTemporaryFeedback(ui.updatePromptTemplateBtn, 'Updated!', 1500);
    } catch (error) {
        console.error("Error updating prompt template:", error);
        alert("Could not update template. Storage might be full or unavailable.");
    }
}

/**
 * Handles deleting the currently selected custom template.
 */
function handleDeleteTemplate() {
    const { activePromptTemplateId, promptTemplates, USER_PROMPT_TEMPLATE_PREFIX } = getState();
    if (!activePromptTemplateId || activePromptTemplateId.startsWith('builtin_') || !promptTemplates[activePromptTemplateId]) {
        console.warn("Cannot delete: No valid custom template selected.");
        return;
    }

    const templateToDelete = promptTemplates[activePromptTemplateId];
    if (confirm(`Are you sure you want to delete the template "${templateToDelete.name}"?`)) {
        const storageKey = USER_PROMPT_TEMPLATE_PREFIX + activePromptTemplateId;
        try {
            localStorage.removeItem(storageKey);
            // Update state and UI
            const updatedTemplates = { ...promptTemplates };
            delete updatedTemplates[activePromptTemplateId];
            setState({ promptTemplates: updatedTemplates, activePromptTemplateId: '' }); // Deselect
            populateTemplateSelector(); // Repopulate selector
            showTemporaryFeedback(ui.deletePromptTemplateBtn, 'Deleted!', 1500);
            // Manually trigger selection change handler
            handleTemplateSelectionChange();
        } catch (error) {
            console.error("Error deleting prompt template:", error);
            alert("Could not delete template.");
        }
    }
}


// --- Output Generation ---

/**
 * Applies the active template and variables to the generated code output.
 * @param {string} codeOutput - The raw code context generated by formatRepoContents.
 * @returns {Promise<string>} The final string to be displayed/copied, after templating.
 */
export async function getFinalPromptOutput(codeOutput) {
    const { activePromptTemplateId, promptTemplates, promptTemplateVariables } = getState();
    const template = promptTemplates[activePromptTemplateId];

    if (!activePromptTemplateId || !template) {
        console.log("[PromptStudio] No active template. Returning raw code output.");
        return codeOutput; // No active template, return raw code
    }

    let processedContent = template.content;
    console.log("[PromptStudio] Applying template:", activePromptTemplateId);
    // console.log("[PromptStudio] Raw codeOutput length:", codeOutput?.length); // Uncomment for deep debug
    // console.log("[PromptStudio] Initial template content:", template.content); // Uncomment for deep debug


    // --- Inject Code Output ---
    const codeOutputPlaceholder = '{CODE_OUTPUT}';
    if (processedContent.includes(codeOutputPlaceholder)) {
        // Use replaceAll for safety in case placeholder appears multiple times
        processedContent = processedContent.replaceAll(codeOutputPlaceholder, codeOutput || '');
        console.log("[PromptStudio] Replaced {CODE_OUTPUT}");
    } else {
        console.warn("[PromptStudio] {CODE_OUTPUT} placeholder not found in the selected template!");
    }

    // --- Inject Automatic Variables ---
    const { latestProcessedContents } = getState();
    const fileCount = latestProcessedContents.length;
    // Calculate lines based on the *raw* code output, not the potentially modified template
    const totalLines = (codeOutput || '').split('\n').length;
    const mainLanguages = getMainLanguages(latestProcessedContents);

    // Replace automatic vars using replaceAll for safety
    processedContent = processedContent.replaceAll('{FILE_COUNT}', fileCount.toString());
    processedContent = processedContent.replaceAll('{TOTAL_LINES}', totalLines.toLocaleString());
    processedContent = processedContent.replaceAll('{DATE}', new Date().toLocaleDateString());
    processedContent = processedContent.replaceAll('{TIME}', new Date().toLocaleTimeString());
    processedContent = processedContent.replaceAll('{MAIN_LANGUAGES}', mainLanguages);
    // Add {TOTAL_TOKENS} if needed - calculate from finalOutputText *later* if required in template
    // Add {PROJECT_STRUCTURE_INDEX} if index generation logic is accessible here

    // --- Inject User-Defined Variables ---
    console.log("[PromptStudio] User Variables to inject:", promptTemplateVariables);
    for (const [varName, varValue] of Object.entries(promptTemplateVariables)) {
        const placeholder = `{${varName}}`;
        // Use regex for global replace ONLY for user variables
        const placeholderRegex = new RegExp(`\\{${varName}\\}`, 'g'); // Simplified regex, assumes varName is safe
        if (processedContent.match(placeholderRegex)) {
            processedContent = processedContent.replace(placeholderRegex, varValue || '');
            console.log(`[PromptStudio] Replaced {${varName}}`);
        }
    }

    // --- Final Check Removed ---
    // The targeted replacements above should handle intended variables.
    // Removing the generic check below to avoid false positives from comments/jsdoc etc.
    /*
    const finalUnresolvedMatches = processedContent.match(/\{([A-Z_]+?)\}/g); // Match {USER_VAR_STYLE}
    if (finalUnresolvedMatches) {
        const knownAutoVars = ['{FILE_COUNT}','{TOTAL_LINES}','{DATE}','{TIME}','{MAIN_LANGUAGES}'];
        const actualUnresolved = finalUnresolvedMatches.filter(m => !knownAutoVars.includes(m) && m !== '{CODE_OUTPUT}');
        if(actualUnresolved.length > 0) {
            console.warn("[PromptStudio] Found potentially unreplaced user variable placeholders:", actualUnresolved);
        }
    }
    */

    // console.log("[PromptStudio] Final processed content:", processedContent); // Uncomment for deep debug
    return processedContent;
}

/**
 * Helper function to determine the main languages from processed files.
 * @param {Array} processedFilesData - Array of file data objects.
 * @returns {string} Comma-separated list of top languages.
 */
function getMainLanguages(processedFilesData) {
    if (!processedFilesData || processedFilesData.length === 0) return 'N/A';
    const langCounts = processedFilesData.reduce((acc, file) => {
        const lang = file.languageHint || 'other';
        acc[lang] = (acc[lang] || 0) + 1;
        return acc;
    }, {});

    const sortedLangs = Object.entries(langCounts)
        .filter(([lang]) => lang !== 'other')
        .sort(([, countA], [, countB]) => countB - countA);

    return sortedLangs.slice(0, 3).map(([lang]) => lang).join(', ') || 'N/A';
}

// --- Variable Reference Toggle ---

/**
 * Handles toggling the visibility of the variable reference section.
 */
function handleToggleVariableReference() {
    if (!ui.variableReferenceContent || !ui.toggleVariableReferenceBtn) return;

    const isHidden = ui.variableReferenceContent.classList.toggle('hidden');
    ui.toggleVariableReferenceBtn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
    const icon = ui.toggleVariableReferenceBtn.querySelector('i[data-lucide]');
    if (icon) {
        icon.setAttribute('data-lucide', isHidden ? 'chevron-down' : 'chevron-up');
        if (typeof lucide !== 'undefined') {
            try { lucide.createIcons({ nodes: [icon] }); } catch (e) { console.error("Lucide error toggling reference icon:", e); }
        }
    }
}


// --- Refined renderDynamicVariableInputs ---

/**
 * Renders input fields for variables found in the current template,
 * using more descriptive labels/placeholders for common variables.
 * @param {string} templateContent - The content of the prompt template.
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
    // Add some styling to the heading for better separation
    heading.className = 'text-xs font-semibold text-[--text-secondary] uppercase tracking-wider mb-3';
    ui.promptVariableInputsDiv.appendChild(heading);

    // Define descriptive hints for common variables
    const commonVarHints = {
        USER_QUESTION: "Your specific question about the code",
        FOCUS_AREA: "e.g., 'auth logic', 'database queries'",
        TASK_DESCRIPTION: "Describe the overall task for the LLM",
        OUTPUT_FORMAT_REQUEST: "e.g., 'Provide answer in Markdown list'",
    };

    variables.sort().forEach(varName => {
        const groupDiv = document.createElement('div');
        groupDiv.className = 'dynamic-input-group mb-3'; // Existing margin is fine

        const label = document.createElement('label');
        label.htmlFor = `prompt-var-${varName}`;
        label.className = 'config-label block text-sm font-medium text-[--text-primary] mb-1'; // Slightly more prominent label
        label.textContent = `${varName.replace(/_/g, ' ')}:`;
        groupDiv.appendChild(label);

        // Determine input type: Use textarea for specific variables
        const useTextarea = ['USER_QUESTION', 'TASK_DESCRIPTION', 'FOCUS_AREA'].includes(varName);
        const inputElement = document.createElement(useTextarea ? 'textarea' : 'input');

        inputElement.id = `prompt-var-${varName}`;
        // Apply base class and conditional textarea class
        inputElement.className = `apex-input w-full ${useTextarea ? 'apex-textarea' : ''}`;
        inputElement.dataset.variableName = varName;
        inputElement.value = currentValues[varName] || ''; // Restore previous value
        inputElement.placeholder = commonVarHints[varName] || `Value for {${varName}}`;

        if (useTextarea) {
            inputElement.rows = 3; // Sensible default row count for textarea
            inputElement.style.minHeight = '60px'; // Ensure minimum height
        } else {
            inputElement.type = 'text'; // Explicitly set type for input
        }

        inputElement.addEventListener('input', handleVariableInputChange);

        groupDiv.appendChild(inputElement);
        ui.promptVariableInputsDiv.appendChild(groupDiv);
    });

    showElement(ui.promptVariableInputsDiv);
}