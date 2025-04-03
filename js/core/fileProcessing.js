/* eslint-disable no-undef */
// File: code_llm/js/core/fileProcessing.js
import { getPathZipMap, getDroppedFileObjects } from '../state.js';

export async function fetchFileContents(files) {
    const pathZipMap = getPathZipMap();
    const droppedFileObjects = getDroppedFileObjects();

    const contents = await Promise.all(files.map(async file => {
        try {
            let text = '';
            let path = file.path;
            let size = file.size; // Use the size from the file object initially

            if (file.urlType === 'zip') {
                const zipEntry = pathZipMap[path];
                if (!zipEntry) throw new Error(`Zip entry not found: ${path}`);
                text = await zipEntry.async('text');
                // Update size with uncompressed size if available
                size = zipEntry._data?.uncompressedSize ?? size;
            } else if (file.urlType === 'directory' && file.url) {
                const response = await fetch(file.url);
                if (!response.ok) throw new Error(`HTTP ${response.status} fetching: ${path}`);
                text = await response.text();
                // Size is already correct from the initial File object
            } else if (file.urlType === 'dropped') {
                const fileObject = droppedFileObjects.get(path);
                if (!fileObject) throw new Error(`Dropped file object not found: ${path}`);
                text = await readFileAsText(fileObject);
                size = fileObject.size; // Ensure size matches the actual File object
            } else {
                throw new Error(`Invalid file data source: ${path}`);
            }

            // Basic binary check (looking for multiple consecutive null bytes or replacement characters)
            // This is a heuristic and might not catch all binary files or might flag some text files.
            if (text.includes('\uFFFD') || /[\x00-\x08\x0B\x0C\x0E-\x1F]{10,}/.test(text)) {
                console.warn(`Potential binary/unreadable file detected: ${path}`);
                // Return a specific structure indicating skipped binary content
                return { path: path, text: `### SKIPPED binary or unreadable file: ${path} ###`, size: size, isBinary: true };
            }

            return { path: path, text: text, size: size };

        } catch (err) {
            console.error(`Error fetching content for ${file.path}:`, err);
            // Return an error structure
            return { path: file.path, text: `### ERROR reading file "${file.path}": ${err.message} ###`, size: 0, isError: true };
        }
    }));

    // Filter out null/undefined results if any step failed unexpectedly before returning an error structure
    return contents.filter(Boolean);
}

export function readFileAsText(fileObject) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = (e) => reject(new Error(`Error reading file ${fileObject.name}: ${e.target.error}`));
        reader.readAsText(fileObject); // Consider adding encoding option if needed
    });
}