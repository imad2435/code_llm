// File: js/core/textGeneration.js

import * as ui from '../uiElements.js';
import { displayError, setButtonDisabledState, setGenerateButtonState, hideElement, showElement } from '../ui/helpers.js';
import { fetchFileContents } from './fileProcessing.js';
import { getSelectedFiles } from '../ui/treeView.js';
import { getLanguageHint, formatBytes, stripComments, basicMinify, calculateTokens } from '../utils.js';
import { showLoading, updateLoadingMessage, hideLoading } from '../ui/loading.js';
import { getState, setState } from '../state.js';
import { updateVisualization } from '../ui/visualizer.js';
import { getFinalPromptOutput } from '../ui/promptStudio.js'; // New import

/**
 * Adds line numbers to each line of the given text.
 * @param {string} text - The input text block.
 * @returns {string} The text with line numbers prepended.
 */
function addLineNumbersToText(text) {
    if (typeof text !== 'string' || text === '') return text;
    const lines = text.split('\n');
    const maxLineNum = lines.length;
    const padding = String(maxLineNum).length;
    return lines.map((line, index) => `${String(index + 1).padStart(padding, ' ')}: ${line}`).join('\n');
}


/**
 * Builds a tree-like string representation of the directory structure.
 * @param {object} node - The current node in the structure tree.
 * @param {string} [prefix=''] - The prefix string for the current level.
 * @param {number} [level=0] - The current depth level.
 * @param {object} options - Formatting options (indexBranch, indexEnd, indexPipe, indexSpace).
 * @returns {string} The formatted tree string.
 */
function buildIndexTreeString(node, prefix = '', level = 0, options) {
    let result = '';
    const { indexBranch = '├── ', indexEnd = '└── ', indexPipe = '│   ', indexSpace = '    ' } = options;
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
        if (subNode !== null) result += buildIndexTreeString(subNode, childPrefix, level + 1, options);
    });
    return result;
}

/**
 * Builds a Markdown list representation of the directory structure.
 * @param {object} node - The current node in the structure tree.
 * @param {number} [level=0] - The current depth level.
 * @returns {string} The formatted Markdown list string.
 */
function buildIndexMarkdown(node, level = 0) {
    let result = '';
    const indent = '  '.repeat(level);
    const entries = Object.entries(node).sort(([nameA, subNodeA], [nameB, subNodeB]) => {
        const isDirA = subNodeA !== null; const isDirB = subNodeB !== null;
        if (isDirA && !isDirB) return -1; if (!isDirA && isDirB) return 1;
        return nameA.localeCompare(nameB);
    });
    entries.forEach(([name, subNode]) => {
        const isDir = subNode !== null;
        result += `${indent}- ${name}${isDir ? '/' : ''}\n`;
        if (isDir) {
            result += buildIndexMarkdown(subNode, level + 1);
        }
    });
    return result;
}

/**
 * Builds a simple list representation of file paths.
 * @param {Array} contents - Array of file content objects.
 * @returns {string} A newline-separated string of file paths.
 */
function buildIndexList(contents) {
    return contents
        .map(item => item?.path || '')
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b))
        .join('\n');
}

/**
 * Builds a JSON representation of the directory structure.
 * @param {object} node - The current node in the structure tree.
 * @returns {string} A JSON string representing the structure.
 */
function buildIndexJSON(node) {
    const entries = Object.entries(node).sort(([nameA], [nameB]) => nameA.localeCompare(nameB));
    const structuredJson = entries.reduce((acc, [name, subNode]) => {
        acc[name] = subNode === null ? null : JSON.parse(buildIndexJSON(subNode));
        return acc;
    }, {});
    return JSON.stringify(structuredJson, null, 2);
}

/**
 * Formats the repository contents into a single string based on selected options.
 * @param {Array} contents - Array of file content objects, including 'indexOnly' flag.
 * @param {object} options - Formatting options from settings.
 * @param {Function} [tokenCountUpdater=()=>{}] - Callback to update the UI with the total token count.
 * @returns {{formattedText: string, processedFilesData: Array<object>}} - Object containing the final text and data for visualization.
 */
function formatRepoContents(contents, options, tokenCountUpdater = () => { }) {
    let outputText = '';
    let indexText = '';
    const processedFilesData = [];
    const {
        includeIndex = true, addLineNumbers = false, wrapCodeBlocks = false, skipBinaryContent = false,
        stripComments: shouldStripComments = false,
        minifyCode: shouldMinifyCode = false,
        injectLanguageHint = false, injectLineCount = false, injectCharCount = false, injectTokenCount = false,
        metadataStyle = 'code',
        fileSeparator = '//--- File: {path} ---//', includeSizeMetadata = false,
        indexFormat = 'Tree',
        indexBranch = '├── ', indexEnd = '└── ', indexPipe = '│   ', indexSpace = '    ',
    } = options || {};

    let processedContents = Array.isArray(contents) ? contents.sort((a, b) => (a?.path || '').localeCompare(b?.path || '')) : [];

    if (includeIndex) {
        const treeStructure = {};
        processedContents.forEach(item => {
            if (!item?.path) return;
            const parts = item.path.split('/');
            let currentLevel = treeStructure;
            parts.forEach((part, i) => {
                if (!part) return;
                const isLastPart = i === parts.length - 1;
                if (!currentLevel[part]) { currentLevel[part] = isLastPart ? null : {}; }
                else if (currentLevel[part] === null && !isLastPart) { currentLevel[part] = {}; }
                if (typeof currentLevel[part] === 'object' && currentLevel[part] !== null) { currentLevel = currentLevel[part]; }
            });
        });

        const indexOptionsForTree = { indexBranch, indexEnd, indexPipe, indexSpace };

        switch (indexFormat) {
            case 'Markdown':
                indexText = buildIndexMarkdown(treeStructure).trimEnd();
                break;
            case 'JSON':
                const jsonStructure = Object.entries(treeStructure).sort(([nameA], [nameB]) => nameA.localeCompare(nameB))
                    .reduce((acc, [name, subNode]) => {
                        acc[name] = subNode === null ? null : JSON.parse(buildIndexJSON(subNode));
                        return acc;
                    }, {});
                indexText = JSON.stringify(jsonStructure, null, 2);
                break;
            case 'List':
                indexText = buildIndexList(processedContents);
                break;
            case 'Tree':
            default:
                indexText = buildIndexTreeString(treeStructure, '', 0, indexOptionsForTree).trimEnd();
                break;
        }

        if (!indexText && processedContents.length > 0) {
            indexText = indexFormat === 'List' ? buildIndexList(processedContents) : processedContents.map(c => c.path).join('\n');
        } else if (!indexText) {
            indexText = "(No files selected or structure could not be determined)";
        }
        const indexHeader = indexFormat === 'JSON' ? 'Selected Files JSON Structure:' : 'Selected Files Directory Structure:';
        indexText = `${indexHeader}\n\n${indexText}\n`;
    }

    processedContents.forEach((item) => {
        if (item?.indexOnly) return;
        if (!item?.path || typeof item.text !== 'string') { console.warn("Skipping invalid item during formatting:", item); return; }

        const isSkippedOrError = item.isBinary || item.isError;

        if (skipBinaryContent && isSkippedOrError) {
            return;
        }

        let fileContent = item.text;
        const langHint = getLanguageHint(item.path);
        const extParts = item.path.split('.');
        const extension = extParts.length > 1 ? extParts.pop() : '';

        // --- Apply Transformations ---
        if (!isSkippedOrError) {
            if (shouldStripComments) {
                fileContent = stripComments(fileContent, langHint);
            }
            if (shouldMinifyCode && (langHint === 'javascript' || langHint === 'css')) {
                fileContent = basicMinify(fileContent, langHint);
            }
        }

        // --- Calculate Metrics & Snippet ---
        let calculatedTokenCount = 0;
        let calculatedLoc = 0;
        let contentSnippet = '';
        const SNIPPET_LINE_COUNT = 5;

        if (!isSkippedOrError) {
            try {
                calculatedTokenCount = calculateTokens(fileContent);
                calculatedLoc = fileContent === '' ? 0 : (fileContent.match(/\n/g) || []).length + 1;
                contentSnippet = fileContent.split('\n').slice(0, SNIPPET_LINE_COUNT).join('\n');
                if (calculatedLoc > SNIPPET_LINE_COUNT) {
                    contentSnippet += '\n...';
                }
            } catch (metricError) {
                console.error(`Metric calculation error for ${item.path}:`, metricError);
                calculatedTokenCount = 0;
                calculatedLoc = 0;
                contentSnippet = '[Error getting snippet]';
            }
        }

        processedFilesData.push({
            path: item.path,
            size: item.size,
            tokenCount: calculatedTokenCount,
            loc: calculatedLoc,
            languageHint: langHint,
            contentSnippet: contentSnippet,
            isBinary: item.isBinary,
            isError: item.isError
        });


        let metadataParts = [];
        let metadataComments = '';

        if (!isSkippedOrError) {
            if (injectLanguageHint) {
                metadataParts.push(`Language: ${langHint || 'unknown'}`);
            }
            if (injectLineCount) {
                const lineCount = fileContent === '' ? 0 : (fileContent.match(/\n/g) || []).length + 1;
                metadataParts.push(`Lines: ${lineCount}`);
            }
            if (injectCharCount) {
                metadataParts.push(`Chars: ${fileContent.length}`);
            }
            if (injectTokenCount) {
                let tokenStr = `Tokens (o200k): ${calculatedTokenCount > 0 ? calculatedTokenCount : 'N/A'}`;
                if (calculatedTokenCount <= 0 && typeof GPTTokenizer_o200k_base === 'undefined') {
                    tokenStr = `Tokens (o200k): Error-Tokenizer`;
                }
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

        let currentSeparator = fileSeparator
            .replace('{path}', item.path)
            .replace('{language}', langHint || 'unknown')
            .replace('{extension}', extension);

        if (includeSizeMetadata) {
            const sizeFormatted = formatBytes(item.size);
            if (currentSeparator.includes('{size}')) {
                currentSeparator = currentSeparator.replace('{size}', sizeFormatted);
            } else {
                const suffix = " ---//";
                if (currentSeparator.endsWith(suffix)) {
                    currentSeparator = currentSeparator.slice(0, -suffix.length) + ` (Size: ${sizeFormatted})` + suffix;
                } else {
                    currentSeparator += ` (Size: ${sizeFormatted})`;
                }
            }
        }

        outputText += `\n\n${metadataComments ? metadataComments + '\n' : ''}${currentSeparator}\n`;


        if (addLineNumbers && !isSkippedOrError) {
            fileContent = addLineNumbersToText(fileContent);
        }

        if (wrapCodeBlocks) {
            const codeBlockLang = isSkippedOrError ? '' : langHint;
            const trimmedContent = fileContent.trimEnd();
            outputText += `\n\`\`\`${codeBlockLang}\n${trimmedContent}\n\`\`\`\n`;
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
            tokenCountUpdater(undefined);
        }
    } catch (error) {
        console.error("Error using tokenizer for final count:", error);
        tokenCountUpdater(null);
    }

    return { formattedText: finalFormattedText, processedFilesData: processedFilesData };
}

/**
 * Main function to handle the text generation process.
 * Fetches selected file contents, applies formatting options, and updates the UI.
 */
export async function handleGenerateText() {
    const editor = getState().monacoEditorInstance;
    if (editor) {
        editor.setValue('Generating output...');
        monaco.editor.setModelLanguage(editor.getModel(), 'plaintext');
    }
    resetCountsAndWarning();
    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
    setGenerateButtonState(true);
    showLoading("Starting generation...");
    setState({ latestProcessedContents: [] });

    try {
        const selectedFilesData = getSelectedFiles();
        if (selectedFilesData.length === 0) {
            displayError('No files selected.');
            setGenerateButtonState(false); hideLoading();
            updateVisualization();
            return;
        }

        const options = {
            includeIndex: ui.includeIndexCheckbox?.checked ?? true,
            addLineNumbers: ui.addLineNumbersCheckbox?.checked ?? false,
            wrapCodeBlocks: ui.wrapCodeBlocksCheckbox?.checked ?? true,
            skipBinaryContent: ui.skipBinaryContentCheckbox?.checked ?? false,
            stripComments: ui.stripCommentsCheckbox?.checked ?? false,
            minifyCode: ui.minifyCodeCheckbox?.checked ?? false,
            injectLanguageHint: ui.injectLanguageHintCheckbox?.checked ?? false,
            injectLineCount: ui.injectLineCountCheckbox?.checked ?? false,
            injectCharCount: ui.injectCharCountCheckbox?.checked ?? false,
            injectTokenCount: ui.injectTokenCountCheckbox?.checked ?? false,
            metadataStyle: ui.metadataCommentStyleSelect?.value ?? 'code',
            fileSeparator: ui.fileSeparatorInput?.value ?? "//--- File: {path} ---//",
            includeSizeMetadata: ui.includeSizeMetadataCheckbox?.checked ?? false,
            indexFormat: ui.indexFormatSelect?.value ?? 'Tree',
            indexBranch: ui.indexBranchInput?.value ?? "├── ",
            indexEnd: ui.indexEndInput?.value ?? "└── ",
            indexPipe: ui.indexPipeInput?.value ?? "│   ",
            indexSpace: ui.indexSpaceInput?.value ?? "    ",
        };

        updateLoadingMessage(`Fetching content for ${selectedFilesData.length} file(s)...`);
        await new Promise(resolve => setTimeout(resolve, 50));
        const filesToFetch = selectedFilesData.filter(f => !f.indexOnly);
        const fileContents = filesToFetch.length > 0 ? await fetchFileContents(filesToFetch) : [];

        const contentsWithFlags = selectedFilesData.map(selFile => {
            if (selFile.indexOnly) {
                return { path: selFile.path, size: selFile.size, indexOnly: true, text: '' };
            }
            const fetched = fileContents.find(fc => fc.path === selFile.path);
            return { ...(fetched || { path: selFile.path, size: selFile.size, text: '### ERROR: Content not fetched ###', isError: true }), indexOnly: false };
        });


        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 50));

        // 1. Generate the core code context (without wrapping)
        const { formattedText: codeOutput, processedFilesData } = formatRepoContents(contentsWithFlags, options, updateTokenCountUI);

        // Update state with processed data *before* wrapping
        setState({ latestProcessedContents: processedFilesData.filter(f => !contentsWithFlags.find(cf => cf.path === f.path)?.indexOnly) });

        // 2. Apply prompt template wrapping (if active)
        updateLoadingMessage("Applying prompt template...");
        await new Promise(resolve => setTimeout(resolve, 50));
        const finalOutputText = await getFinalPromptOutput(codeOutput); // Use await if getFinalPromptOutput becomes async

        // 3. Update the editor with the FINAL output
        if (editor) {
            // Ensure we use finalOutputText here
            editor.setValue(finalOutputText);
            const { activePromptTemplateId } = getState();
            let editorLang = 'plaintext';
            if (activePromptTemplateId) {
                editorLang = 'markdown';
            } else if (options.includeIndex && options.indexFormat === 'Markdown') {
                editorLang = 'markdown';
            } else if (options.includeIndex && options.indexFormat === 'JSON') {
                editorLang = 'json';
            } else if (options.wrapCodeBlocks) {
                editorLang = 'markdown';
            }
            monaco.editor.setModelLanguage(editor.getModel(), editorLang);
            editor.revealLine(1);
        } else if (ui.monacoEditorContainer) {
            // Ensure we use finalOutputText here
            ui.monacoEditorContainer.textContent = finalOutputText;
        }

        // 4. Update counts based on FINAL output and check limit
        updateCharLineCountUI(finalOutputText);
        checkTokenLimit(finalOutputText); // Pass the final text to check limit

        // Check if the final output is valid before enabling buttons
        // Use finalOutputText here instead of formattedText
        if (finalOutputText && !finalOutputText.startsWith("❌ Error:")) {
            setButtonDisabledState(ui.copyButton, false);
            setButtonDisabledState(ui.downloadButton, false);
            updateVisualization();
        } else {
            setButtonDisabledState(ui.copyButton, true);
            setButtonDisabledState(ui.downloadButton, true);
            setState({ latestProcessedContents: [] });
            updateVisualization();
        }
    } catch (error) {
        console.error("Error generating text file:", error);
        displayError("Error during generation.", error);
        setState({ latestProcessedContents: [] });
        updateVisualization();
    } finally {
        setGenerateButtonState(false);
        hideLoading();
    }
}

/**
 * Updates the token count display in the UI.
 * @param {number | undefined | null} count - The calculated token count, undefined if tokenizer missing, null if error.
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
 * Updates the line and character count display in the UI based on the final output text.
 * @param {string} text - The final formatted output text.
 */
function updateCharLineCountUI(text) {
    if (!text) text = '';
    const lineCount = text === '' ? 0 : (text.match(/\n/g) || []).length + 1;
    const charCount = text.length;
    if (ui.lineCountDiv) ui.lineCountDiv.textContent = `Lines: ${lineCount.toLocaleString()}`;
    if (ui.charCountDiv) ui.charCountDiv.textContent = `Chars: ${charCount.toLocaleString()}`;
}

/**
* Checks if the final output token count exceeds the user-defined limit and updates the warning display.
 * @param {string} [finalOutputText] - Optional. The final text after templating. If not provided, uses the code-only count from UI.
 */
export function checkTokenLimit(finalOutputText = null) {
    const limitInput = ui.tokenLimitInput;
    const warningDiv = ui.tokenLimitWarningDiv;
    if (!limitInput || !warningDiv) return;

    const limit = limitInput.value ? parseInt(limitInput.value, 10) : 0;
    let tokensToCheck = 0;

    if (finalOutputText !== null) {
        // Calculate tokens based on the final output provided
        tokensToCheck = calculateTokens(finalOutputText);
        // Optionally update a secondary display or log this value
        // console.log(`Final output tokens for limit check: ${tokensToCheck}`);
    } else {
        // Fallback to the code-only token count displayed in the UI
        tokensToCheck = ui.tokenCountDiv?.dataset?.count ? parseInt(ui.tokenCountDiv.dataset.count, 10) : 0;
    }


    if (!isNaN(limit) && limit > 0 && !isNaN(tokensToCheck) && tokensToCheck > 0 && tokensToCheck > limit) {
        warningDiv.textContent = `⚠️ Output Limit Exceeded (${limit.toLocaleString()})`;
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