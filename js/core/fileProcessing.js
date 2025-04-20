/* eslint-disable no-undef */
// File: code_llm/js/core/fileProcessing.js
import { getPathZipMap, getDroppedFileObjects } from '../state.js';

/**
 * Fetches the text content for a list of file objects.
 * Handles different sources: zip entries, directory selections (via object URLs),
 * and dropped files (via FileReader). Performs a basic binary check.
 * @param {Array<object>} files - An array of file objects, each containing path, urlType, url, size.
 * @returns {Promise<Array<object>>} A promise resolving to an array of content objects
 * ({ path: string, text: string, size: number, isBinary?: boolean, isError?: boolean }).
 */
export async function fetchFileContents(files) {
    const pathZipMap = getPathZipMap();
    const droppedFileObjects = getDroppedFileObjects();

    const contents = await Promise.all(files.map(async file => {
        try {
            let text = '';
            let path = file.path;
            let size = file.size;

            if (file.urlType === 'zip') {
                const zipEntry = pathZipMap[path];
                if (!zipEntry) throw new Error(`Zip entry not found: ${path}`);
                text = await zipEntry.async('text');
                // Use uncompressed size if available from zip metadata
                size = zipEntry._data?.uncompressedSize ?? size;
            } else if (file.urlType === 'directory' && file.url) {
                const response = await fetch(file.url);
                if (!response.ok) throw new Error(`HTTP ${response.status} fetching: ${path}`);
                text = await response.text();
            } else if (file.urlType === 'dropped') {
                const fileObject = droppedFileObjects.get(path);
                if (!fileObject) throw new Error(`Dropped file object not found: ${path}`);
                text = await readFileAsText(fileObject);
                size = fileObject.size;
            } else {
                throw new Error(`Invalid file data source: ${path}`);
            }

            // Basic binary check (looking for null bytes or replacement characters)
            if (text.includes('\uFFFD') || /[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text)) {
                console.warn(`Potential binary/unreadable file detected: ${path}`);
                return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###`, size: size, isBinary: true };
            }

            return { path: path, text: text, size: size };

        } catch (err) {
            console.error(`Error fetching content for ${file.path}:`, err);
            return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###`, size: 0, isError: true };
        }
    }));

    return contents.filter(Boolean);
}

/**
 * Reads the content of a File object as text using FileReader.
 * @param {File} fileObject - The File object to read.
 * @returns {Promise<string>} A promise that resolves with the text content of the file.
 */
export function readFileAsText(fileObject) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (e) => reject(new Error(`Error reading file ${fileObject.name}: ${e.target.error}`));
        reader.readAsText(fileObject); // Assume UTF-8 encoding
    });
}

/**
 * Fetches only the beginning of a file's content (up to maxBytes).
 * Handles different sources like fetchFileContents but reads partially.
 * @param {object} fileData - File object { path, urlType, url, size }.
 * @param {number} maxBytes - Maximum number of bytes to fetch.
 * @returns {Promise<string>} A promise resolving to the partial text content.
 */
export async function fetchPartialFileContent(fileData, maxBytes) {
    const pathZipMap = getPathZipMap();
    const droppedFileObjects = getDroppedFileObjects();

    try {
        if (fileData.urlType === 'zip') {
            const zipEntry = pathZipMap[fileData.path];
            if (!zipEntry) throw new Error(`Zip entry not found: ${fileData.path}`);
            // JSZip doesn't easily support partial reads, so read full then slice
            // This isn't ideal for performance but necessary with JSZip limitations
            const fullText = await zipEntry.async('text');
            return fullText.substring(0, maxBytes);
        } else if (fileData.urlType === 'directory' && fileData.url) {
            const response = await fetch(fileData.url);
            if (!response.ok) throw new Error(`HTTP ${response.status} fetching: ${fileData.path}`);
            const fullText = await response.text();
            return fullText.substring(0, maxBytes);
        } else if (fileData.urlType === 'dropped') {
            const fileObject = droppedFileObjects.get(fileData.path);
            if (!fileObject) throw new Error(`Dropped file object not found: ${fileData.path}`);
            const blobSlice = fileObject.slice(0, maxBytes);
            return await readFileAsText(blobSlice);
        } else {
            throw new Error(`Invalid file data source for partial read: ${fileData.path}`);
        }
    } catch (err) {
        console.error(`Error fetching partial content for ${fileData.path}:`, err);
        throw err;
    }
}