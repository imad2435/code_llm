// File: code_llm/js/core/textGeneration.js - FINAL with Metadata Injection

import * as ui from '../uiElements.js';
import { displayError, setButtonDisabledState, setGenerateButtonState, hideElement, showElement } from '../ui/helpers.js';
import { fetchFileContents } from './fileProcessing.js';
import { getSelectedFiles } from '../ui/treeView.js';
import { getLanguageHint, formatBytes } from '../utils.js';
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
        // Existing options
        includeIndex = true, addLineNumbers = false, wrapCodeBlocks = false, skipBinaryContent = false,
        fileSeparator = '//--- File: {path} ---//', includeSizeMetadata = false,
        indexBranch = '├── ', indexEnd = '└── ', indexPipe = '│   ', indexSpace = '    ',
        // NEW Metadata Options
        injectLineCount = false,
        injectTokenCount = false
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
                if (!part) return; // Skip empty parts (e.g., leading slash)
                const isLastPart = i === parts.length - 1;
                if (!currentLevel[part]) {
                    currentLevel[part] = isLastPart ? null : {}; // null marks a file/endpoint
                } else if (currentLevel[part] === null && !isLastPart) {
                    // If a file exists where a directory should be according to a longer path, overwrite? Log warning?
                    // Current behavior: treat as directory for structure if longer path needs it.
                    currentLevel[part] = {};
                }
                // Navigate deeper only if it's an object (directory)
                if (typeof currentLevel[part] === 'object' && currentLevel[part] !== null) {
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
                const connector = isLastItem ? indexEnd : indexBranch;
                const linePrefix = level > 0 ? prefix + connector : (name ? connector : ''); // Handle root differently if needed
                const childPrefix = level > 0 ? prefix + (isLastItem ? indexSpace : indexPipe) : (name ? indexSpace : '');
                if (name) result += `${linePrefix}${name}\n`; // Avoid printing empty root name if structure starts there
                if (subNode !== null) result += buildIndexString(subNode, childPrefix, level + 1);
            });
            return result;
        }
        indexText = buildIndexString(tree).trimEnd();
        if (!indexText && processedContents.length > 0) {
            // Fallback if tree building fails but we have files
            indexText = processedContents.map(c => c.path).join('\n');
        } else if (!indexText) {
            indexText = "(No files selected or structure could not be determined)";
        }
        indexText = `Selected Files Directory Structure:\n\n${indexText}\n`;
    }

    // 2. Process Each File Content
    processedContents.forEach((item) => {
        // Skip if marked as index-only
        if (item?.indexOnly) {
            return;
        }

        // Ensure basic structure is present
        if (!item?.path || typeof item.text !== 'string') {
            console.warn("Skipping invalid item during formatting:", item);
            return;
        }

        const isSkippedOrError = item.isBinary || item.isError; // Use flags from fileProcessing

        // Optionally skip binary/error content entirely from output
        if (skipBinaryContent && isSkippedOrError) {
            console.log(`Skipping content output for: ${item.path} (isBinary: ${item.isBinary}, isError: ${item.isError})`);
            return; // Don't include this file's content section
        }

        // --- START Metadata Injection ---
        let metadataComments = '';
        // Calculate and add metadata only for actual file content (not skipped/errors)
        if (!isSkippedOrError) {
            if (injectLineCount) {
                // Robust line count: handles empty strings, counts last line if not newline terminated
                const lineCount = item.text === '' ? 0 : (item.text.match(/\n/g) || []).length + 1;
                metadataComments += `<!-- Lines: ${lineCount} -->\n`;
            }
            if (injectTokenCount) {
                try {
                    if (typeof GPTTokenizer_o200k_base !== 'undefined') {
                        const { encode } = GPTTokenizer_o200k_base;
                        // Encode the actual text content
                        const tokenCount = encode(item.text).length;
                        metadataComments += `<!-- Tokens (o200k): ${tokenCount} -->\n`;
                    } else {
                        metadataComments += `<!-- Tokens (o200k): Error - Tokenizer not loaded -->\n`;
                        console.warn("Tokenizer not loaded, cannot inject token count for:", item.path);
                    }
                } catch (tokenError) {
                    metadataComments += `<!-- Tokens (o200k): Error - ${tokenError.message} -->\n`;
                    console.error(`Tokenization error for ${item.path}:`, tokenError);
                }
            }
        }
        // Remove trailing newline from metadata if it exists
        metadataComments = metadataComments.trimEnd();
        // --- END Metadata Injection ---

        // Format the separator line (including optional size placeholder)
        let currentSeparator = fileSeparator.replace('{path}', item.path);
        if (includeSizeMetadata) { // This controls the {size} placeholder
            const sizeFormatted = formatBytes(item.size);
            if (currentSeparator.includes('{size}')) {
                currentSeparator = currentSeparator.replace('{size}', sizeFormatted);
            } else { // Append if placeholder missing but option checked
                const suffix = " ---//"; // Assuming original format
                if (currentSeparator.endsWith(suffix)) {
                    currentSeparator = currentSeparator.slice(0, -suffix.length) + ` (Size: ${sizeFormatted})` + suffix;
                } else {
                    currentSeparator += ` (Size: ${sizeFormatted})`;
                }
            }
        }

        // Prepend metadata comments (with a newline if comments exist) before the separator
        outputText += `\n\n${metadataComments ? metadataComments + '\n' : ''}${currentSeparator}\n`;

        // Format the actual file content
        let fileContent = item.text;
        if (addLineNumbers && !isSkippedOrError) { // Don't add line numbers to error/skipped messages
            fileContent = addLineNumbersToText(fileContent);
        }

        // Wrap content in code blocks if required
        if (wrapCodeBlocks) {
            const langHint = isSkippedOrError ? '' : getLanguageHint(item.path);
            // Ensure content ends with a newline before the closing backticks for clarity
            const trimmedContent = fileContent.trimEnd();
            outputText += `\n\`\`\`${langHint}\n${trimmedContent}\n\`\`\`\n`;
        } else {
            outputText += `\n${fileContent.trimEnd()}\n`;
        }
    });

    // 3. Combine Index and Content
    const finalFormattedText = includeIndex ? `${indexText}\n${outputText}` : outputText.trimStart();

    // 4. Calculate TOTAL token count for the final output (for UI display)
    try {
        if (typeof GPTTokenizer_o200k_base !== 'undefined') {
            const { encode } = GPTTokenizer_o200k_base;
            const totalTokensCount = encode(finalFormattedText).length;
            tokenCountUpdater(totalTokensCount); // Update UI with TOTAL count
        } else {
            console.warn("GPTTokenizer_o200k_base not found for final count.");
            tokenCountUpdater(undefined);
        }
    } catch (error) {
        console.error("Error using tokenizer for final count:", error);
        tokenCountUpdater(null);
    }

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
            setGenerateButtonState(false);
            hideLoading();
            return;
        }

        // Read ALL options, including new ones from the UI elements
        const options = {
            // General
            includeIndex: ui.includeIndexCheckbox?.checked ?? true,
            addLineNumbers: ui.addLineNumbersCheckbox?.checked ?? false,
            wrapCodeBlocks: ui.wrapCodeBlocksCheckbox?.checked ?? true,
            skipBinaryContent: ui.skipBinaryContentCheckbox?.checked ?? false,
            // Metadata Injection
            injectLineCount: ui.injectLineCountCheckbox?.checked ?? false,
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
        await new Promise(resolve => setTimeout(resolve, 50)); // Allow UI update

        // Fetch contents - Ensure fetchFileContents adds 'isBinary' and 'isError' flags
        const fileContents = await fetchFileContents(selectedFilesData);

        // Combine fetched content with selection flags (like indexOnly)
        const contentsWithFlags = fileContents.map(content => {
            const matchingSelection = selectedFilesData.find(sel => sel.path === content.path);
            return {
                ...content, // includes path, text, size, isBinary, isError from fetchFileContents
                indexOnly: matchingSelection ? matchingSelection.indexOnly : false
            };
        });

        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 50)); // Allow UI update

        // Format the content using the collected options and update the total token count UI
        const formattedText = formatRepoContents(contentsWithFlags, options, updateTokenCountUI);

        // Display the final output
        if (ui.outputText) ui.outputText.value = formattedText;

        // Update other UI elements based on the final text
        updateCharLineCountUI(formattedText);
        checkTokenLimit(); // Check against the total token count and limit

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