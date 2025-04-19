// File: js/ui/visualizer.js

import * as ui from '../uiElements.js';
import { getState, setState } from '../state.js';
import { formatBytes, calculateTokens, getLanguageHint } from '../utils.js';
import { updateToggleVizPaneButtonState } from '../handlers/eventListeners.js';

let svg;          // The main SVG container group <g>
let root;         // D3 hierarchy root node
let treemapLayout;// D3 treemap layout function
let currentMetric = 'size';
let isLegendVisible = false;
let currentHoverTimeout = null; // Timeout ID for particle cleanup

// --- Color Mapping ---
const luminaColorMap = {
    // JS/TS Family
    js: 'var(--dv-color-js-ts)',
    ts: 'var(--dv-color-js-ts)',
    mjs: 'var(--dv-color-js-ts)',
    cjs: 'var(--dv-color-js-ts)',
    // Frontend Frameworks/Libs (React/Vue/Svelte)
    jsx: 'var(--dv-color-frontend-fw)',
    tsx: 'var(--dv-color-frontend-fw)',
    vue: 'var(--dv-color-frontend-fw)', // Add Vue
    svelte: 'var(--dv-color-frontend-fw)', // Add Svelte
    // HTML / Markup
    html: 'var(--dv-color-markup)',
    htm: 'var(--dv-color-markup)',
    xml: 'var(--dv-color-markup)',
    // Styling
    css: 'var(--dv-color-styling)',
    scss: 'var(--dv-color-styling)',
    sass: 'var(--dv-color-styling)',
    less: 'var(--dv-color-styling)',
    // Scripting (Python, Ruby, PHP, Shell)
    py: 'var(--dv-color-scripting)',
    rb: 'var(--dv-color-scripting)',
    php: 'var(--dv-color-scripting)',
    sh: 'var(--dv-color-scripting)',
    bash: 'var(--dv-color-scripting)',
    zsh: 'var(--dv-color-scripting)',
    pl: 'var(--dv-color-scripting)', // Perl
    lua: 'var(--dv-color-scripting)', // Lua
    // Backend / Compiled Languages
    java: 'var(--dv-color-backend-compiled)',
    kt: 'var(--dv-color-backend-compiled)', // Kotlin
    kts: 'var(--dv-color-backend-compiled)',
    scala: 'var(--dv-color-backend-compiled)',
    cs: 'var(--dv-color-backend-compiled)', // C#
    go: 'var(--dv-color-backend-compiled)',
    rs: 'var(--dv-color-backend-compiled)', // Rust
    c: 'var(--dv-color-backend-compiled)',
    h: 'var(--dv-color-backend-compiled)',
    cpp: 'var(--dv-color-backend-compiled)',
    hpp: 'var(--dv-color-backend-compiled)',
    swift: 'var(--dv-color-backend-compiled)',
    dart: 'var(--dv-color-backend-compiled)',
    // Config / Data / System
    json: 'var(--dv-color-config-data)',
    yaml: 'var(--dv-color-config-data)',
    yml: 'var(--dv-color-config-data)',
    toml: 'var(--dv-color-config-data)',
    sql: 'var(--dv-color-config-data)',
    csv: 'var(--dv-color-config-data)',
    env: 'var(--dv-color-config-data)',
    lock: 'var(--dv-color-config-data)',
    dockerfile: 'var(--dv-color-system)', // System specific
    gitignore: 'var(--dv-color-config-data)',
    npmignore: 'var(--dv-color-config-data)',
    dockerignore: 'var(--dv-color-config-data)',
    // Docs / Text
    md: 'var(--dv-color-docs-text)',
    rst: 'var(--dv-color-docs-text)',
    txt: 'var(--dv-color-docs-text)',
    // Default Fallback
    default: 'var(--dv-color-other)'
};

// The luminaColorScale function remains the same, it just uses the new map
const luminaColorScale = (extension) => {
    const extLower = extension?.toLowerCase() || '';
    return luminaColorMap[extLower] || luminaColorMap.default;
};

// --- D3 Setup ---
const margin = { top: 0, right: 0, bottom: 0, left: 0 };
let width = 0;
let height = 0;
const transitionDuration = 500; // ms for animations

/**
 * Initializes the SVG container and sets up layout, observers, and legend state.
 */
export function initializeVisualizer() {
    if (!ui.visualizationContainer) { console.error("Visualization container not found."); return; }

    d3.select(ui.visualizationContainer).select("svg").remove(); // Clear previous

    svg = d3.select(ui.visualizationContainer).append("svg")
        .attr("width", "100%")
        .attr("height", "100%")
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    const resizeObserver = new ResizeObserver(entries => {
        for (let entry of entries) {
            const { width: newWidth, height: newHeight } = entry.contentRect;
            if (newWidth > 0 && newHeight > 0 && (newWidth !== width || newHeight !== height)) {
                width = newWidth - margin.left - margin.right;
                height = newHeight - margin.top - margin.bottom;
                console.log(`Viz Resized: ${width}x${height}`);
                updateVisualization(); // Trigger redraw on resize
            }
        }
    });

    if (ui.visualizationContainer) {
        resizeObserver.observe(ui.visualizationContainer);
        // Initial size calculation
        const initialRect = ui.visualizationContainer.getBoundingClientRect();
        width = initialRect.width - margin.left - margin.right;
        height = initialRect.height - margin.top - margin.bottom;
    }

    if (ui.vizLegendContainer) {
        ui.vizLegendContainer.classList.add('hidden');
        isLegendVisible = false;
        updateToggleLegendButtonState();
    }

    console.log("Visualizer Initialized");
    updateVisualization(); // Initial render (likely empty)
}

/**
 * Prepares hierarchical data suitable for d3.treemap. (No changes needed here)
 */
function prepareTreemapData(files, metric) {
    if (!files || files.length === 0) return null;
    const dataMap = { name: "root", children: [] };
    const nodeMap = new Map([["root", dataMap]]);
    files.forEach(file => {
        const value = metric === 'tokens' ? (file.tokenCount || 0) : (file.size || 0);
        if (!file.path || value <= 0) return;
        const parts = file.path.split('/'); let currentPath = "root";
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i]; const isLeaf = i === parts.length - 1; const nodePath = `${currentPath}/${part}`;
            let currentNode = nodeMap.get(nodePath);
            if (!currentNode) {
                const parentNode = nodeMap.get(currentPath); if (!parentNode) continue; if (!parentNode.children) parentNode.children = [];
                if (isLeaf) {
                    currentNode = {
                        name: part, path: file.path, value: value, originalSize: file.size || 0, tokenCount: file.tokenCount || 0, loc: file.loc || 0, languageHint: file.languageHint || '', contentSnippet: file.contentSnippet || '', isBinary: file.isBinary || false, isError: file.isError || false,
                        extension: file.path.includes('.') ? file.path.substring(file.path.lastIndexOf('.') + 1) : (file.path.includes('/') ? '' : file.path)
                    };
                    parentNode.children.push(currentNode);
                } else {
                    currentNode = { name: part, children: [], path: parts.slice(0, i + 1).join('/') };
                    parentNode.children.push(currentNode); nodeMap.set(nodePath, currentNode);
                }
            } else if (!isLeaf && !currentNode.children) currentNode.children = [];
            currentPath = nodePath;
        }
    });
    try {
        const hierarchy = d3.hierarchy(dataMap).sum(d => d.value || 0).sort((a, b) => (b.value || 0) - (a.value || 0));
        return hierarchy;
    } catch (error) { console.error("Error creating D3 hierarchy:", error, dataMap); return null; }
}

/**
 * Renders or updates the treemap visualization and its legend using D3 transitions.
 */
function renderTreemap() {
    if (!svg || width <= 0 || height <= 0) { console.log("SVG not ready or zero dimensions."); return; }

    const files = getState().latestProcessedContents || [];
    const metricRadio = ui.vizControls?.querySelector('input[name="vizMetric"]:checked');
    currentMetric = metricRadio ? metricRadio.value : 'size';

    const hierarchyData = prepareTreemapData(files, currentMetric);
    const emptyStateDiv = ui.vizEmptyState;

    // Clear previous clipPaths Defs before rendering new ones
    svg.select("defs").remove();

    if (!hierarchyData || !hierarchyData.leaves || hierarchyData.leaves().length === 0) {
        if (emptyStateDiv) {
            emptyStateDiv.classList.remove('hidden');
            const message = files.length === 0 ? "Generate output to visualize data." : "No data (size/tokens > 0) in selection.";
            emptyStateDiv.textContent = message;
        }
        // Clear existing cells if data is empty
        svg.selectAll("g.treemap-cell").transition().duration(transitionDuration).style("opacity", 0).remove();
        updateLegend([]);
        return;
    } else {
        if (emptyStateDiv) emptyStateDiv.classList.add('hidden');
    }

    // Update the treemap layout function size
    treemapLayout = d3.treemap().size([width, height]).paddingTop(1).paddingRight(1).paddingInner(1);
    root = treemapLayout(hierarchyData); // Apply layout to get coordinates

    const leaves = root.leaves();
    const uniqueExtensions = Array.from(new Set(leaves.map(d => d.data.extension || 'other')));
    updateLegend(uniqueExtensions); // Update legend based on current leaves

    // --- D3 Enter/Update/Exit Pattern ---
    const cellGroups = svg.selectAll("g.treemap-cell")
        .data(leaves, d => d.data.path); // Use path as key

    // Exit old cells
    cellGroups.exit()
        .transition().duration(transitionDuration)
        .attr("transform", d => `translate(${d.x0 + (d.x1 - d.x0) / 2}, ${d.y0 + (d.y1 - d.y0) / 2}) scale(0)`) // Shrink to center
        .style("opacity", 0)
        .remove();

    // Enter new cells
    const cellEnter = cellGroups.enter().append("g")
        .attr("class", "treemap-cell")
        // Start at center of parent or initial position, transparent
        .attr("transform", d => `translate(${d.x0 + (d.x1 - d.x0) / 2}, ${d.y0 + (d.y1 - d.y0) / 2}) scale(0)`) // Start shrunk at center
        .style("opacity", 0);

    // Append rects to new cells
    cellEnter.append("rect")
        .attr("id", d => `rect-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')}`)
        .attr("class", "treemap-rect")
        .attr("fill", d => luminaColorScale(d.data.extension))
        .attr("data-extension", d => d.data.extension || 'other')
        .attr("width", d => Math.max(0, d.x1 - d.x0)) // Initial width (will transition)
        .attr("height", d => Math.max(0, d.y1 - d.y0)); // Initial height (will transition)

    // Append text labels to new cells
    cellEnter.append("text")
        .attr("class", "treemap-label")
        .attr('clip-path', d => `url(#clip-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')})`) // Reference clip path
        .selectAll("tspan")
        .data(d => {
            const name = d.data.name;
            const valueText = currentMetric === 'size' ? formatBytes(d.data.originalSize) : `${(d.data.tokenCount || 0).toLocaleString()} tk`;
            return [{ text: name, dy: "0.9em", cls: "label-path" }, { text: valueText, dy: "1.1em", cls: "label-value" }];
        })
        .join("tspan")
        .attr("x", 4)
        .attr("y", (d, i) => i === 0 ? 8 : 0)
        .attr("dy", d => d.dy)
        .attr("class", d => d.cls)
        .text(d => d.text)
        .style("opacity", 0); // Start labels transparent


    // Merge enter and update selections
    const cellUpdate = cellEnter.merge(cellGroups);

    // Apply transitions to update position, size, and opacity
    cellUpdate.transition().duration(transitionDuration)
        .attr("transform", d => `translate(${d.x0},${d.y0}) scale(1)`) // Move to final position and scale up
        .style("opacity", 1);

    // Update rect sizes and fill
    cellUpdate.select("rect")
        .transition().duration(transitionDuration)
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0))
        .attr("fill", d => luminaColorScale(d.data.extension)); // Update color if needed

    // Update text labels (fade in)
    cellUpdate.select("text").selectAll("tspan")
        .data(d => { // Rebind data in case value changed
            const w = d.x1 - d.x0; const h = d.y1 - d.y0;
            // Hide text if cell is too small AFTER transition
            if (w < 35 || h < 25) return [];
            const name = d.data.name;
            const valueText = currentMetric === 'size' ? formatBytes(d.data.originalSize) : `${(d.data.tokenCount || 0).toLocaleString()} tk`;
            return [{ text: name, dy: "0.9em", cls: "label-path" }, { text: valueText, dy: "1.1em", cls: "label-value" }];
        })
        .join(
            enter => enter.append("tspan") // Handle entering tspans if structure changed drastically
                .attr("x", 4).attr("y", (d, i) => i === 0 ? 8 : 0).attr("dy", d => d.dy).attr("class", d => d.cls).text(d => d.text).style("opacity", 0),
            update => update // Update existing tspans
                .attr("x", 4).attr("y", (d, i) => i === 0 ? 8 : 0).attr("dy", d => d.dy).attr("class", d => d.cls).text(d => d.text),
            exit => exit.remove() // Remove unused tspans
        )
        .transition().duration(transitionDuration / 2).delay(transitionDuration / 2) // Delay fade in
        .style("opacity", 1);


    // Add hover/tooltip listeners to updated cells (including newly entered ones)
    cellUpdate
        .on("mouseover", handleMouseOver)
        .on("mousemove", handleMouseMove)
        .on("mouseout", handleMouseOut);

    // Define ClipPaths (needs to be updated for entering elements too)
    svg.append("defs")
        .selectAll("clipPath")
        .data(leaves, d => d.data.path) // Use key function
        .join("clipPath")
        .attr("id", d => `clip-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')}`)
        .append("rect") // Append rect immediately
        // Set initial size for entering elements (optional, might not be needed if clipPath itself transitions)
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0))
        .transition().duration(transitionDuration) // Apply transition
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0));

}

// --- Tooltip & Hover Handlers ---
const tooltip = d3.select(ui.vizTooltip);

/** Creates a particle burst effect */
function createParticleBurst(container, count, width, height, color) {
    // console.log(`Burst: ${count} particles`); // DEBUG
    // Ensure count is reasonable
    const particleCount = Math.min(50, Math.max(3, Math.round(count))); // Min 3, Max 50 particles

    for (let i = 0; i < particleCount; i++) {
        const particle = document.createElement('div');
        particle.className = 'hover-particle';
        particle.style.backgroundColor = color; // Use cell color

        // Start near the bottom-center of the cell
        const startX = (width * (0.4 + Math.random() * 0.2)); // Centered horizontally +/- 10%
        const startY = (height * (0.8 + Math.random() * 0.15)); // Near bottom +/- 7.5%
        particle.style.left = `${startX}px`;
        particle.style.top = `${startY}px`;

        // Random animation delay
        particle.style.animationDelay = `${Math.random() * 0.2}s`;

        container.appendChild(particle);

        // Remove particle after animation ends
        particle.addEventListener('animationend', () => {
            particle.remove();
        });
    }
}

function handleMouseOver(event, d) {
    // Clear any previous timeout to avoid premature removal
    clearTimeout(currentHoverTimeout);

    const cellElement = event.currentTarget; // The <g> element
    const rectElement = cellElement.querySelector('.treemap-rect');

    tooltip.style("opacity", 1);
    // Add 3D effect class to the rect
    if (rectElement) {
        rectElement.classList.add('treemap-rect-hover-effect');
    }
    // Add hover effect to the parent 'g' for label opacity change
    cellElement.classList.add('treemap-cell-hover-effect');


    // --- Particle Burst ---
    // Remove previous particle container if exists
    const existingContainer = cellElement.querySelector('.particle-container');
    if (existingContainer) existingContainer.remove();

    // Create new particle container
    const particleContainer = document.createElement('div');
    particleContainer.className = 'particle-container';
    // Insert the container within the <g> element
    cellElement.appendChild(particleContainer);

    // Determine particle count based on metric value (log scale or similar)
    const value = d.value || 0;
    // Simple scaling - adjust as needed for better visual representation
    const particleCount = Math.log10(value + 1) * 5 + 3;
    const cellColor = rectElement ? rectElement.getAttribute('fill') : 'var(--accent-primary)';
    createParticleBurst(particleContainer, particleCount, d.x1 - d.x0, d.y1 - d.y0, cellColor);

    // Set timeout to remove the particle container after a duration
    // Needs to be longer than particle animation + delay
    currentHoverTimeout = setTimeout(() => {
        if (particleContainer) particleContainer.remove();
    }, 800 + 200); // animation duration + max delay
}

function handleMouseMove(event, d) {
    // Tooltip logic remains the same as before
    const path = d.data.path || 'N/A';
    const sizeText = `Size: ${formatBytes(d.data.originalSize || 0)}`;
    const tokenText = `Tokens: ${(d.data.tokenCount || 0).toLocaleString()}`;
    const locText = `LoC: ${(d.data.loc || 0).toLocaleString()}`;
    const langText = `Lang: ${d.data.languageHint || 'unknown'}`;
    const snippet = d.data.contentSnippet || '';
    const langClass = d.data.languageHint ? `language-${d.data.languageHint}` : '';

    let tooltipHTML = `<strong>${path}</strong>`;
    tooltipHTML += `${sizeText}<br>${tokenText}<br>${locText}<br>${langText}`;

    if (snippet && !d.data.isBinary && !d.data.isError) {
        const escapedSnippet = snippet.replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
        tooltipHTML += `<pre class="tooltip-snippet"><code class="${langClass}">${escapedSnippet}</code></pre>`;
    } else if (d.data.isBinary) { tooltipHTML += `<span class="tooltip-binary">[Binary File]</span>`; }
    else if (d.data.isError) { tooltipHTML += `<span class="tooltip-error">[Error Reading]</span>`; }

    // Positioning logic (same as before)
    const winWidth = window.innerWidth; const winHeight = window.innerHeight;
    const tooltipNode = tooltip.node();
    tooltipNode.style.opacity = '0'; tooltipNode.style.display = 'block';
    const tooltipWidth = tooltipNode.offsetWidth; const tooltipHeight = tooltipNode.offsetHeight;
    tooltipNode.style.display = ''; tooltipNode.style.opacity = '';
    let left = event.clientX + 15; let top = event.clientY - 28;
    if (left + tooltipWidth > winWidth - 10) { left = event.clientX - tooltipWidth - 15; }
    if (left < 10) { left = 10; }
    if (top < 10) { top = event.clientY + 15; }
    if (top + tooltipHeight > winHeight - 10) { top = event.clientY - tooltipHeight - 15; if (top < 10) top = 10; }

    tooltip.html(tooltipHTML).style("left", left + "px").style("top", top + "px").style("opacity", 1);
}

function handleMouseOut(event, d) {
    // Clear timeout to prevent removal if mouse re-enters quickly
    clearTimeout(currentHoverTimeout);

    const cellElement = event.currentTarget;
    const rectElement = cellElement.querySelector('.treemap-rect');
    const particleContainer = cellElement.querySelector('.particle-container');

    tooltip.style("opacity", 0);
    // Remove 3D effect class
    if (rectElement) {
        rectElement.classList.remove('treemap-rect-hover-effect');
    }
    // Remove cell hover effect for label
    cellElement.classList.remove('treemap-cell-hover-effect');


    // Remove particle container immediately on mouse out
    if (particleContainer) {
        particleContainer.remove();
    }
}


// --- Legend Logic ---

/**
 * Updates the legend based on currently displayed extensions.
 */
function updateLegend(extensions) {
    if (!ui.vizLegendContainer) return;
    const container = ui.vizLegendContainer;
    container.innerHTML = ''; // Clear existing

    if (!extensions || extensions.length === 0) { return; }

    extensions.sort((a, b) => a.localeCompare(b));

    extensions.forEach(ext => {
        const item = document.createElement('div');
        item.className = 'viz-legend-item';
        item.dataset.extension = ext;

        const swatch = document.createElement('div');
        swatch.className = 'viz-legend-swatch';
        swatch.style.backgroundColor = luminaColorScale(ext);
        item.appendChild(swatch);

        const label = document.createElement('span');
        label.className = 'viz-legend-label';
        label.textContent = ext || 'other'; // Display 'other' if ext is empty
        item.appendChild(label);

        item.addEventListener('click', () => handleLegendItemClick(ext));
        item.addEventListener('mouseover', () => handleLegendItemHover(ext, true));
        item.addEventListener('mouseout', () => handleLegendItemHover(ext, false));

        container.appendChild(item);
    });

    // Render Lucide icons if needed within legend items (if any were added)
    if (typeof lucide !== 'undefined') {
        try { lucide.createIcons({ nodes: container.querySelectorAll('[data-lucide]') }); }
        catch (e) { console.error("Lucide error updating legend icons:", e); }
    }
}

/** Highlights/dims treemap items based on legend interaction */
function handleLegendItemClick(extension) {
    // Could potentially toggle a filter state here in the future
    console.log("Legend clicked:", extension);
    // For now, just highlight
    highlightVizItemsByExtension(extension, true); // Persist highlight on click
}

/** Highlights/dims treemap items based on legend interaction */
function handleLegendItemHover(extension, isHovering) {
    highlightVizItemsByExtension(extension, isHovering);
}

/** Applies visual highlight/dimming to treemap rectangles */
function highlightVizItemsByExtension(targetExtension, makeHighlighted) {
    if (!svg) return;
    svg.selectAll(".treemap-rect")
        .transition().duration(150)
        .style("opacity", d => {
            const rectExt = d.data.extension || 'other';
            if (makeHighlighted) {
                return rectExt === targetExtension ? 1 : 0.3; // Highlight target, dim others
            } else {
                return 1; // Restore all to full opacity
            }
        });
    // Optional: Also dim/highlight labels
    svg.selectAll(".treemap-label")
        .transition().duration(150)
        .style("opacity", d => {
            const rectExt = d.data.extension || 'other';
            if (makeHighlighted) {
                return rectExt === targetExtension ? 1 : 0.3;
            } else {
                // Only show label if cell is large enough
                const w = d.x1 - d.x0; const h = d.y1 - d.y0;
                return (w < 35 || h < 25) ? 0 : 1;
            }
        });

}


/** Toggles the visibility of the legend */
export function toggleLegend() {
    if (!ui.vizLegendContainer) return;
    isLegendVisible = !isLegendVisible;
    ui.vizLegendContainer.classList.toggle('hidden', !isLegendVisible);
    updateToggleLegendButtonState();
}

/** Updates the legend toggle button's appearance */
function updateToggleLegendButtonState() {
    if (ui.toggleVizLegendBtn) {
        ui.toggleVizLegendBtn.classList.toggle('active', isLegendVisible);
        ui.toggleVizLegendBtn.title = isLegendVisible ? "Hide Legend" : "Show Legend";
    }
}

/** Main function to update the visualization (called on data/metric change) */
export function updateVisualization() {
    if (getState().isVisualizerVisible) {
        console.log("Updating visualization...");
        renderTreemap(); // Call the D3 rendering function
    } else {
        console.log("Visualization update skipped: Pane not visible.");
    }
}

/** Toggles the visibility and layout of the Visualizer pane. */
export async function toggleVisualizerPane(show) {
    // ... (Keep the existing toggleVisualizerPane logic from the previous correct version) ...
    // ... (It handles storing/restoring sizes and calling updateVisualization) ...
    console.log(`>>> toggleVisualizerPane called with show=${show}`);
    const { paneNavigator, paneCommandCenter, panePreview, paneVisualizer, toggleVizPaneBtn } = ui;
    if (!paneVisualizer || !toggleVizPaneBtn || !paneNavigator || !paneCommandCenter || !panePreview) {
        console.error("toggleVisualizerPane: Missing required UI pane elements!");
        return;
    }
    const currentIsHidden = paneVisualizer.classList.contains('hidden');
    const targetIsHidden = !show;

    console.log(`   Current hidden state: ${currentIsHidden}, Target hidden state: ${targetIsHidden}`);

    if (currentIsHidden === targetIsHidden) {
        console.log("   No change needed, returning.");
        return;
    }

    const panes = [paneNavigator, paneCommandCenter, panePreview, paneVisualizer];

    if (show) {
        console.log("   Showing Visualizer: Storing previous sizes and applying equal width.");
        if (getState().previousPaneSizes === null) {
            const currentSizes = {
                navigator: paneNavigator.style.flexBasis || getComputedStyle(paneNavigator).flexBasis,
                command: paneCommandCenter.style.flexBasis || getComputedStyle(paneCommandCenter).flexBasis,
                preview: panePreview.style.flexBasis || getComputedStyle(panePreview).flexBasis,
                commandGrow: paneCommandCenter.style.flexGrow || getComputedStyle(paneCommandCenter).flexGrow,
            };
            setState({ previousPaneSizes: currentSizes });
            console.log("   Stored previous sizes:", currentSizes);
        } else {
            console.log("   Previous sizes already stored, not overwriting.");
        }

        paneVisualizer.style.removeProperty('opacity');
        paneVisualizer.style.removeProperty('flex');
        paneVisualizer.style.removeProperty('width');
        paneVisualizer.style.removeProperty('min-width');

        panes.forEach(pane => {
            pane.style.transition = 'flex-basis 0.4s ease-out';
            pane.style.flexBasis = '25%';
            pane.style.flexGrow = '1';
            pane.style.flexShrink = '1';
        });

        paneVisualizer.classList.remove('hidden');
        setState({ isVisualizerVisible: show });
        updateToggleVizPaneButtonState(show);

        setTimeout(updateVisualization, 50); // Use the main update function now
        if (ui.vizLegendContainer) ui.vizLegendContainer.classList.toggle('hidden', !isLegendVisible);
        updateToggleLegendButtonState();

    } else {
        console.log("   Hiding Visualizer: Restoring previous sizes.");
        const storedSizes = getState().previousPaneSizes;

        paneVisualizer.classList.add('hidden');
        setState({ isVisualizerVisible: show });
        updateToggleVizPaneButtonState(show);
        if (ui.vizLegendContainer) ui.vizLegendContainer.classList.add('hidden');

        if (storedSizes) {
            console.log("   Restoring sizes from state:", storedSizes);
            paneNavigator.style.flexBasis = storedSizes.navigator;
            paneCommandCenter.style.flexBasis = storedSizes.command;
            panePreview.style.flexBasis = storedSizes.preview;

            paneNavigator.style.flexGrow = '0'; paneNavigator.style.flexShrink = '0';
            paneCommandCenter.style.flexGrow = storedSizes.commandGrow || '1'; paneCommandCenter.style.flexShrink = '0';
            panePreview.style.flexGrow = '0'; panePreview.style.flexShrink = '0';

            setState({ previousPaneSizes: null });
        } else {
            console.warn("   No previous sizes stored, resetting layout to default.");
            const { resetPaneLayout } = await import('./resizablePanes.js');
            resetPaneLayout();
        }
    }

    const editorInstance = getState().monacoEditorInstance;
    if (editorInstance && typeof editorInstance.layout === 'function') {
        setTimeout(() => {
            if (getState().monacoEditorInstance) {
                getState().monacoEditorInstance.layout();
                console.log("   Triggered Monaco layout update.");
            }
        }, 450);
    }
}