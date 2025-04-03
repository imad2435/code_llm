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
    return aPath.localeCompare(bPath);
}