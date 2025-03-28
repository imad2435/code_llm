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

    // Reduced options
    const {
        useDockerignore = false,
        useNpmignore = false,
    } = options;

    // Reduced config
    const ignoreFileConfig = {
        '.gitignore': { type: 'gitignore', enabled: true }, // Always enabled
        '.dockerignore': { type: 'dockerignore', enabled: useDockerignore },
        '.npmignore': { type: 'npmignore', enabled: useNpmignore },
    };

    try {
        updateLoadingMessage("Loading zip archive...");
        const zip = await JSZip.loadAsync(zipFile);
        const tree = [];
        const pathZipMap = {};
        // Reduced initial ignoreFiles keys
        const ignoreFiles = {
            gitignore: [], dockerignore: [], npmignore: [] // .git/** is added later during filtering
        };
        const ignoreReadPromises = [];

        updateLoadingMessage("Processing zip entries...");
        const zipFiles = Object.entries(zip.files);
        let processedCount = 0;

        for (const [relativePath, zipEntry] of zipFiles) {
            processedCount++;
            if (processedCount % 100 === 0) { updateLoadingMessage(`Processing zip entry ${processedCount}/${zipFiles.length}...`); }

            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            if (!zipEntry.dir && cleanPath) {
                // File processing (unchanged)
                const uncompressedSize = zipEntry._data?.uncompressedSize;
                const size = Math.max(0, typeof uncompressedSize === 'number' ? uncompressedSize : 0);
                tree.push({ path: cleanPath, type: 'blob', urlType: 'zip', url: null, size: size });
                pathZipMap[cleanPath] = zipEntry;

                // --- Ignore file reading (Reduced checks) ---
                const fileName = cleanPath.split('/').pop();
                const config = ignoreFileConfig[fileName];

                // Check if it's a root-level ignore file we care about and is enabled
                if (config && config.enabled && !cleanPath.includes('/')) {
                    const ignoreFileType = config.type;
                    const promise = zipEntry.async('text').then(content => { /* ... (read logic unchanged) ... */ const lines = content.split('\n'); lines.forEach(line => { line = line.trim(); if (line && !line.startsWith('#')) { ignoreFiles[ignoreFileType].push(line); } }); }).catch(readError => { console.warn(`Warning: Could not read ${ignoreFileType} from zip (${cleanPath}):`, readError); });
                    ignoreReadPromises.push(promise);
                }
                // Handle .gitignore in subdirs (unchanged)
                else if (cleanPath.endsWith('/.gitignore')) {
                    const ignoreFileType = 'gitignore';
                    const promise = zipEntry.async('text').then(content => { const lines = content.split('\n'); const basePath = cleanPath.substring(0, cleanPath.lastIndexOf('/')); lines.forEach(line => { line = line.trim(); if (line && !line.startsWith('#')) { const rule = (line.startsWith('/') || !basePath) ? line : `${basePath}/${line}`; ignoreFiles[ignoreFileType].push(rule); } }); }).catch(readError => { console.warn(`Warning: Could not read ${ignoreFileType} from zip (${cleanPath}):`, readError); });
                    ignoreReadPromises.push(promise);
                }
            }
        }

        if (ignoreReadPromises.length > 0) {
            updateLoadingMessage(`Reading ignore files (${ignoreReadPromises.length} found)...`);
            await Promise.all(ignoreReadPromises);
            // Deduplicate rules (unchanged)
            for (const type in ignoreFiles) { ignoreFiles[type] = [...new Set(ignoreFiles[type])]; }
        }

        // Return structure including potentially empty arrays for non-found ignore types
        return { tree, ignoreFiles, pathZipMap };

    } catch (error) {
        console.error("Failed to load or process zip file:", error);
        let userError;
        if (error.message.includes("Corrupted zip") || error.message.includes("invalid signature")) { userError = new Error(`Failed to read zip: File might be corrupted or invalid.`); }
        else { userError = new Error(`Failed to read zip file. ${error.message}`); }
        throw userError;
    }
}

export { extractZipContents };