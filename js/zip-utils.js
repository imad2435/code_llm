//--- File: code_llm/js/zip-utils.js ---//

/**
 * Parses the content of a .gitignore file.
 * @param {string} content - The raw content of the .gitignore file.
 * @returns {string[]} An array of cleaned patterns.
 */
function parseGitIgnore(content) {
    if (!content) return [];
    return content.split('\n')
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'));
}

/**
 * Extracts file information from a zip archive.
 * @param {File} zipFile - The zip file object.
 * @param {Function} [updateLoadingMessage] - Optional function to update loading message.
 * @returns {Promise<object>} - Promise resolving to { tree, pathZipMap, gitIgnorePatterns }.
 */
async function extractZipContents(zipFile, updateLoadingMessage = () => { }) {
    if (typeof JSZip === 'undefined') {
        throw new Error("JSZip library is required but not loaded.");
    }

    let gitIgnorePatterns = [];

    try {
        updateLoadingMessage("Loading zip archive...");
        const zip = await JSZip.loadAsync(zipFile);
        const tree = [];
        const pathZipMap = {};

        updateLoadingMessage("Processing zip entries...");
        const zipFiles = Object.entries(zip.files);
        let processedCount = 0;

        for (const [relativePath, zipEntry] of zipFiles) {
            processedCount++;
            if (processedCount % 100 === 0) { updateLoadingMessage(`Processing zip entry ${processedCount}/${zipFiles.length}...`); }

            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            if (cleanPath === '.gitignore') {
                try {
                    const content = await zipEntry.async('text');
                    gitIgnorePatterns = parseGitIgnore(content);
                    console.log(`[ZipUtils] Parsed ${gitIgnorePatterns.length} patterns from .gitignore in zip.`);
                } catch (e) {
                    console.error("Error reading .gitignore from zip:", e);
                }
                continue; // Don't add .gitignore to the tree itself
            }

            if (!zipEntry.dir && cleanPath) {
                const uncompressedSize = zipEntry._data?.uncompressedSize;
                const size = Math.max(0, typeof uncompressedSize === 'number' ? uncompressedSize : 0);
                tree.push({ path: cleanPath, type: 'blob', urlType: 'zip', url: null, size: size });
                pathZipMap[cleanPath] = zipEntry;
            }
        }
        return { tree, pathZipMap, gitIgnorePatterns };

    } catch (error) {
        console.error("Failed to load or process zip file:", error);
        let userError;
        if (error.message.includes("Corrupted zip") || error.message.includes("invalid signature")) { userError = new Error(`Failed to read zip: File might be corrupted or invalid.`); }
        else { userError = new Error(`Failed to read zip file. ${error.message}`); }
        throw userError;
    }
}

export { extractZipContents };