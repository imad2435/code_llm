// File: code_llm/js/config/presetsData.js
export const builtInPresets = {
    python_backend: {
        name: "Python Backend",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: false, commonExcludeVendor: false, commonExcludePycache: true, commonExcludeTarget: false, commonExcludeBuild: false, commonExcludeDist: false },
            customExclusions: [".venv/", "*.pyc", ".pytest_cache/", "instance/", ".git/"], customInclusions: ["*.py", "*.json", "*.yaml", "*.yml", "*.toml", "requirements*.txt", "Dockerfile", ".dockerignore", "README*"],
            filterOptions: { minSizeKB: null, maxSizeKB: null },
            outputOptions: { includeIndex: true, indexFormat: 'Tree', addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, stripComments: false, minifyCode: false, runFormatter: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ", includeSizeMetadata: false, tokenLimit: null, injectLanguageHint: false, injectLineCount: false, injectCharCount: false, injectTokenCount: false, metadataStyle: 'code' } // Added transformation defaults
        }
    },
    react_frontend: {
        name: "React Frontend",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: false, commonExcludePycache: false, commonExcludeTarget: false, commonExcludeBuild: true, commonExcludeDist: true },
            customExclusions: ["coverage/", "*.log", ".git/"], customInclusions: ["src/", "*.json", "*.html", "public/", "README*"],
            filterOptions: { minSizeKB: null, maxSizeKB: 1024 },
            outputOptions: { includeIndex: true, indexFormat: 'Tree', addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, stripComments: false, minifyCode: false, runFormatter: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ", includeSizeMetadata: false, tokenLimit: null, injectLanguageHint: false, injectLineCount: false, injectCharCount: false, injectTokenCount: false, metadataStyle: 'code' } // Added transformation defaults
        }
    },
    node_api: {
        name: "Node.js API",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: false, commonExcludePycache: false, commonExcludeTarget: false, commonExcludeBuild: false, commonExcludeDist: true },
            customExclusions: ["coverage/", "*.log", ".git/"], customInclusions: ["src/", "*.json", "*.yaml", "*.yml", "Dockerfile", ".dockerignore", "README*"],
            filterOptions: { minSizeKB: null, maxSizeKB: null },
            outputOptions: { includeIndex: true, indexFormat: 'Tree', addLineNumbers: false, wrapCodeBlocks: true, skipBinaryContent: false, stripComments: false, minifyCode: false, runFormatter: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ", includeSizeMetadata: false, tokenLimit: null, injectLanguageHint: false, injectLineCount: false, injectCharCount: false, injectTokenCount: false, metadataStyle: 'code' } // Added transformation defaults
        }
    },
    docs_only: {
        name: "Documentation Only",
        config: {
            version: 1, commonExclusions: { commonExcludeIdea: true, commonExcludeVscode: true, commonExcludeNodeModules: true, commonExcludeVendor: true, commonExcludePycache: true, commonExcludeTarget: true, commonExcludeBuild: true, commonExcludeDist: true },
            customExclusions: [".*"], customInclusions: ["*.md", "*.rst", "*.txt", "docs/", "README*"],
            filterOptions: { minSizeKB: null, maxSizeKB: null },
            outputOptions: { includeIndex: true, indexFormat: 'Markdown', addLineNumbers: false, wrapCodeBlocks: false, skipBinaryContent: false, stripComments: false, minifyCode: false, runFormatter: false, fileSeparator: "//--- File: {path} ---//", indexBranch: "├── ", indexEnd: "└── ", indexPipe: "│   ", indexSpace: "    ", includeSizeMetadata: false, tokenLimit: null, injectLanguageHint: false, injectLineCount: false, injectCharCount: false, injectTokenCount: false, metadataStyle: 'code' } // Added transformation defaults
        }
    }
};