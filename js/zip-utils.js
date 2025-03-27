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
            // Normalize path separators and remove leading/trailing slashes
            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            // Process only non-directory entries with valid, non-empty paths
            if (!zipEntry.dir && cleanPath) {
                // Attempt to get uncompressed size, fallback to compressed, then 0
                const uncompressedSize = zipEntry._data?.uncompressedSize;
                const compressedSize = zipEntry._data?.compressedSize;
                // Ensure size is a non-negative number
                const size = Math.max(0, typeof uncompressedSize === 'number' ? uncompressedSize : (typeof compressedSize === 'number' ? compressedSize : 0));

                tree.push({
                    path: cleanPath,
                    type: 'blob',
                    urlType: 'zip',
                    url: null, // No object URL needed for zip entries
                    size: size // Add size information
                });
                pathZipMap[cleanPath] = zipEntry; // Store zip entry for later content extraction

                // Asynchronously read .gitignore if found
                if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
                    try {
                        const content = await zipEntry.async('text');
                        const lines = content.split('\n');
                        // Determine the base path for rules within this gitignore
                        const gitignorePath = cleanPath.includes('/') ? cleanPath.substring(0, cleanPath.lastIndexOf('/')) : '';
                        lines.forEach(line => {
                            line = line.trim();
                            // Add rule if it's not empty and not a comment
                            if (line && !line.startsWith('#')) {
                                // Prepend the directory path if the rule is relative
                                gitignoreContent.push(gitignorePath ? `${gitignorePath}/${line}` : line);
                            }
                        });
                    } catch (readError) {
                        // Warn if a specific gitignore file fails, but don't stop processing
                        console.warn(`Warning: Could not read .gitignore from zip (${cleanPath}):`, readError);
                    }
                }
            }
            // We don't explicitly add directories to the 'tree' as utils.js builds the structure from file paths
        }

        return { tree, gitignoreContent, pathZipMap };

    } catch (error) {
        console.error("Failed to load or process zip file:", error);
        let userError;
        // Check for common JSZip error messages indicating corruption
        if (error.message.includes("Corrupted zip") || error.message.includes("invalid signature") || error.message.includes("End of central directory not found")) {
            userError = new Error(`Failed to read zip: The file appears to be corrupted, incomplete, or is not a standard .zip format.`);
            userError.code = 'ZIP_CORRUPTED'; // Add a code for potential specific handling
        } else {
            // Generic error for other JSZip issues
            userError = new Error(`Failed to read zip file. ${error.message}`);
            userError.code = 'ZIP_GENERIC';
        }
        // Attach original error if needed for deeper debugging, though console.error already logged it.
        // userError.cause = error;
        throw userError; // Throw the new, more user-friendly error
    }
}

export { extractZipContents };