// Assume JSZip is loaded globally
// import JSZip from 'jszip';

/**
 * Extracts file information (path, type, size) and gitignore content from a zip archive.
 * @param {File} zipFile - The zip file object.
 * @returns {Promise<object>} - Promise resolving to { tree, gitignoreContent, pathZipMap }.
 */
async function extractZipContents(zipFile) {
    // Check if JSZip is available globally
    if (typeof JSZip === 'undefined') {
        console.error("JSZip library not loaded. Cannot process zip files.");
        throw new Error("JSZip library is required but not loaded.");
    }

    try {
        const zip = await JSZip.loadAsync(zipFile); // Use global JSZip
        const tree = [];
        const gitignoreContent = ['.git/**'];
        let pathZipMap = {};

        for (const [relativePath, zipEntry] of Object.entries(zip.files)) {
            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            if (!zipEntry.dir && cleanPath) {
                // Use internal property for size - acknowledge potential fragility
                const uncompressedSize = zipEntry._data?.uncompressedSize;
                const compressedSize = zipEntry._data?.compressedSize;
                const size = Math.max(0, typeof uncompressedSize === 'number' ? uncompressedSize : (typeof compressedSize === 'number' ? compressedSize : 0));

                tree.push({
                    path: cleanPath,
                    type: 'blob',
                    urlType: 'zip',
                    url: null, // No object URL for zip entries
                    size: size
                });
                pathZipMap[cleanPath] = zipEntry;

                if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
                    try {
                        const content = await zipEntry.async('text');
                        const lines = content.split('\n');
                        const gitignorePath = cleanPath.includes('/') ? cleanPath.substring(0, cleanPath.lastIndexOf('/')) : '';
                        lines.forEach(line => {
                            line = line.trim();
                            if (line && !line.startsWith('#')) {
                                gitignoreContent.push(gitignorePath ? `${gitignorePath}/${line}` : line);
                            }
                        });
                    } catch (readError) {
                        console.warn(`Warning: Could not read .gitignore from zip (${cleanPath}):`, readError);
                    }
                }
            }
        }

        return { tree, gitignoreContent, pathZipMap };

    } catch (error) {
        console.error("Failed to load or process zip file:", error);
        let userError;
        if (error.message.includes("Corrupted zip") || error.message.includes("invalid signature") || error.message.includes("End of central directory not found")) {
            userError = new Error(`Failed to read zip: The file appears to be corrupted, incomplete, or is not a standard .zip format.`);
            userError.code = 'ZIP_CORRUPTED';
        } else {
            userError = new Error(`Failed to read zip file. ${error.message}`);
            userError.code = 'ZIP_GENERIC';
        }
        throw userError;
    }
}

export { extractZipContents };