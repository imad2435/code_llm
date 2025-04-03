// File: code_llm/js/core/mappings.js
export const languageHints = { js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', py: 'python', java: 'java', c: 'c', h: 'c', cpp: 'cpp', hpp: 'cpp', cxx: 'cpp', cs: 'csharp', html: 'html', htm: 'html', css: 'css', scss: 'scss', sass: 'sass', rb: 'ruby', php: 'php', go: 'go', rs: 'rust', swift: 'swift', kt: 'kotlin', kts: 'kotlin', md: 'markdown', json: 'json', yaml: 'yaml', yml: 'yaml', xml: 'xml', sh: 'bash', bash: 'bash', zsh: 'bash', sql: 'sql', dockerfile: 'dockerfile', ps1: 'powershell', lua: 'lua', pl: 'perl', r: 'r', dart: 'dart', jl: 'julia' };

export const fileIconMapping = {
    js: 'file-json-2', jsx: 'file-json-2', ts: 'file-type', tsx: 'file-type', // Using 'file-type' for TS
    py: 'file-code', java: 'file-code', c: 'file-code', h: 'file-code', cpp: 'file-code', hpp: 'file-code', cxx: 'file-code', cs: 'file-code',
    html: 'file-code-2', htm: 'file-code-2',
    css: 'file-cog', scss: 'file-cog', sass: 'file-cog',
    rb: 'gem',
    php: 'file-code',
    go: 'file-code',
    rs: 'file-code', // Rust - no specific icon, use generic code
    swift: 'file-code',
    kt: 'file-code', kts: 'file-code',
    md: 'file-text', rst: 'file-text', txt: 'file-text',
    json: 'file-json',
    yaml: 'file-cog-2', yml: 'file-cog-2', toml: 'file-cog-2',
    xml: 'file-code',
    sh: 'terminal-square', bash: 'terminal-square', zsh: 'terminal-square',
    sql: 'database',
    dockerfile: 'box',
    gitignore: 'shield-off', npmignore: 'shield-off', dockerignore: 'shield-off',
    lock: 'lock',
    env: 'list-filter', // .env files
    png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', svg: 'image', webp: 'image', bmp: 'image', ico: 'image',
    zip: 'file-archive', gz: 'file-archive', tar: 'file-archive', rar: 'file-archive', '7z': 'file-archive',
    pdf: 'file-spreadsheet',
    default: 'file'
};