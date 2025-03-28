/**
 * Extracts file information (path, type, size) and gitignore content from a zip archive.
 * @param {File} zipFile - The zip file object.
 * @param {Function} [updateLoadingMessage] - Optional function to update loading message.
 * @returns {Promise<object>} - Promise resolving to { tree, gitignoreContent, pathZipMap }.
 */
async function extractZipContents(zipFile, updateLoadingMessage = () => { }) { // Added update func param
    if (typeof JSZip === 'undefined') {
        console.error("JSZip library not loaded. Cannot process zip files.");
        throw new Error("JSZip library is required but not loaded.");
    }

    try {
        updateLoadingMessage("Loading zip archive..."); // Update message
        const zip = await JSZip.loadAsync(zipFile); // This can take time
        const tree = [];
        const gitignoreContent = ['.git/**'];
        let pathZipMap = {};
        const gitignoreReadPromises = [];

        updateLoadingMessage("Processing zip entries..."); // Update message
        const zipFiles = Object.entries(zip.files);
        let processedCount = 0;

        for (const [relativePath, zipEntry] of zipFiles) {
            // Optional: Update progress more frequently if needed
            processedCount++;
            if (processedCount % 100 === 0) { // Example: Update every 100 files
                updateLoadingMessage(`Processing zip entry ${processedCount}/${zipFiles.length}...`);
            }

            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            if (!zipEntry.dir && cleanPath) {
                const uncompressedSize = zipEntry._data?.uncompressedSize;
                const compressedSize = zipEntry._data?.compressedSize;
                const size = Math.max(0, typeof uncompressedSize === 'number' ? uncompressedSize : (typeof compressedSize === 'number' ? compressedSize : 0));

                tree.push({
                    path: cleanPath, type: 'blob', urlType: 'zip', url: null, size: size
                });
                pathZipMap[cleanPath] = zipEntry;

                if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
                    // Read gitignore content asynchronously
                    const promise = zipEntry.async('text').then(content => {
                        const lines = content.split('\n');
                        const gitignorePath = cleanPath.includes('/') ? cleanPath.substring(0, cleanPath.lastIndexOf('/')) : '';
                        lines.forEach(line => {
                            line = line.trim();
                            if (line && !line.startsWith('#')) {
                                gitignoreContent.push(gitignorePath ? `${gitignorePath}/${line}` : line);
                            }
                        });
                    }).catch(readError => {
                        console.warn(`Warning: Could not read .gitignore from zip (${cleanPath}):`, readError);
                        // Don't reject all, just log warning for this file
                    });
                    gitignoreReadPromises.push(promise);
                }
            }
        }

        // Wait for all gitignore files within the zip to be processed
        if (gitignoreReadPromises.length > 0) {
            updateLoadingMessage(`Reading .gitignore files (${gitignoreReadPromises.length} found in zip)...`);
            await Promise.all(gitignoreReadPromises);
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