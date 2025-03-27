/**
 * Extracts file information (path, type, size) and gitignore content from a zip archive.
 * @param {File} zipFile - The zip file object.
 * @returns {Promise<object>} - Promise resolving to { tree, gitignoreContent, pathZipMap }.
 */
async function extractZipContents(zipFile) {
    try {
        const zip = await JSZip.loadAsync(zipFile);
        const tree = []; // For directory structure display
        const gitignoreContent = ['.git/**']; // Default rules
        let pathZipMap = {}; // Map path -> JSZip File Object for content fetching

        for (const [relativePath, zipEntry] of Object.entries(zip.files)) {
            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            if (!zipEntry.dir && cleanPath) { // Process only files with valid paths
                // Attempt to get uncompressed size, fallback to compressed, then 0
                const uncompressedSize = zipEntry._data?.uncompressedSize;
                const compressedSize = zipEntry._data?.compressedSize;
                const size = typeof uncompressedSize === 'number' ? uncompressedSize : (typeof compressedSize === 'number' ? compressedSize : 0);

                tree.push({
                    path: cleanPath,
                    type: 'blob',
                    urlType: 'zip',
                    url: '',
                    size: size // Add size information
                });
                pathZipMap[cleanPath] = zipEntry;

                // Asynchronously read .gitignore if found
                if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
                    try {
                        const content = await zipEntry.async('text');
                        const lines = content.split('\n');
                        const gitignorePath = cleanPath.includes('/') ? cleanPath.split('/').slice(0, -1).join('/') : '';
                        lines.forEach(line => {
                            line = line.trim();
                            if (line && !line.startsWith('#')) {
                                gitignoreContent.push(gitignorePath ? `${gitignorePath}/${line}` : line);
                            }
                        });
                    } catch (readError) {
                        console.warn(`Error reading .gitignore from zip (${cleanPath}):`, readError);
                    }
                }
            }
            // We don't explicitly add directories to the 'tree' as utils.js builds the structure from file paths
        }

        return { tree, gitignoreContent, pathZipMap };
    } catch (error) {
        console.error("Failed to load or process zip file:", error);
        if (error.message.includes("Corrupted zip") || error.message.includes("invalid signature")) {
            throw new Error(`Failed to read zip: The file seems corrupted or is not a standard .zip format.`);
        } else {
            throw new Error(`Failed to read zip: ${error.message}`);
        }
    }
}

export { extractZipContents };