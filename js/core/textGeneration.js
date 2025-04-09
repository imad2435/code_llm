// File: js/core/textGeneration.js (Full File Content)

import * as ui from '../uiElements.js';
import { displayError, setButtonDisabledState, setGenerateButtonState, hideElement, showElement } from '../ui/helpers.js';
import { fetchFileContents } from './fileProcessing.js';
import { getSelectedFiles } from '../ui/treeView.js';
import { getLanguageHint, formatBytes } from '../utils.js';
import { showLoading, updateLoadingMessage, hideLoading } from '../ui/loading.js';
import { getState } from '../state.js'; // Import getState

/**
 * Adds line numbers to each line of the given text.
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
 */
function formatRepoContents(contents, options, tokenCountUpdater = () => { }) {
    let outputText = '';
    let indexText = '';
    const {
        includeIndex = true, addLineNumbers = false, wrapCodeBlocks = false, skipBinaryContent = false,
        injectLanguageHint = false, injectLineCount = false, injectCharCount = false, injectTokenCount = false,
        metadataStyle = 'code',
        fileSeparator = '//--- File: {path} ---//', includeSizeMetadata = false,
        indexBranch = '├── ', indexEnd = '└── ', indexPipe = '│   ', indexSpace = '    ',
    } = options || {};

    let processedContents = Array.isArray(contents) ? contents.sort((a, b) => (a?.path || '').localeCompare(b?.path || '')) : [];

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
                const linePrefix = level > 0 ? prefix + connector : (name ? connector : '');
                const childPrefix = level > 0 ? prefix + (isLastItem ? indexSpace : indexPipe) : (name ? indexSpace : '');
                if (name) result += `${linePrefix}${name}\n`;
                if (subNode !== null) result += buildIndexString(subNode, childPrefix, level + 1);
            });
            return result;
        }
        indexText = buildIndexString(tree).trimEnd();
        if (!indexText && processedContents.length > 0) { indexText = processedContents.map(c => c.path).join('\n'); }
        else if (!indexText) { indexText = "(No files selected or structure could not be determined)"; }
        indexText = `Selected Files Directory Structure:\n\n${indexText}\n`;
    }

    processedContents.forEach((item) => {
        if (item?.indexOnly) return;
        if (!item?.path || typeof item.text !== 'string') { console.warn("Skipping invalid item during formatting:", item); return; }

        const isSkippedOrError = item.isBinary || item.isError;

        if (skipBinaryContent && isSkippedOrError) {
            return;
        }

        let metadataParts = [];
        let metadataComments = '';

        if (!isSkippedOrError) {
            if (injectLanguageHint) {
                const lang = getLanguageHint(item.path);
                metadataParts.push(`Language: ${lang || 'unknown'}`);
            }
            if (injectLineCount) {
                const lineCount = item.text === '' ? 0 : (item.text.match(/\n/g) || []).length + 1;
                metadataParts.push(`Lines: ${lineCount}`);
            }
            if (injectCharCount) {
                metadataParts.push(`Chars: ${item.text.length}`);
            }
            if (injectTokenCount) {
                let tokenStr = 'Tokens (o200k): N/A';
                try {
                    if (typeof GPTTokenizer_o200k_base !== 'undefined') {
                        const tokenCount = GPTTokenizer_o200k_base.encode(item.text).length;
                        tokenStr = `Tokens (o200k): ${tokenCount}`;
                    } else { tokenStr = `Tokens (o200k): Error-Tokenizer`; }
                } catch (tokenError) { tokenStr = `Tokens (o200k): Error`; }
                metadataParts.push(tokenStr);
            }
        }

        if (metadataParts.length > 0) {
            const joinedMetadata = metadataParts.join(' | ');
            switch (metadataStyle) {
                case 'html': metadataComments = `<!-- ${joinedMetadata} -->`; break;
                case 'hash': metadataComments = `# ${joinedMetadata}`; break;
                case 'code': default: metadataComments = `// ${joinedMetadata}`; break;
            }
        }

        let currentSeparator = fileSeparator.replace('{path}', item.path);
        if (includeSizeMetadata) {
            const sizeFormatted = formatBytes(item.size);
            if (currentSeparator.includes('{size}')) { currentSeparator = currentSeparator.replace('{size}', sizeFormatted); }
            else { const suffix = " ---//"; if (currentSeparator.endsWith(suffix)) { currentSeparator = currentSeparator.slice(0, -suffix.length) + ` (Size: ${sizeFormatted})` + suffix; } else { currentSeparator += ` (Size: ${sizeFormatted})`; } }
        }

        outputText += `\n\n${metadataComments ? metadataComments + '\n' : ''}${currentSeparator}\n`;

        let fileContent = item.text;
        if (addLineNumbers && !isSkippedOrError) { fileContent = addLineNumbersToText(fileContent); }

        if (wrapCodeBlocks) {
            const langHint = isSkippedOrError ? '' : getLanguageHint(item.path);
            const trimmedContent = fileContent.trimEnd();
            outputText += `\n\`\`\`${langHint}\n${trimmedContent}\n\`\`\`\n`;
        } else {
            outputText += `\n${fileContent.trimEnd()}\n`;
        }
    });

    const finalFormattedText = includeIndex ? `${indexText}\n${outputText}` : outputText.trimStart();

    try {
        if (typeof GPTTokenizer_o200k_base !== 'undefined') {
            const { encode } = GPTTokenizer_o200k_base;
            const totalTokensCount = encode(finalFormattedText).length;
            tokenCountUpdater(totalTokensCount);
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
    const editor = getState().monacoEditorInstance; // Get editor instance from state
    if (editor) {
        editor.setValue('Generating output...'); // Use editor API
        monaco.editor.setModelLanguage(editor.getModel(), 'plaintext'); // Set to plaintext during generation
    }
    resetCountsAndWarning();
    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
    setGenerateButtonState(true);
    showLoading("Starting generation...");

    try {
        const selectedFilesData = getSelectedFiles();
        if (selectedFilesData.length === 0) {
            displayError('No files selected.');
            setGenerateButtonState(false); hideLoading(); return;
        }

        const options = {
            includeIndex: ui.includeIndexCheckbox?.checked ?? true,
            addLineNumbers: ui.addLineNumbersCheckbox?.checked ?? false,
            wrapCodeBlocks: ui.wrapCodeBlocksCheckbox?.checked ?? true,
            skipBinaryContent: ui.skipBinaryContentCheckbox?.checked ?? false,
            injectLanguageHint: ui.injectLanguageHintCheckbox?.checked ?? false,
            injectLineCount: ui.injectLineCountCheckbox?.checked ?? false,
            injectCharCount: ui.injectCharCountCheckbox?.checked ?? false,
            injectTokenCount: ui.injectTokenCountCheckbox?.checked ?? false,
            metadataStyle: ui.metadataCommentStyleSelect?.value ?? 'code',
            fileSeparator: ui.fileSeparatorInput?.value ?? "//--- File: {path} ---//",
            includeSizeMetadata: ui.includeSizeMetadataCheckbox?.checked ?? false,
            indexBranch: ui.indexBranchInput?.value ?? "├── ",
            indexEnd: ui.indexEndInput?.value ?? "└── ",
            indexPipe: ui.indexPipeInput?.value ?? "│   ",
            indexSpace: ui.indexSpaceInput?.value ?? "    ",
        };

        updateLoadingMessage(`Fetching content for ${selectedFilesData.length} file(s)...`);
        await new Promise(resolve => setTimeout(resolve, 50));
        const fileContents = await fetchFileContents(selectedFilesData);

        const contentsWithFlags = fileContents.map(content => {
            const matchingSelection = selectedFilesData.find(sel => sel.path === content.path);
            return { ...content, indexOnly: matchingSelection ? matchingSelection.indexOnly : false };
        });

        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 50));

        const formattedText = formatRepoContents(contentsWithFlags, options, updateTokenCountUI);

        if (editor) {
            editor.setValue(formattedText);
            const editorLang = options.includeIndex ? 'markdown' : 'plaintext';
            monaco.editor.setModelLanguage(editor.getModel(), editorLang);
            editor.revealLine(1); // Scroll to top after setting content
        } else if (ui.monacoEditorContainer) {
            ui.monacoEditorContainer.textContent = formattedText; // Fallback
        }

        updateCharLineCountUI(formattedText);
        checkTokenLimit();

        if (formattedText && !formattedText.startsWith("❌ Error:")) {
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
        setGenerateButtonState(false);
        hideLoading();
    }
}

// --- Helper Functions for UI Updates ---

/**
 * Updates the token count display in the UI.
 */
function updateTokenCountUI(count) {
    if (!ui.tokenCountDiv) return;
    if (count === null) { ui.tokenCountDiv.innerHTML = 'Tokens: N/A (Tokenizer Error)'; }
    else if (count === undefined) { ui.tokenCountDiv.innerHTML = 'Tokens: N/A (Tokenizer Missing)'; }
    else {
        ui.tokenCountDiv.innerHTML = `Tokens: ${count.toLocaleString()} <a href="https://github.com/niieani/gpt-tokenizer" target="_blank" class="text-blue-500 hover:text-blue-700 underline text-xs">(o200k)</a>`;
        ui.tokenCountDiv.dataset.count = count.toString();
    }
    checkTokenLimit();
}

/**
 * Updates the line and character count display in the UI.
 */
function updateCharLineCountUI(text) {
    if (!text) text = '';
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
    if (!limitInput || !warningDiv) return;

    const limit = limitInput.value ? parseInt(limitInput.value, 10) : 0;
    const currentTokens = ui.tokenCountDiv?.dataset?.count ? parseInt(ui.tokenCountDiv.dataset.count, 10) : 0;

    if (!isNaN(limit) && limit > 0 && !isNaN(currentTokens) && currentTokens > 0 && currentTokens > limit) {
        warningDiv.textContent = `⚠️ Limit Exceeded (${limit.toLocaleString()})`;
        showElement(warningDiv);
    } else {
        hideElement(warningDiv);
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