//--- File: code_llm/js/zip-utils.js ---//
/**
 * Extracts file information from a zip archive.
 * @param {File} zipFile - The zip file object.
 * @param {Function} [updateLoadingMessage] - Optional function to update loading message.
 * @returns {Promise<object>} - Promise resolving to { tree, pathZipMap }.
 */
// REMOVED: options parameter
async function extractZipContents(zipFile, updateLoadingMessage = () => { }) {
    if (typeof JSZip === 'undefined') {
        throw new Error("JSZip library is required but not loaded.");
    }

    // REMOVED: options destructuring
    // REMOVED: ignoreFileConfig

    try {
        updateLoadingMessage("Loading zip archive...");
        const zip = await JSZip.loadAsync(zipFile);
        const tree = [];
        const pathZipMap = {};
        // REMOVED: ignoreFiles variable
        // REMOVED: ignoreReadPromises array

        updateLoadingMessage("Processing zip entries...");
        const zipFiles = Object.entries(zip.files);
        let processedCount = 0;

        for (const [relativePath, zipEntry] of zipFiles) {
            processedCount++;
            if (processedCount % 100 === 0) { updateLoadingMessage(`Processing zip entry ${processedCount}/${zipFiles.length}...`); }

            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            if (!zipEntry.dir && cleanPath) {
                // File processing remains the same
                const uncompressedSize = zipEntry._data?.uncompressedSize;
                const size = Math.max(0, typeof uncompressedSize === 'number' ? uncompressedSize : 0);
                tree.push({ path: cleanPath, type: 'blob', urlType: 'zip', url: null, size: size });
                pathZipMap[cleanPath] = zipEntry;

                // REMOVED: Ignore file reading logic entirely
            }
        }

        // REMOVED: Waiting for and processing ignoreReadPromises

        // REMOVED: ignoreFiles from return value
        return { tree, pathZipMap };

    } catch (error) {
        console.error("Failed to load or process zip file:", error);
        let userError;
        if (error.message.includes("Corrupted zip") || error.message.includes("invalid signature")) { userError = new Error(`Failed to read zip: File might be corrupted or invalid.`); }
        else { userError = new Error(`Failed to read zip file. ${error.message}`); }
        throw userError;
    }
}

export { extractZipContents };