/* eslint-disable no-undef */
// File: code_llm/js/core/textGeneration.js
import * as ui from '../uiElements.js';
import { displayError, setButtonDisabledState, setGenerateButtonState, hideElement, showElement } from '../ui/helpers.js';
import { fetchFileContents } from './fileProcessing.js';
import { getSelectedFiles } from '../ui/treeView.js';
import { getLanguageHint, formatBytes } from '../utils.js';
import { showLoading, updateLoadingMessage, hideLoading } from '../ui/loading.js';


function addLineNumbersToText(text) {
    if (typeof text !== 'string' || text === '') return text;
    const lines = text.split('\n');
    const maxLineNum = lines.length;
    const padding = String(maxLineNum).length;
    return lines.map((line, index) => `${String(index + 1).padStart(padding, ' ')}: ${line}`).join('\n');
}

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
        // If indexOnly is true, skip adding content and separator for this file
        if (item?.indexOnly) {
            return;
        }

        if (item?.path && typeof item.text === 'string') {
            const isSkippedOrError = item.text.startsWith('### SKIPPED') || item.text.startsWith('### ERROR');
            if (skipBinaryContent && isSkippedOrError && item.isBinary) return; // Skip binary only if skipBinaryContent is true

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


export async function handleGenerateText() {
    ui.outputText.value = 'Generating output...';
    resetCountsAndWarning();
    setButtonDisabledState(ui.copyButton, true);
    setButtonDisabledState(ui.downloadButton, true);
    setGenerateButtonState(true);
    showLoading("Starting generation...");

    try {
        const selectedFilesData = getSelectedFiles(); // Now includes indexOnly flag
        if (selectedFilesData.length === 0) {
            displayError('No files selected.');
            setGenerateButtonState(false);
            hideLoading();
            return;
        }

        const options = {
            includeIndex: ui.includeIndexCheckbox.checked,
            addLineNumbers: ui.addLineNumbersCheckbox.checked,
            wrapCodeBlocks: ui.wrapCodeBlocksCheckbox.checked,
            skipBinaryContent: ui.skipBinaryContentCheckbox.checked,
            fileSeparator: ui.fileSeparatorInput.value || '//--- File: {path} ---//',
            includeSizeMetadata: ui.includeSizeMetadataCheckbox.checked,
            indexBranch: ui.indexBranchInput.value,
            indexEnd: ui.indexEndInput.value,
            indexPipe: ui.indexPipeInput.value,
            indexSpace: ui.indexSpaceInput.value,
        };

        await new Promise(resolve => setTimeout(resolve, 50));

        updateLoadingMessage(`Fetching content for ${selectedFilesData.length} file(s)...`);
        await new Promise(resolve => setTimeout(resolve, 50));

        // Pass the full selectedFilesData (including indexOnly flags)
        const fileContents = await fetchFileContents(selectedFilesData);

        // Augment fileContents with the indexOnly flag from selectedFilesData
        const contentsWithFlags = fileContents.map(content => {
            const matchingSelection = selectedFilesData.find(sel => sel.path === content.path);
            return {
                ...content,
                indexOnly: matchingSelection ? matchingSelection.indexOnly : false
            };
        });


        updateLoadingMessage("Formatting output...");
        await new Promise(resolve => setTimeout(resolve, 50));

        // Pass the augmented contents to formatRepoContents
        const formattedText = formatRepoContents(contentsWithFlags, options, updateTokenCountUI);

        ui.outputText.value = formattedText;

        updateCharLineCountUI(formattedText);
        checkTokenLimit();

        if (formattedText && !ui.outputText.value.startsWith("Error:")) {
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

function updateTokenCountUI(count) {
    if (count === null) {
        ui.tokenCountDiv.innerHTML = 'Token count unavailable (tokenizer error).';
    } else if (count === undefined) {
        ui.tokenCountDiv.innerHTML = 'Token count unavailable (tokenizer not loaded).';
    } else {
        ui.tokenCountDiv.innerHTML = `Tokens: ${count.toLocaleString()} <a href="https://github.com/niieani/gpt-tokenizer" target="_blank" class="text-blue-500 hover:text-blue-700 underline">(o200k)</a>`;
        ui.tokenCountDiv.dataset.count = count;
    }
    checkTokenLimit();
}


function updateCharLineCountUI(text) {
    const lineCount = (text.match(/\n/g) || []).length + (text.length > 0 ? 1 : 0);
    const charCount = text.length;
    ui.lineCountDiv.textContent = `Lines: ${lineCount.toLocaleString()}`;
    ui.charCountDiv.textContent = `Chars: ${charCount.toLocaleString()}`;
}

export function checkTokenLimit() {
    const limit = ui.tokenLimitInput.value ? parseInt(ui.tokenLimitInput.value, 10) : 0;
    const currentTokens = ui.tokenCountDiv.dataset.count ? parseInt(ui.tokenCountDiv.dataset.count, 10) : 0;

    if (limit > 0 && currentTokens > 0 && currentTokens > limit) {
        ui.tokenLimitWarningDiv.textContent = `⚠️ Limit Exceeded (${limit.toLocaleString()})`;
        showElement(ui.tokenLimitWarningDiv);
    } else {
        hideElement(ui.tokenLimitWarningDiv);
    }
}

export function resetCountsAndWarning() {
    ui.tokenCountDiv.textContent = '';
    ui.tokenCountDiv.dataset.count = '0';
    ui.lineCountDiv.textContent = '';
    ui.charCountDiv.textContent = '';
    hideElement(ui.tokenLimitWarningDiv);
    ui.tokenLimitWarningDiv.textContent = '';
}