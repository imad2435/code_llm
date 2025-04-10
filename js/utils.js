// File: code_llm/js/utils.js
import { fileIconMapping, languageHints } from './core/mappings.js';

export function getIconForFile(filename) {
    if (!filename || typeof filename !== 'string') return fileIconMapping.default;
    const lowerFilename = filename.toLowerCase();

    if (lowerFilename === 'dockerfile') return fileIconMapping.dockerfile;
    if (lowerFilename === '.gitignore') return fileIconMapping.gitignore;
    if (lowerFilename === '.npmignore') return fileIconMapping.npmignore;
    if (lowerFilename === '.dockerignore') return fileIconMapping.dockerignore;
    if (lowerFilename.endsWith('.lock')) return fileIconMapping.lock;
    if (lowerFilename.startsWith('.env')) return fileIconMapping.env;


    const parts = lowerFilename.split('.');
    if (parts.length < 2) return fileIconMapping.default;
    const extension = parts.pop();
    return fileIconMapping[extension] || fileIconMapping.default;
}

export function getLanguageHint(filePath) {
    if (!filePath || typeof filePath !== 'string') return '';
    const parts = filePath.split('.');
    if (parts.length < 2) {
        const filename = filePath.split('/').pop().toLowerCase();
        if (filename === 'dockerfile') return 'dockerfile';
        return '';
    }
    const extension = parts.pop().toLowerCase();
    return languageHints[extension] || '';
}

export function formatBytes(bytes, decimals = 1) {
    if (bytes === 0 || bytes === null || typeof bytes === 'undefined') return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    if (bytes < 1) return parseFloat(bytes.toFixed(dm)) + ' ' + sizes[0];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const index = Math.min(i, sizes.length - 1);
    return parseFloat((bytes / Math.pow(k, index)).toFixed(dm)) + ' ' + sizes[index];
}

export function sortContents(a, b) {
    if (!a?.path || !b?.path) return 0;
    const aPath = a.path.replace(/\\/g, '/');
    const bPath = b.path.replace(/\\/g, '/');

    // Handle folder vs file sorting: folders first
    const isDirA = typeof a === 'object' && a !== null && (!a.type || a.type !== 'blob');
    const isDirB = typeof b === 'object' && b !== null && (!b.type || b.type !== 'blob');

    if (isDirA && !isDirB) return -1;
    if (!isDirA && isDirB) return 1;

    return aPath.localeCompare(bPath);
}


export function matchesPattern(path, pattern) {
    const normalizedPath = path.replace(/\\/g, '/');
    const cleanPattern = pattern.replace(/^\/+|\/+$/g, '').replace(/\*\*/g, '*');
    if (!cleanPattern) return false;

    // Handle wildcard matching
    if (cleanPattern.includes('*')) {
        const regexPattern = cleanPattern
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '.*');
        try {
            // Match against the whole path or segments delimited by /
            // Matches:
            // - Exact match: ^...$
            // - Starts with: ^.../
            // - Contains segment: /.../
            // - Ends with segment: /...$
            // - Is the segment (no slashes): ^...$
            const regex = new RegExp(`(^${regexPattern}$)|(^${regexPattern}/)|(/${regexPattern}/)|(/${regexPattern}$)`);
            return regex.test(normalizedPath);
        } catch (e) {
            console.warn(`Invalid regex pattern created from wildcard: ${pattern}`, e);
            return false;
        }
    }

    if (normalizedPath === cleanPattern) return true;
    if (normalizedPath.startsWith(`${cleanPattern}/`)) return true;
    if (normalizedPath.includes(`/${cleanPattern}/`)) return true;
    if (normalizedPath.endsWith(`/${cleanPattern}`)) return true;
    if (!normalizedPath.includes('/') && normalizedPath === cleanPattern) return true;


    return false;
}

/**
 * Strips comments from code text based on language hint.
 * Note: Uses regex, may not be perfect for edge cases (e.g., comments in strings).
 * @param {string} text - The code text.
 * @param {string} langHint - Language hint (e.g., 'javascript', 'python', 'html', 'css').
 * @returns {string} - Code text with comments removed.
 */
export function stripComments(text, langHint) {
    if (!text) return '';
    try {
        let blockCommentRegex, lineCommentStr;
        const isJsFamily = ['javascript', 'typescript', 'jsx', 'tsx'].includes(langHint); // Languages needing regex literal check

        switch (langHint) {
            case 'javascript':
            case 'typescript':
            case 'jsx': // Treat JSX like JS for comments/regex
            case 'tsx':
            case 'java':
            case 'c':
            case 'cpp':
            case 'csharp':
            case 'go':
            case 'rust':
            case 'swift':
            case 'kotlin':
            case 'dart':
            case 'css':
            case 'scss':
            case 'sass':
                blockCommentRegex = /\/\*[\s\S]*?\*\//g;
                lineCommentStr = '//';
                break;
            case 'python':
            case 'ruby':
            case 'perl':
            case 'r':
            case 'bash':
                blockCommentRegex = null;
                lineCommentStr = '#';
                break;
            case 'html':
            case 'xml':
                return text.replace(/<!--[\s\S]*?-->/g, ''); // Handle these separately
            default:
                return text; // No specific rules known
        }

        let noBlockComments = blockCommentRegex ? text.replace(blockCommentRegex, '') : text;

        if (!lineCommentStr) return noBlockComments;

        const lines = noBlockComments.split('\n');
        const processedLines = lines.map(line => {
            let inString = null; // null, 'single', 'double', 'template'
            let inRegex = false; // Track regex literal state for JS-like languages
            let commentIndex = -1;
            let lastMeaningfulChar = null; // To help detect regex vs division

            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                const prevChar = i > 0 ? line[i - 1] : null;
                const nextChar = line[i + 1];

                if (inString === null && !inRegex && char === lineCommentStr[0] && (lineCommentStr.length === 1 || nextChar === lineCommentStr[1])) {
                    // Check if it's part of '*/' which should have been removed already, but as safety
                    if (prevChar === '*') continue;
                    commentIndex = i;
                    break; // Found line comment start
                }

                // String detection (handling basic escapes)
                if (!inRegex) { // Don't check strings if we think we are in a regex
                    if (char === "'" && prevChar !== '\\') {
                        inString = (inString === 'single') ? null : (inString === null ? 'single' : inString);
                    } else if (char === '"' && prevChar !== '\\') {
                        inString = (inString === 'double') ? null : (inString === null ? 'double' : inString);
                    } else if (isJsFamily && char === '`' && prevChar !== '\\') {
                        inString = (inString === 'template') ? null : (inString === null ? 'template' : inString);
                    }
                }

                // Regex literal detection (basic heuristic for JS-like languages)
                // Must not be inside a string, must not be escaped
                if (isJsFamily && inString === null && char === '/' && prevChar !== '\\') {
                    if (inRegex) {
                        inRegex = false; // End of regex literal
                        lastMeaningfulChar = '/'; // Update last char
                    } else {
                        // Heuristic: Is it likely start of regex or division?
                        // Regex often follows operators, keywords, (, [, {, =, :, ,, ?, !, &, |, ; or start of line
                        const precedingCharTrimmed = line.substring(0, i).trimEnd();
                        const lastCharBefore = precedingCharTrimmed.length > 0 ? precedingCharTrimmed[precedingCharTrimmed.length - 1] : null;
                        const likelyRegexStartChars = '(,=:[?&|;{!'; // Include operators etc.
                        if (i === 0 || likelyRegexStartChars.includes(lastCharBefore)) {
                            inRegex = true;
                        }
                        // If not likely regex start, treat as potential division, don't enter inRegex state
                    }
                }

                // Update last meaningful char if not whitespace (used for regex heuristic)
                if (inString === null && !inRegex && !/\s/.test(char)) {
                    lastMeaningfulChar = char;
                }
            } // End for loop

            return (commentIndex !== -1) ? line.substring(0, commentIndex).trimEnd() : line;
        }); // End map

        // Join lines back, filtering fully empty lines created by comment removal
        return processedLines.map(l => l.trimEnd()).filter((l, i, arr) => l.length > 0 || (i + 1 < arr.length && arr[i + 1].length > 0)).join('\n');

    } catch (e) {
        console.error("Error stripping comments:", e);
        return text; // Return original on error
    }
}

/**
 * Calculates token count for a given text using the loaded tokenizer.
 * Returns 0 if tokenizer is unavailable or text is empty.
 * @param {string} text - The text to tokenize.
 * @returns {number} - The number of tokens.
 */
export function calculateTokens(text) {
    if (!text) return 0;
    try {
        if (typeof GPTTokenizer_o200k_base !== 'undefined') {
            return GPTTokenizer_o200k_base.encode(text).length;
        } else {
            // console.warn("calculateTokens: Tokenizer not available.");
            return 0; // Indicate unavailability or estimate?
        }
    } catch (error) {
        console.error("Error calculating tokens:", error);
        return 0; // Indicate error
    }
}

/**
 * Performs very basic minification (removing extra whitespace and newlines).
 * Only suitable for JS/CSS where this is generally safe.
 * @param {string} text - The code text.
 * @param {string} langHint - Language hint ('javascript' or 'css').
 * @returns {string} - Minimally modified text.
 */
export function basicMinify(text, langHint) {
    if (!text || (langHint !== 'javascript' && langHint !== 'css')) return text;
    try {
        // Replace multiple whitespace chars (including newlines) with a single space,
        // then remove leading/trailing whitespace from each resulting line.
        // This is very basic and might break code relying on specific whitespace.
        let minified = text.replace(/\s+/g, ' ').trim();
        // For CSS, we might remove spaces around specific characters like {}:;,
        if (langHint === 'css') {
            minified = minified.replace(/\s*{\s*/g, '{').replace(/\s*}\s*/g, '}').replace(/\s*;\s*/g, ';').replace(/\s*:\s*/g, ':').replace(/\s*,\s*/g, ',');
        }
        // For JS, ; are important, be careful not to remove them inadvertently. This regex is safer.
        return minified;
    } catch (e) {
        console.error("Error during basic minification:", e);
        return text; // Return original on error
    }
}