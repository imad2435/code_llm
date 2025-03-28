/**
 * Extracts file information and ignore file content from a zip archive.
 * @param {File} zipFile - The zip file object.
 * @param {object} options - Options { useDockerignore, useNpmignore }.
 * @param {Function} [updateLoadingMessage] - Optional function to update loading message.
 * @returns {Promise<object>} - Promise resolving to { tree, ignoreFiles: {gitignore, dockerignore, npmignore}, pathZipMap }.
 */
async function extractZipContents(zipFile, options = {}, updateLoadingMessage = () => { }) {
    if (typeof JSZip === 'undefined') {
        throw new Error("JSZip library is required but not loaded.");
    }

    const { useDockerignore = false, useNpmignore = false } = options;

    try {
        updateLoadingMessage("Loading zip archive...");
        const zip = await JSZip.loadAsync(zipFile);
        const tree = [];
        const pathZipMap = {};
        const ignoreFiles = {
            gitignore: ['.git/**'], // Always start with .git/**
            dockerignore: [],
            npmignore: []
        };
        const ignoreReadPromises = [];

        updateLoadingMessage("Processing zip entries...");
        const zipFiles = Object.entries(zip.files);
        let processedCount = 0;

        for (const [relativePath, zipEntry] of zipFiles) {
            processedCount++;
            if (processedCount % 100 === 0) {
                updateLoadingMessage(`Processing zip entry ${processedCount}/${zipFiles.length}...`);
            }

            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            if (!zipEntry.dir && cleanPath) {
                // --- File processing (unchanged) ---
                const uncompressedSize = zipEntry._data?.uncompressedSize;
                const size = Math.max(0, typeof uncompressedSize === 'number' ? uncompressedSize : 0);
                tree.push({ path: cleanPath, type: 'blob', urlType: 'zip', url: null, size: size });
                pathZipMap[cleanPath] = zipEntry;

                // --- Ignore file reading ---
                let ignoreFileType = null;
                if (cleanPath === '.gitignore' || cleanPath.endsWith('/.gitignore')) {
                    ignoreFileType = 'gitignore';
                } else if (useDockerignore && cleanPath === '.dockerignore') {
                    ignoreFileType = 'dockerignore';
                } else if (useNpmignore && cleanPath === '.npmignore') {
                    ignoreFileType = 'npmignore';
                }

                if (ignoreFileType) {
                    const promise = zipEntry.async('text').then(content => {
                        const lines = content.split('\n');
                        const basePath = cleanPath.includes('/') ? cleanPath.substring(0, cleanPath.lastIndexOf('/')) : '';
                        lines.forEach(line => {
                            line = line.trim();
                            if (line && !line.startsWith('#')) {
                                const rule = (line.startsWith('/') || !basePath) ? line : `${basePath}/${line}`;
                                ignoreFiles[ignoreFileType].push(rule);
                            }
                        });
                    }).catch(readError => {
                        console.warn(`Warning: Could not read ${ignoreFileType} file from zip (${cleanPath}):`, readError);
                    });
                    ignoreReadPromises.push(promise);
                }
            }
        }

        if (ignoreReadPromises.length > 0) {
            updateLoadingMessage(`Reading ignore files (${ignoreReadPromises.length} found in zip)...`);
            await Promise.all(ignoreReadPromises);
        }

        return { tree, ignoreFiles, pathZipMap };

    } catch (error) {
        console.error("Failed to load or process zip file:", error);
        let userError;
        if (error.message.includes("Corrupted zip") || error.message.includes("invalid signature") || error.message.includes("End of central directory not found")) {
            userError = new Error(`Failed to read zip: The file appears to be corrupted, incomplete, or is not a standard .zip format.`);
        } else {
            userError = new Error(`Failed to read zip file. ${error.message}`);
        }
        throw userError;
    }
}

export { extractZipContents };