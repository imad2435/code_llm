// File: code_llm/js/core/textGeneration.js - FINAL with New Metadata Injection

import * as ui from '../uiElements.js';
import { displayError, setButtonDisabledState, setGenerateButtonState, hideElement, showElement } from '../ui/helpers.js';
import { fetchFileContents } from './fileProcessing.js';
import { getSelectedFiles } from '../ui/treeView.js';
import { getLanguageHint, formatBytes } from '../utils.js'; // getLanguageHint is used here
import { showLoading, updateLoadingMessage, hideLoading } from '../ui/loading.js';


/**
 * Adds line numbers to each line of the given text.
 * @param {string} text - The input text.
 * @returns {string} Text with line numbers prepended.
 */
function addLineNumbersToText(text) {
    if (typeof text !== 'string' || text === '') return text;
    const lines = text.split('\n');
    const maxLineNum = lines.length;
    const padding = String(maxLineNum).length;
    return lines.map((line, index) => `${String(index + 1).padStart(padding, ' ')}: ${line}`).join('\n');
}

/**
 * Formats the repository contents into a single string with optional metadata and formatting.
 * @param {Array<object>} contents - Array of file content objects ({ path, text, size, isBinary, isError, indexOnly }).
 * @param {object} options - Formatting options from the UI.
 * @param {Function} tokenCountUpdater - Callback to update the total token count UI.
 * @returns {string} The formatted text output.
 */
function formatRepoContents(contents, options, tokenCountUpdater = () => { }) {
    let outputText = '';
    let indexText = '';
    const {
        // General options
        includeIndex = true, addLineNumbers = false, wrapCodeBlocks = false, skipBinaryContent = false,
        // Metadata options
        injectLanguageHint = false, injectLineCount = false, injectCharCount = false, injectTokenCount = false,
        // Separator options
        fileSeparator = '//--- File: {path} ---//', includeSizeMetadata = false,
        // Index options
        indexBranch = '├── ', indexEnd = '└── ', indexPipe = '│   ', indexSpace = '    ',
    } = options || {}; // Ensure options exists

    let processedContents = Array.isArray(contents) ? contents.sort((a, b) => (a?.path || '').localeCompare(b?.path || '')) : [];

    // 1. Build Directory Index (if enabled)
    if (includeIndex) {
        const tree = {};
        processedContents.forEach(item => {
            if (!item?.path) return;
            const parts = item.path.split('/');
            let currentLevel = tree;
            parts.forEach((part, i) => {
                if (!part) return;
                const isLastPart = i === parts.length - 1;
                if (!currentLevel[part]) { currentLevel[part] = isLastPart ? null : {}; }
                else if (currentLevel[part] === null && !isLastPart) { currentLevel[part] = {}; }
                if (typeof currentLevel[part] === 'object' && currentLevel[part] !== null) { currentLevel = currentLevel[part]; }
            });
        });
        function buildIndexString(node, prefix = '', level = 0) { /* ... */ let result = ''; const entries = Object.entries(node).sort(([nameA, subNodeA], [nameB, subNodeB]) => { const isDirA = subNodeA !== null; const isDirB = subNodeB !== null; if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1; return nameA.localeCompare(nameB); }); entries.forEach(([name, subNode], idx) => { const isLastItem = idx === entries.length - 1; const connector = isLastItem ? indexEnd : indexBranch; const linePrefix = level > 0 ? prefix + connector : (name ? connector : ''); const childPrefix = level > 0 ? prefix + (isLastItem ? indexSpace : indexPipe) : (name ? indexSpace : ''); if (name) result += `${linePrefix}${name}\n`; if (subNode !== null) result += buildIndexString(subNode, childPrefix, level + 1); }); return result; }
        indexText = buildIndexString(tree).trimEnd();
        if (!indexText && processedContents.length > 0) { indexText = processedContents.map(c => c.path).join('\n'); }
        else if (!indexText) { indexText = "(No files selected or structure could not be determined)"; }
        indexText = `Selected Files Directory Structure:\n\n${indexText}\n`;
    }

    // 2. Process Each File Content
    processedContents.forEach((item) => {
        if (item?.indexOnly) return;
        if (!item?.path || typeof item.text !== 'string') { console.warn("Skipping invalid item during formatting:", item); return; }

        const isSkippedOrError = item.isBinary || item.isError;

        if (skipBinaryContent && isSkippedOrError) {
            console.log(`Skipping content output for: ${item.path} (isBinary: ${item.isBinary}, isError: ${item.isError})`);
            return;
        }

        // --- START Metadata Injection ---
        let metadataComments = '';
        if (!isSkippedOrError) {
            if (injectLanguageHint) {
                const lang = getLanguageHint(item.path);
                metadataComments += `<!-- Language: ${lang || 'unknown'} -->\n`;
            }
            if (injectLineCount) {
                const lineCount = item.text === '' ? 0 : (item.text.match(/\n/g) || []).length + 1;
                metadataComments += `<!-- Lines: ${lineCount} -->\n`;
            }
            if (injectCharCount) {
                metadataComments += `<!-- Chars: ${item.text.length} -->\n`;
            }
            if (injectTokenCount) {
                try {
                    if (typeof GPTTokenizer_o200k_base !== 'undefined') {
                        const tokenCount = GPTTokenizer_o200k_base.encode(item.text).length;
                        metadataComments += `<!-- Tokens (o200k): ${tokenCount} -->\n`;
                    } else { metadataComments += `<!-- Tokens (o200k): Error - Tokenizer not loaded -->\n`; }
                } catch (tokenError) { metadataComments += `<!-- Tokens (o200k): Error - ${tokenError.message} -->\n`; }
            }
        }
        metadataComments = metadataComments.trimEnd();
        // --- END Metadata Injection ---

        // Format Separator
        let currentSeparator = fileSeparator.replace('{path}', item.path);
        if (includeSizeMetadata) {
            const sizeFormatted = formatBytes(item.size);
            if (currentSeparator.includes('{size}')) { currentSeparator = currentSeparator.replace('{size}', sizeFormatted); }
            else { const suffix = " ---//"; if (currentSeparator.endsWith(suffix)) { currentSeparator = currentSeparator.slice(0, -suffix.length) + ` (Size: ${sizeFormatted})` + suffix; } else { currentSeparator += ` (Size: ${sizeFormatted})`; } }
        }

        // Prepend metadata comments
        outputText += `\n\n${metadataComments ? metadataComments + '\n' : ''}${currentSeparator}\n`;

        // Format Content
        let fileContent = item.text;
        if (addLineNumbers && !isSkippedOrError) { fileContent = addLineNumbersToText(fileContent); }

        // Wrap Content
        if (wrapCodeBlocks) {
            const langHint = isSkippedOrError ? '' : getLanguageHint(item.path);
            const trimmedContent = fileContent.trimEnd();
            outputText += `\n\`\`\`${langHint}\n${trimmedContent}\n\`\`\`\n`;
        } else {
            outputText += `\n${fileContent.trimEnd()}\n`;
        }
    });

    // 3. Combine Index and Content
    const finalFormattedText = includeIndex ? `${indexText}\n${outputText}` : outputText.trimStart();

    // 4. Calculate TOTAL token count
    try {
        if (typeof GPTTokenizer_o200k_base !== 'undefined') {
            tokenCountUpdater(GPTTokenizer_o200k_base.encode(finalFormattedText).length);
        } else { tokenCountUpdater(undefined); }
    } catch (error) { tokenCountUpdater(null); }

    return finalFormattedText;
}


/**
 * Main function to handle the text generation process.
 */
export async function handleGenerateText() {
    ui.outputText.value = 'Generating output...';
    resetCountsAndWarning();
    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
    setGenerateButtonState(true);
    showLoading("Starting generation...");

    try {
        const selectedFilesData = getSelectedFiles(); // Gets { path, urlType, url, size, indexOnly }
        if (selectedFilesData.length === 0) {
            displayError('No files selected.');
            setGenerateButtonState(false); hideLoading(); return;
        }

        // Read ALL options from UI Elements
        const options = {
            // General
            includeIndex: ui.includeIndexCheckbox?.checked ?? true,
            addLineNumbers: ui.addLineNumbersCheckbox?.checked ?? false,
            wrapCodeBlocks: ui.wrapCodeBlocksCheckbox?.checked ?? true,
            skipBinaryContent: ui.skipBinaryContentCheckbox?.checked ?? false,
            // Metadata Injection
            injectLanguageHint: ui.injectLanguageHintCheckbox?.checked ?? false,
            injectLineCount: ui.injectLineCountCheckbox?.checked ?? false,
            injectCharCount: ui.injectCharCountCheckbox?.checked ?? false,
            injectTokenCount: ui.injectTokenCountCheckbox?.checked ?? false,
            // Separator
            fileSeparator: ui.fileSeparatorInput?.value ?? "//--- File: {path} ---//",
            includeSizeMetadata: ui.includeSizeMetadataCheckbox?.checked ?? false,
            // Index Chars
            indexBranch: ui.indexBranchInput?.value ?? "├── ",
            indexEnd: ui.indexEndInput?.value ?? "└── ",
            indexPipe: ui.indexPipeInput?.value ?? "│   ",
            indexSpace: ui.indexSpaceInput?.value ?? "    ",
        };

        updateLoadingMessage(`Fetching content for ${selectedFilesData.length} file(s)...`);
        await new Promise(resolve => setTimeout(resolve, 50));
        // Ensure fetchFileContents adds 'isBinary' and 'isError' flags
        const fileContents = await fetchFileContents(selectedFilesData);

        // Combine fetched content with selection flags
        const contentsWithFlags = fileContents.map(content => {
            const matchingSelection = selectedFilesData.find(sel => sel.path === content.path);
            return { ...content, indexOnly: matchingSelection ? matchingSelection.indexOnly : false };
        });

        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 50));

        // Format the content
        const formattedText = formatRepoContents(contentsWithFlags, options, updateTokenCountUI);

        // Display the final output
        if (ui.outputText) ui.outputText.value = formattedText;

        // Update other UI elements
        updateCharLineCountUI(formattedText);
        checkTokenLimit();

        // Enable/disable copy/download buttons
        if (formattedText && !ui.outputText?.value?.startsWith("❌ Error:")) {
            setButtonDisabledState(ui.copyButton, false);
            setButtonDisabledState(ui.downloadButton, false);
        } else {
            setButtonDisabledState(ui.copyButton, true);
            setButtonDisabledState(ui.downloadButton, true);
        }
    } catch (error) {
        console.error("Error generating text file:", error);
        displayError("Error during generation.", error);
    } finally {
        setGenerateButtonState(false); // Reset generate button state
        hideLoading(); // Hide loading indicator
    }
}

// --- Helper Functions for UI Updates ---

/**
 * Updates the token count display in the UI.
 * @param {number | null | undefined} count - The token count, or null/undefined if unavailable.
 */
function updateTokenCountUI(count) {
    if (!ui.tokenCountDiv) return;
    if (count === null) { ui.tokenCountDiv.innerHTML = 'Tokens: N/A (Tokenizer Error)'; }
    else if (count === undefined) { ui.tokenCountDiv.innerHTML = 'Tokens: N/A (Tokenizer Missing)'; }
    else {
        ui.tokenCountDiv.innerHTML = `Tokens: ${count.toLocaleString()} <a href="https://github.com/niieani/gpt-tokenizer" target="_blank" class="text-blue-500 hover:text-blue-700 underline text-xs">(o200k)</a>`;
        ui.tokenCountDiv.dataset.count = count.toString(); // Store count in dataset
    }
    checkTokenLimit(); // Re-check limit whenever count updates
}

/**
 * Updates the line and character count display in the UI.
 * @param {string} text - The text to count lines and characters from.
 */
function updateCharLineCountUI(text) {
    if (!text) text = ''; // Ensure text is a string
    const lineCount = text === '' ? 0 : (text.match(/\n/g) || []).length + 1;
    const charCount = text.length;
    if (ui.lineCountDiv) ui.lineCountDiv.textContent = `Lines: ${lineCount.toLocaleString()}`;
    if (ui.charCountDiv) ui.charCountDiv.textContent = `Chars: ${charCount.toLocaleString()}`;
}

/**
 * Checks if the current token count exceeds the user-defined limit and updates the warning display.
 */
export function checkTokenLimit() {
    const limitInput = ui.tokenLimitInput;
    const warningDiv = ui.tokenLimitWarningDiv;
    if (!limitInput || !warningDiv) return; // Check elements exist

    const limit = limitInput.value ? parseInt(limitInput.value, 10) : 0;
    const currentTokens = ui.tokenCountDiv?.dataset?.count ? parseInt(ui.tokenCountDiv.dataset.count, 10) : 0;

    if (!isNaN(limit) && limit > 0 && !isNaN(currentTokens) && currentTokens > 0 && currentTokens > limit) {
        warningDiv.textContent = `⚠️ Limit Exceeded (${limit.toLocaleString()})`;
        showElement(warningDiv); // Assumes showElement handles visibility correctly
    } else {
        hideElement(warningDiv); // Assumes hideElement handles visibility correctly
    }
}

/**
 * Resets the token, line, character count displays and hides the token limit warning.
 */
export function resetCountsAndWarning() {
    if (ui.tokenCountDiv) { ui.tokenCountDiv.textContent = 'Tokens: --'; ui.tokenCountDiv.dataset.count = '0'; }
    if (ui.lineCountDiv) ui.lineCountDiv.textContent = 'Lines: --';
    if (ui.charCountDiv) ui.charCountDiv.textContent = 'Chars: --';
    if (ui.tokenLimitWarningDiv) { hideElement(ui.tokenLimitWarningDiv); ui.tokenLimitWarningDiv.textContent = ''; }
}