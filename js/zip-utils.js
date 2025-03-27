// No changes needed in this file's content.
// It provides zip extraction functionality used by the local flow.
// Ensure it's still present and correctly imported by js/index.js.

// Function to extract files from a zip archive
async function extractZipContents(zipFile) {
    try {
        const zip = await JSZip.loadAsync(zipFile);
        const tree = []; // To build directory structure display
        const gitignoreContent = ['.git/**']; // Default gitignore rules
        let pathZipMap = {}; // Map path -> JSZip File Object

        // Process each file in the zip
        for (const [relativePath, zipEntry] of Object.entries(zip.files)) {
            // Normalize path separators and remove leading/trailing slashes
            const cleanPath = relativePath.replace(/\\/g, '/').replace(/^\/|\/$/g, '');

            if (!zipEntry.dir && cleanPath) { // Process only files with valid paths
                tree.push({
                    path: cleanPath,
                    type: 'blob', // Treat all zip entries as 'blob' for display
                    urlType: 'zip', // Mark as from zip
                    url: '' // No object URL needed for zip entries
                });
                pathZipMap[cleanPath] = zipEntry; // Store zip entry for later content extraction

                // Asynchronously read .gitignore files within the zip
                if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
                    try {
                        const content = await zipEntry.async('text');
                        const lines = content.split('\n');
                        const gitignorePath = cleanPath.includes('/') ? cleanPath.split('/').slice(0, -1).join('/') : '';

                        lines.forEach(line => {
                            line = line.trim();
                            // Add non-empty, non-comment lines, prepending path if necessary
                            if (line && !line.startsWith('#')) {
                                if (gitignorePath) {
                                    gitignoreContent.push(`${gitignorePath}/${line}`);
                                } else {
                                    gitignoreContent.push(line);
                                }
                            }
                        });
                    } catch (readError) {
                        console.error(`Error reading .gitignore from zip (${cleanPath}):`, readError);
                        // Decide how to handle: ignore the error, add a placeholder, etc.
                        // For now, just log it.
                    }
                }
            } else if (zipEntry.dir && cleanPath) {
                // Optionally, add directories to the tree if needed for display structure, though utils.js builds it from file paths
                /*
                tree.push({
                    path: cleanPath,
                    type: 'tree', // Mark as directory
                    urlType: 'zip',
                    url: ''
                });
                */
            }
        }

        // Return the necessary data: tree for display, gitignore rules, and map for content access
        return { tree, gitignoreContent, pathZipMap };
    } catch (error) {
        console.error("Failed to load or process zip file:", error);
        // Provide a more specific error message
        if (error.message.includes("Corrupted zip")) {
            throw new Error(`Failed to extract zip contents: The file seems corrupted or is not a standard zip format.`);
        } else {
            throw new Error(`Failed to extract zip contents: ${error.message}`);
        }
    }
}

export { extractZipContents };