// File: js/ui/changelog.js

import { playSound } from '../core/audioManager.js';
import * as ui from '../uiElements.js';

export const changelogData = [
    {
        version: "v1.6.1",
        date: "2025-05-06",
        changes: [
            { category: "new", text: "Implemented hierarchical .gitignore processing: Rules from nested .gitignore files now correctly apply to their respective directories and override parent rules." },
            { category: "new", text: "Added dedicated section in 'Common Exclusions' panel to display active rules parsed from all detected .gitignore files, grouped by source file path." },
            { category: "new", text: "Introduced sound effects for various UI interactions (button clicks, toggles, panel/modal transitions, generation success/failure, etc.). Audio can be preloaded and managed via the new AudioManager." },
            { category: "improvement", text: "Refined panel transition sounds: Eliminated redundant 'close' sound when switching directly between panels." },
            { category: "improvement", text: "Increased default width of the 'Common Exclusions' panel for better visibility of multiple .gitignore sections." },
            { category: "improvement", text: "Enhanced UI for displaying .gitignore rules with distinct cards per source file." },
            { category: "fix", text: "Corrected .gitignore file handling in directory/zip loading to ensure all detected files are parsed and stored correctly in a Map." },
            { category: "fix", text: "Fixed filtering logic to properly check file paths against hierarchical .gitignore rules relative to the rule file's location." },
            { category: "fix", text: "Ensured .gitignore files themselves are not included in the file tree UI or final output." },
            { category: "refactor", text: "Created AudioManager module (`js/core/audioManager.js`) to centralize sound effect loading and playback." },
            { category: "refactor", text: "Integrated `playSound` calls across relevant UI modules and event handlers." },
            { category: "note", text: "Added sound file manifest and updated build process/instructions to include `assets/sounds/` directory (User must provide sound files)." },
            { category: "note", text: "Changed default expected audio format from `.wav` to `.mp3` in AudioManager." }
        ]
    },
    {
        version: "v1.6.0",
        date: "2025-04-30",
        changes: [
            { category: "new", text: "Introduced Adaptive Layout Scaling: UI elements now scale proportionally based on viewport width relative to a 1920px reference, maintaining visual consistency across desktop resolutions." },
            { category: "new", text: "Implemented Resizable Configuration Panels: All configuration panels (Presets, Exclusions, Filters, Prompt Studio, etc.) can now be horizontally resized using a drag handle on their left edge." },
            { category: "new", text: "Enhanced Prompt Studio with Intelligent Variable Inputs: Templates can now specify input types (textarea, boolean/toggle, dropdown, number) and default values using syntax like `{VAR_NAME:type=default}`." },
            { category: "new", text: "Added Prompt Studio Template Import/Export: Users can now import/export custom templates via dedicated buttons in the panel or Command Palette commands." },
            { category: "new", text: "Implemented Prompt Studio Variable Autocompletion: Monaco editor now suggests core variables (e.g., {CODE_OUTPUT}) and user-defined variables when typing `{` or partial names." },
            { category: "new", text: "Expanded Core Template Variables: Added `{PROJECT_NAME}` and `{SELECTED_FILE_PATHS}` for use in Prompt Studio templates." },
            { category: "improvement", text: "Redesigned Prompt Studio Layout: Adopted a clearer two-column structure (Template/Editor left, Variables/Reference right) for improved workflow." },
            { category: "improvement", text: "Adjusted Default Panel Sizing: Prompt Studio panel now opens wider by default, while other panels have a slightly smaller default width." },
            { category: "improvement", text: "Added Import/Export icons to Prompt Studio buttons and Command Palette entries." },
            { category: "improvement", text: "Increased vertical spacing in the Prompt Studio 'Available Variables' reference section for better readability." },
            { category: "improvement", text: "Added common user variables and example custom variable to Prompt Studio Monaco autocompletion suggestions." },
            { category: "improvement", text: "Added example custom variable badge to Prompt Studio 'Available Variables' reference list." },
            { category: "fix", text: "Resolved issue when hovering mouse over the \"Controls and Configuration\" Sections Cards, mouse behaved incorrectly." },
            { category: "fix", text: "Resolved Prompt Studio action bar layout issue where buttons could overflow vertically on narrow panel widths; implemented horizontal scrolling instead." },
            { category: "fix", text: "Corrected invalid regular expression in `parseTemplateForVariables` function." },
            { category: "fix", text: "Fixed `ReferenceError: monaco is not defined` by deferring initialization of Monaco-dependent constants." },
            { category: "fix", text: "Corrected Monaco autocomplete range calculation to prevent leaving trigger character (`{`) after completion." },
            { category: "fix", text: "Fixed `data-variable` attribute for common user variables in Prompt Studio reference list to ensure correct insertion." },
            { category: "fix", text: "Resolved issue preventing the Prompt Studio panel's close button from functioning by ensuring explicit event listener attachment." },
            { category: "fix", text: "Removed extraneous explanatory comments inadvertently added by the AI assistant during code generation." },
        ]
    },
    {
        version: "v1.5.3",
        date: "2024-04-25",
        changes: [
            { category: "new", text: "Implemented 'Keystroke Codex' - a custom, styled modal for displaying keyboard shortcuts, replacing native alerts." },
            { category: "improvement", text: "Replaced standard loading spinner with a new 'Pulsing Core' animation (spinning icon with pulsing ring), matching the Input Portal style, based on user feedback." },
            { category: "improvement", text: "Introduced 'Hyper-Spatial Flux' loading transition concept, animating the main UI into perspective space during loading." },
            { category: "fix", text: "Resolved issues preventing the fullscreen loading overlay from displaying correctly." },
            { category: "fix", text: "Corrected JavaScript initialization timing errors that prevented the loading indicator animation components from rendering." },
            { category: "fix", text: "Refined CSS for loading indicator elements to ensure visibility and correct animation." },
            { category: "fix", text: "Removed erroneous JavaScript module export after function deletion." },
            { category: "refactor", text: "Cleaned up temporary debugging console logs added during loading indicator implementation." },
        ]
    },
    {
        version: "v1.5.2",
        date: "2024-04-23",
        changes: [
            { category: "improvement", text: "Redesigned Input Portal with enhanced aesthetics, animations, and clickability." },
            { category: "improvement", text: "Updated drag-over particle animation for a smoother 'converging' effect." },
            { category: "fix", text: "Ensured entire Input Portal area triggers file selection on click." },
            { category: "fix", text: "Removed extraneous explanatory comments from JavaScript code per strict guidelines." }
        ]
    },
    {
        version: "v1.5.1",
        date: "2024-04-20",
        changes: [
            { category: "new", text: "Implemented Quick File Preview popup on hover in Tree View." },
            { category: "new", text: "Added file/folder bookmarking feature with state persistence (localStorage)." },
            { category: "new", text: "Added 'Show Bookmarks Only' filter button to Tree View." },
            { category: "improvement", text: "Bookmark/unbookmark actions on folders now apply recursively to children." },
            { category: "improvement", text: "Added ephemeral notification badge to 'Show Bookmarks Only' button indicating when stale bookmarks are removed on project load." },
            { category: "improvement", text: "Tooltip on bookmark button now shows list of removed stale bookmarks when badge is active." },
            { category: "fix", text: "Corrected DOM manipulation order in tree view rendering to prevent 'insertBefore' errors." },
            { category: "fix", text: "Resolved JavaScript scope issue causing 'addBookmarkBulk'/'removeBookmarkBulk not defined' errors." },
            { category: "fix", text: "Fixed alignment issues for 'Show Excluded' and 'Show Bookmarks Only' buttons by removing incorrect inline styles set by helper function." },
        ]
    },
    {
        version: "v1.5.0",
        date: "2024-04-15",
        changes: [
            { category: "new", text: "Implemented 'Prompt Studio' panel for LLM prompt templating." },
            { category: "new", text: "Added Monaco Editor with syntax highlighting for prompt template editing." },
            { category: "new", text: "Introduced custom dropdown component for template selection." },
            { category: "new", text: "Added interactive 'Variable Reference' badges for easy template variable insertion." },
            { category: "improvement", text: "Enhanced drag-and-drop Input Portal with converging particle effect and subtle 3D transform." },
            { category: "improvement", text: "Quantum Canvas Treemap now features subtle 3D hover effects and particle bursts." },
            { category: "improvement", text: "Implemented smoother D3 transitions for Quantum Canvas updates." },
            { category: "improvement", text: "Redesigned Quantum Canvas legend with floating glass panel style." },
            { category: "improvement", text: "Revised Quantum Canvas color palette using semantic grouping and CSS variables." },
            { category: "improvement", text: "Panes now resize to equal widths automatically when Quantum Canvas is opened, restoring previous sizes when closed." },
            { category: "fix", text: "Resolved issue preventing Quantum Canvas pane from appearing correctly after being hidden." },
            { category: "fix", text: "Corrected Monaco Editor initialization order to prevent 'monaco is not defined' error in Prompt Studio." },
            { category: "fix", text: "Fixed ReferenceErrors related to variable names during prompt template processing." },
            { category: "fix", text: "Refined prompt template variable replacement logic to avoid unintended matches." },
        ]
    },
    {
        version: "v1.4.3",
        date: "2024-04-05",
        changes: [
            { category: "new", text: "Added UI buttons for actions previously only in Command Palette: Invert Selection, Copy Selected Paths (Navigator Pane); Export Settings, Reset Layout, Clear Project, Help (Command Center)." },
            { category: "improvement", text: "Adjusted button layout in Command Center for better spacing and expansion." },
            { category: "fix", text: "Corrected 'Reset Layout' function to properly resize Monaco Editor instance." },
            { category: "fix", text: "Restored missing text elements required for compact button hover animations." },
            { category: "fix", text: "Resolved CSS positioning conflicts that prevented configuration panels from opening correctly." }
        ]
    },
    {
        version: "v1.4.2",
        date: "2024-04-03",
        changes: [
            { category: "improvement", text: "Enhanced command palette feedback with 'Holographic Command Receipt' (centered, styled confirmation)." },
            { category: "improvement", text: "Added 'Ambient Aura Shift' (peripheral pulse) synchronized with command receipt." },
            { category: "fix", text: "Corrected command echo text logic to accurately reflect the completed action/state, instead of the next potential action." },
            { category: "fix", text: "Ensured ambient aura animation resets correctly to trigger on subsequent command executions." },
        ]
    },
    {
        version: "v1.4.1",
        date: "2024-04-01",
        changes: [
            { category: "new", text: "Added Command Palette trigger button to Command Center header for improved discoverability." },
            { category: "fix", text: "Resolved issue where Command Palette button click event listener was not attaching correctly due to missing 'export'." },
            { category: "fix", text: "Corrected async/await usage during event listener setup for dynamic imports (later refactored to static import)." },
        ]
    },
    {
        version: "v1.4.0",
        date: "2024-03-30",
        changes: [
            { category: "new", text: "Implemented Resizable Panes using draggable vertical dividers." },
            { category: "new", text: "Added Command Palette (Ctrl+K / Cmd+K) for quick access to actions and panel openings." },
            { category: "improvement", text: "Updated layout CSS and HTML structure to support resizable panes and command palette." },
            { category: "improvement", text: "Added new JS modules for resizable panes and command palette logic." },
            { category: "note", text: "Introduced new CSS file for command palette styling." },
        ]
    },
    {
        version: "v1.3.1",
        date: "2024-03-29",
        changes: [
            { category: "improvement", text: "Enhanced Quantum Canvas tooltips to show Language, LoC, and Code Snippet." },
            { category: "improvement", text: "Data for visualization now includes post-transformation LoC and snippets." },
            { category: "fix", text: "Improved tooltip positioning to prevent off-screen display." },
            { category: "fix", text: "Fixed ReferenceErrors for `setState` and `updateVisualization`." },
        ]
    },
    {
        version: "v1.3.0",
        date: "2024-03-28",
        changes: [
            { category: "new", text: "Introduced optional 'Quantum Canvas' visualization pane." },
            { category: "new", text: "Implemented D3.js Treemap visualization showing selected files by Size or Token count." },
            { category: "new", text: "Added theme-aware 'Lumina' color mapping based on file extension for Treemap." },
            { category: "new", text: "Added dynamic, interactive, collapsible legend to Quantum Canvas." },
            { category: "new", text: "Added toggle button in Command Center header to show/hide Quantum Canvas." },
            { category: "improvement", text: "Visualization uses accurate post-transformation token counts." },
            { category: "improvement", text: "Enhanced tooltips ('Nexus Tooltips') in visualization to show path, size, and tokens." },
            { category: "improvement", text: "Visualization pane animates smoothly on toggle." },
            { category: "fix", text: "Resolved tooltip positioning issues within scrolling panes." },
        ]
    },
    {
        version: "v1.2.1",
        date: "2024-03-27",
        changes: [
            { category: "new", text: "Added persistent 'new' indicator icon to Version Info button (disappears after viewing changelog)." },
            { category: "improvement", text: "Added hover effect to Version Info button to reveal 'Changelogs' text." },
            { category: "fix", text: "Further refined comment stripping logic for regex literals." },
        ]
    },
    {
        version: "v1.2.0",
        date: "2024-03-26",
        changes: [
            { category: "new", text: "Added interactive 'Chrono-Flux' changelog modal." },
            { category: "improvement", text: "Enhanced comment stripping logic to handle regex literals." },
            { category: "fix", text: "Corrected icon name used for 'Strip Comments' toggle." },
            { category: "note", text: "Removed non-functional 'Format Code' option." },
        ]
    },
    {
        version: "v1.1.2",
        date: "2024-03-24",
        changes: [
            { category: "improvement", text: "Added support for alternative index formats (Tree, Markdown, JSON, List)." },
            { category: "improvement", text: "Implemented more sophisticated file separators with presets and custom templating." },
            { category: "fix", text: "Resolved padding issues in the Output Formatting panel." },
        ]
    },
    {
        version: "v1.1.1",
        date: "2024-03-22",
        changes: [
            { category: "new", text: "Added basic code transformation options: Strip Comments, Minify JS/CSS." },
            { category: "new", text: "Added Monaco Editor (VSCode Style Output)." },
            { category: "improvement", text: "Improved Accessibility." },
            { category: "fix", text: "Fixed comment stripping issues related to string literals." },
        ]
    },
    {
        version: "v1.0.0",
        date: "2024-03-20",
        changes: [
            { category: "new", text: "Initial release of CodeLLM." },
            { category: "new", text: "Core features: File/Zip loading, tree view, filtering (common, custom, size), output generation." },
            { category: "new", text: "Implemented presets and configuration management." },
            { category: "new", text: "Added Size Optimizer feature." }
        ]
    }
];

export const LAST_VIEWED_VERSION_KEY = 'CodeLLM_lastViewedVersion';

let isChangelogBuilt = false;
let currentExpandedEntry = null;

/**
 * Maps category keys to Lucide icon names and CSS classes.
 */
const categoryMap = {
    new: { icon: 'sparkles', cssClass: 'category-new' },
    fix: { icon: 'bug', cssClass: 'category-fix' },
    improvement: { icon: 'rocket', cssClass: 'category-improvement' },
    refactor: { icon: 'recycle', cssClass: 'category-improvement' },
    perf: { icon: 'gauge', cssClass: 'category-improvement' },
    note: { icon: 'alert-triangle', cssClass: 'category-note' },
    default: { icon: 'info', cssClass: 'category-other' }
};

/**
 * Builds the changelog HTML structure from data.
 */
function buildChangelog() {
    if (!ui.changelogTimeline || !changelogData || changelogData.length === 0) return;
    if (isChangelogBuilt) return;

    const timelineContainer = ui.changelogTimeline;
    timelineContainer.innerHTML = '';

    const currentVersionData = changelogData[0];
    if (ui.changelogCurrentVersion) ui.changelogCurrentVersion.textContent = currentVersionData.version;
    if (ui.changelogCurrentDate) ui.changelogCurrentDate.textContent = currentVersionData.date;

    changelogData.forEach((entry, index) => {
        const entryDiv = document.createElement('div');
        entryDiv.className = 'chrono-version-entry';
        if (index === 0) {
            entryDiv.classList.add('is-current');
        }
        entryDiv.dataset.version = entry.version;

        const nodeDiv = document.createElement('div');
        nodeDiv.className = 'chrono-version-node';
        nodeDiv.title = `View changes for ${entry.version}`;
        entryDiv.appendChild(nodeDiv);

        const headerDiv = document.createElement('div');
        headerDiv.className = 'chrono-version-header';

        const versionSpan = document.createElement('span');
        versionSpan.className = 'chrono-version-number-date';
        versionSpan.textContent = entry.version;
        headerDiv.appendChild(versionSpan);

        const dateSpan = document.createElement('span');
        dateSpan.className = 'chrono-version-date-subtle';
        dateSpan.textContent = `(${entry.date})`;
        headerDiv.appendChild(dateSpan);

        entryDiv.appendChild(headerDiv);

        const detailsDiv = document.createElement('div');
        detailsDiv.className = 'chrono-version-details';

        const changesList = document.createElement('ul');
        changesList.className = 'chrono-changes-list';

        entry.changes.forEach(change => {
            const li = document.createElement('li');

            const categoryInfo = categoryMap[change.category.toLowerCase()] || categoryMap.default;

            const iconEl = document.createElement('i');
            iconEl.className = `chrono-change-category-icon ${categoryInfo.cssClass}`;
            iconEl.setAttribute('data-lucide', categoryInfo.icon);
            li.appendChild(iconEl);

            const textSpan = document.createElement('span');
            textSpan.className = 'chrono-change-text';
            textSpan.textContent = change.text;
            li.appendChild(textSpan);

            changesList.appendChild(li);
        });

        detailsDiv.appendChild(changesList);
        entryDiv.appendChild(detailsDiv);

        headerDiv.addEventListener('click', () => toggleVersionDetails(entryDiv));
        nodeDiv.addEventListener('click', () => toggleVersionDetails(entryDiv));


        timelineContainer.appendChild(entryDiv);
    });

    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ nodes: [timelineContainer] }); }
        catch (e) { console.error("Lucide error in changelog build:", e); }
    }

    isChangelogBuilt = true;

    const currentEntryElement = timelineContainer.querySelector('.is-current');
    if (currentEntryElement) {
        toggleVersionDetails(currentEntryElement, true);
    }
}

/**
 * Toggles the visibility of a version's details.
 * @param {HTMLElement} entryElement - The .chrono-version-entry element.
 * @param {boolean} [forceExpand] - Optional flag to force expansion.
 */
function toggleVersionDetails(entryElement, forceExpand = false) {
    const isExpanded = entryElement.classList.contains('is-expanded');
    const shouldExpand = forceExpand || !isExpanded;

    if (currentExpandedEntry && currentExpandedEntry !== entryElement) {
        currentExpandedEntry.classList.remove('is-expanded');
    }

    if (shouldExpand) {
        entryElement.classList.add('is-expanded');
        currentExpandedEntry = entryElement;
        entryElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
        entryElement.classList.remove('is-expanded');
        if (currentExpandedEntry === entryElement) {
            currentExpandedEntry = null;
        }
    }
}


/**
 * Opens the changelog modal.
 */
export function openChangelogModal() {
    console.log(">>> openChangelogModal called");
    if (!ui.changelogModal) {
        console.error("openChangelogModal: Changelog modal element not found!");
        return;
    }
    playSound('modal_open');
    if (!isChangelogBuilt) {
        buildChangelog();
    }

    ui.changelogModal.classList.add('modal-visible');

    const currentLatestVersion = changelogData.length > 0 ? changelogData[0].version : null;
    if (ui.versionInfoBtn) {
        ui.versionInfoBtn.classList.remove('has-new-indicator');
        if (currentLatestVersion) {
            try { localStorage.setItem(LAST_VIEWED_VERSION_KEY, currentLatestVersion); }
            catch (e) { console.error("Failed to save last viewed version:", e); }
        }
    }

    requestAnimationFrame(() => {
        if (ui.changelogCloseBtn) ui.changelogCloseBtn.focus();
    });
}

/**
 * Closes the changelog modal.
 */
export function closeChangelogModal() {
    if (ui.changelogModal) {
        playSound('modal_close');
        ui.changelogModal.classList.remove('modal-visible');
    }
}

/**
 * Initializes changelog functionality (event listeners).
 */
export function initializeChangelog() {
    if (ui.changelogCloseBtn) {
        ui.changelogCloseBtn.addEventListener('click', closeChangelogModal);
    }
    if (ui.changelogModal) {
        const backdrop = ui.changelogModal.querySelector('.chrono-modal-backdrop');
        if (backdrop) {
            backdrop.addEventListener('click', closeChangelogModal);
        }
        ui.changelogModal.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                closeChangelogModal();
            }
        });
    }

    // Consider delaying the build until the modal is first opened for performance
    // buildChangelog();
    console.log("Changelog UI Initialized.");
}