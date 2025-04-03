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

    // If both are same type or we don't have type info, sort by path
    return aPath.localeCompare(bPath);
}


export function matchesPattern(path, pattern) {
    // Normalize path separators for consistency
    const normalizedPath = path.replace(/\\/g, '/');
    // Normalize pattern: remove leading/trailing slashes, treat ** like * for simplicity here
    const cleanPattern = pattern.replace(/^\/+|\/+$/g, '').replace(/\*\*/g, '*');
    if (!cleanPattern) return false; // Empty pattern matches nothing

    // Handle wildcard matching
    if (cleanPattern.includes('*')) {
        // Escape regex special characters, then replace * with .*? (non-greedy) or .*
        const regexPattern = cleanPattern
            .replace(/[.+?^${}()|[\]\\]/g, '\\$&') // Escape standard regex chars
            .replace(/\*/g, '.*'); // Replace * with .* (match zero or more chars)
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
            return false; // Treat invalid patterns as non-matching
        }
    }

    // Exact match
    if (normalizedPath === cleanPattern) return true;
    // Starts with directory pattern (e.g., "src/" matches "src/file.js")
    if (normalizedPath.startsWith(`${cleanPattern}/`)) return true;
    // Contains directory pattern (e.g., "/vendor/" matches "path/vendor/file")
    if (normalizedPath.includes(`/${cleanPattern}/`)) return true;
    // Ends with file/directory name (e.g., "file.log" matches "path/file.log")
    if (normalizedPath.endsWith(`/${cleanPattern}`)) return true;
    // Is exactly the filename/dirname when path has no slashes
    if (!normalizedPath.includes('/') && normalizedPath === cleanPattern) return true;


    return false;
}