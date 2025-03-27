// No changes needed in the content of this file.
// It already handles local directory/zip logic.
// Just ensure it's saved as 'index.js'.

import { displayDirectoryStructure, sortContents, getSelectedFiles, formatRepoContents } from './utils.js';
import { extractZipContents } from './zip-utils.js';

// Add at the top of the file with other imports
let pathZipMap = {};

// Event listener for directory selection
document.getElementById('directoryPicker').addEventListener('change', handleDirectorySelection);

// Event listener for zip file selection
document.getElementById('zipPicker').addEventListener('change', handleZipSelection);

// Initialize Lucide icons on initial load
document.addEventListener('DOMContentLoaded', function () {
    lucide.createIcons();
});

async function handleDirectorySelection(event) {
    const files = event.target.files;
    if (files.length === 0) {
        resetUI();
        return;
    };

    // Clear zip picker if directory is selected
    document.getElementById('zipPicker').value = '';
    pathZipMap = {}; // Clear zip map

    const gitignoreContent = ['.git/**']; // Default ignore rule
    const tree = [];
    const gitignorePromises = [];

    for (let file of files) {
        // Ensure path separator consistency (use forward slash) and remove leading slash if present
        const relativePath = file.webkitRelativePath.replace(/\\/g, '/');
        const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;

        tree.push({
            path: cleanPath,
            type: 'blob',
            urlType: 'directory', // Mark as from directory
            url: URL.createObjectURL(file) // Use object URL for local file access
        });

        // Asynchronously read .gitignore files
        if (cleanPath.endsWith('/.gitignore') || cleanPath === '.gitignore') {
            const gitignoreReader = new FileReader();
            const promise = new Promise((resolve, reject) => {
                gitignoreReader.onload = function (e) {
                    try {
                        const content = e.target.result;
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
                        resolve();
                    } catch (readError) {
                        console.error("Error processing .gitignore content:", readError);
                        reject(readError); // Propagate error
                    }
                };
                gitignoreReader.onerror = function (e) {
                    console.error("Error reading .gitignore file:", file.name, e);
                    reject(e); // Propagate error
                }
                gitignoreReader.readAsText(file);
            });
            gitignorePromises.push(promise);
        }
    }

    try {
        // Wait for all gitignore files to be processed
        await Promise.all(gitignorePromises);
        filterAndDisplayTree(tree, gitignoreContent);
    } catch (error) {
        console.error("Failed to process gitignore files:", error);
        // Decide if you want to proceed without gitignore or show an error
        // For now, let's proceed but log the error
        filterAndDisplayTree(tree, gitignoreContent); // Display tree even if gitignore fails
        // Optionally display an error to the user in the outputText area
        // document.getElementById('outputText').value = `Error processing .gitignore files: ${error.message}`;
    }
}

// Handle zip file selection
async function handleZipSelection(event) {
    const file = event.target.files[0];
    if (!file) {
        resetUI();
        return;
    }

    // Clear the directory picker if zip is selected
    document.getElementById('directoryPicker').value = '';

    try {
        // Extract zip contents and update the global pathZipMap
        const { tree, gitignoreContent, pathZipMap: extractedPathZipMap } = await extractZipContents(file);
        pathZipMap = extractedPathZipMap; // Update the global variable

        // Filter and display the tree
        filterAndDisplayTree(tree, gitignoreContent);
    } catch (error) {
        const outputText = document.getElementById('outputText');
        outputText.value = `Error processing zip file: ${error.message}\n\n` +
            "Please ensure:\n" +
            "1. The zip file is not corrupted and is a standard .zip format.\n" +
            "2. Your browser has permissions to read the file.\n";
        resetUI(); // Clear structure on error
    }
}

function filterAndDisplayTree(tree, gitignoreContent) {
    // Filter tree based on gitignore rules
    const filteredTree = tree.filter(file => !isIgnored(file.path, gitignoreContent));

    if (filteredTree.length === 0) {
        document.getElementById('directoryStructure').innerHTML = '<p class="text-gray-500">No files found or all files were ignored.</p>';
        document.getElementById('extentionCheckboxes').innerHTML = '';
        document.getElementById('generateTextButton').style.display = 'none';
        return;
    }

    // Sort the tree
    filteredTree.sort(sortContents);

    // Display the directory structure
    displayDirectoryStructure(filteredTree);

    // Show the generate text button
    document.getElementById('generateTextButton').style.display = 'flex';
    // Hide output/action buttons initially
    document.getElementById('outputText').value = '';
    document.getElementById('tokenCount').innerHTML = '';
    document.getElementById('copyButton').style.display = 'none';
    document.getElementById('downloadButton').style.display = 'none';
}

// Reset UI elements when input is cleared or invalid
function resetUI() {
    document.getElementById('directoryStructure').innerHTML = '';
    document.getElementById('extentionCheckboxes').innerHTML = '';
    document.getElementById('outputText').value = '';
    document.getElementById('tokenCount').innerHTML = '';
    document.getElementById('generateTextButton').style.display = 'none';
    document.getElementById('copyButton').style.display = 'none';
    document.getElementById('downloadButton').style.display = 'none';
    pathZipMap = {}; // Clear zip map
}


// Event listener for generating text file
document.getElementById('generateTextButton').addEventListener('click', async function () {
    const outputText = document.getElementById('outputText');
    outputText.value = 'Generating output...'; // Provide feedback
    document.getElementById('tokenCount').innerHTML = '';
    document.getElementById('copyButton').style.display = 'none';
    document.getElementById('downloadButton').style.display = 'none';


    try {
        const selectedFiles = getSelectedFiles();
        if (selectedFiles.length === 0) {
            throw new Error('No files selected. Please check the boxes next to the files you want to include.');
        }
        // Add slight delay for UI update before potentially blocking fetch
        await new Promise(resolve => setTimeout(resolve, 10));

        const fileContents = await fetchFileContents(selectedFiles);
        const formattedText = formatRepoContents(fileContents); // This also calculates token count
        outputText.value = formattedText;

        document.getElementById('copyButton').style.display = 'flex';
        document.getElementById('downloadButton').style.display = 'flex';
    } catch (error) {
        outputText.value = `Error generating text file: ${error.message}\n\n` +
            "Please ensure:\n" +
            "1. You have selected at least one file from the directory structure.\n" +
            "2. The selected files are accessible and readable (especially if from a local directory).\n";
        // Ensure token count is cleared on error
        document.getElementById('tokenCount').innerHTML = '';
    }
});

// Modify fetchFileContents to handle both URL (directory) and zip entries
async function fetchFileContents(files) {
    const contents = await Promise.all(files.map(async file => {
        try {
            let text = '';
            let path = file.path.startsWith('/') ? file.path.slice(1) : file.path; // Ensure consistent path

            if (file.urlType === 'zip') {
                // Content from Zip file entry
                if (pathZipMap[path]) {
                    text = await pathZipMap[path].async('text');
                } else {
                    console.warn(`Zip entry not found in map for path: ${path}`);
                    throw new Error(`Internal error: Zip entry not found for ${path}`);
                }
            } else if (file.urlType === 'directory' && file.url) {
                // Content from Local Directory (via Object URL)
                const response = await fetch(file.url);
                if (!response.ok) {
                    throw new Error(`Failed to fetch local file: ${path} (Status: ${response.status})`);
                }
                text = await response.text();
                // It's good practice to revoke object URLs after use if possible,
                // but we might need them if the user regenerates. Managing lifecycle can be tricky.
                // URL.revokeObjectURL(file.url); // Consider adding this if regeneration isn't needed or URLs are refetched.
            } else {
                throw new Error(`Invalid file data for path: ${path}`);
            }
            return { path: path, text }; // Return only path and text needed for formatting
        } catch (err) {
            console.error(`Error fetching content for ${file.path}:`, err);
            // Return an error placeholder or re-throw
            return { path: file.path, text: `### ERROR reading file: ${err.message} ###` };
            // Or re-throw: throw new Error(`Failed to process file ${file.path}: ${err.message}`);
        }
    }));
    // Filter out any null results if errors were skipped instead of throwing/placeholder
    return contents.filter(content => content !== null);
}


// Basic gitignore pattern matching (simplified)
function isIgnored(filePath, gitignoreRules) {
    // Ensure filePath uses forward slashes and doesn't start with one for matching consistency
    const normalizedFilePath = filePath.replace(/\\/g, '/').replace(/^\//, '');

    return gitignoreRules.some(rule => {
        try {
            // Handle basic cases: comments, empty lines (already done during push)
            // Negation rule !
            let isNegated = rule.startsWith('!');
            if (isNegated) {
                rule = rule.substring(1);
            }

            // Normalize rule path separators
            rule = rule.replace(/\\/g, '/');

            // If rule ends with '/', it's a directory rule
            const isDirRule = rule.endsWith('/');
            if (isDirRule) {
                rule = rule.slice(0, -1); // Remove trailing slash for pattern matching
            }

            // Convert gitignore pattern to regex-like string
            let pattern = rule
                .replace(/^\//, '^') // Rule starting with / matches from root
                .replace(/([$.+?^=!:${}()|\[\]\/\\])/g, '\\$1') // Escape regex special chars
                .replace(/\*\*/g, '(.+)') // Handle ** (matches any sequence including /)
                .replace(/\*/g, '[^/]*'); // Handle * (matches anything except /)

            // If rule doesn't start with ^ (root match) or contains '/', allow matching in subdirs
            if (!pattern.startsWith('^') && !rule.includes('/')) {
                // Match anywhere in the path if it's just a filename pattern
                pattern = `(^|/)${pattern}`;
            }

            // If it's a directory rule, it must match a directory path part or the whole path ending implicitly with /
            if (isDirRule) {
                pattern += '(/|$)'; // Match if the path segment ends here or path ends
            } else {
                pattern += '$'; // Must match the end of the filepath component
            }


            const regex = new RegExp(pattern);
            let match = regex.test(normalizedFilePath);

            // Special handling for directory rule: if `foo/` is the rule, `foo` file shouldn't match
            if (isDirRule && match) {
                // Check if the matched part *is* the full path (meaning it's likely a file matching the dir name)
                // This is tricky, a simpler check: does the path *contain* the matched dir pattern followed by /?
                if (!normalizedFilePath.includes(rule + '/')) {
                    // Example: rule `build/`, path `build`. This shouldn't match.
                    // Need a robust way to distinguish file `build` from dir `build/`
                    // A common approach: Git checks if the path is a directory. We only have paths.
                    // Let's refine: the pattern should match up to a `/` or the end of the string for dir rule.
                    const dirRegex = new RegExp(pattern.replace('(/|$)', '/')); // Must match followed by '/'
                    const endRegex = new RegExp(pattern.replace('(/|$)', '$')); // Must match end of string
                    match = dirRegex.test(normalizedFilePath) || (endRegex.test(normalizedFilePath) /* && isActuallyADirectory - we don't know this */);
                    // This simplified regex might not be perfect for all edge cases.
                }
            }


            // Handle negation: if match is true and rule was negated, it's NOT ignored
            // if match is false and rule was negated, negation doesn't apply
            // Simplified: a later non-negated rule can override an earlier negation
            // We just return the match result based on the *last* matching rule (ignoring negation complexity for now)
            // TODO: Proper negation handling requires checking all rules and precedence.
            if (match && !isNegated) return true; // Matched an ignore rule
            // if (match && isNegated) return false; // Matched a negation rule (keep processing)

            return false; // No match for this rule

        } catch (error) {
            console.warn('Skipping potentially invalid ignore rule:', rule, 'Error:', error);
            return false; // Skip invalid rules
        }
    });
}

// Function to copy text to clipboard (with fallback)
function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text)
            .then(() => console.log('Text copied to clipboard via Clipboard API'))
            .catch(err => {
                console.error('Clipboard API failed: ', err);
                return fallbackCopyToClipboard(text); // Try fallback
            });
    } else {
        console.warn('Clipboard API not available, using fallback.');
        return fallbackCopyToClipboard(text);
    }
}

// Fallback using execCommand
function fallbackCopyToClipboard(text) {
    return new Promise((resolve, reject) => {
        try {
            const textArea = document.createElement('textarea');
            textArea.value = text;
            textArea.style.position = 'fixed'; // Prevent scrolling to bottom
            textArea.style.left = '-9999px';
            textArea.style.top = '-9999px';
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            const success = document.execCommand('copy');
            textArea.remove();
            if (success) {
                console.log('Text copied to clipboard via execCommand.');
                resolve();
            } else {
                console.error('execCommand failed.');
                reject(new Error('Copying text via execCommand failed.'));
            }
        } catch (err) {
            console.error('Fallback copy failed: ', err);
            reject(err);
        }
    });
}


// Event listener for copying text to clipboard
document.getElementById('copyButton').addEventListener('click', function () {
    const outputText = document.getElementById('outputText');
    if (!outputText.value.trim()) return; // Don't copy if empty

    outputText.select(); // Select text for visual feedback

    copyToClipboard(outputText.value)
        .then(() => {
            // Optional: Show temporary success message/feedback
            const copyBtn = document.getElementById('copyButton');
            const originalText = copyBtn.innerHTML;
            copyBtn.innerHTML = '<i data-lucide="check" class="w-5 h-5 mr-2"></i> Copied!';
            lucide.createIcons(); // Re-render icon
            setTimeout(() => {
                copyBtn.innerHTML = originalText;
                lucide.createIcons(); // Re-render original icon
            }, 2000);
        })
        .catch(err => {
            // Optional: Show error feedback to user
            alert('Failed to copy text. You may need to copy it manually.');
            console.error('Failed to copy text to clipboard: ', err);
        });
});

// Event listener for downloading text file
document.getElementById('downloadButton').addEventListener('click', function () {
    const outputTextValue = document.getElementById('outputText').value;
    if (!outputTextValue.trim()) {
        // Avoid downloading empty file, show message in textarea
        document.getElementById('outputText').value = 'Error: No content to download. Please generate the text file first.';
        return;
    }
    try {
        const blob = new Blob([outputTextValue], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'repo2txt_output.txt'; // Changed filename slightly
        document.body.appendChild(a); // Required for Firefox
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    } catch (error) {
        console.error("Error creating download link:", error);
        document.getElementById('outputText').value = 'Error: Could not initiate download.';
    }
});