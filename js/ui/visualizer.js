// File: js/ui/visualizer.js - ApexUI Quantum Canvas Logic (D3 Treemap)

import * as ui from '../uiElements.js';
import { getState, setState } from '../state.js';
import { formatBytes, calculateTokens, getLanguageHint } from '../utils.js'; // Added getLanguageHint
// No longer need getIconForFile here
import { updateToggleVizPaneButtonState } from '../handlers/eventListeners.js';

let svg;
let root;
let treemapLayout;
let currentMetric = 'size'; // 'size' or 'tokens'
let isLegendVisible = false; // State for legend visibility

// --- Lumina Color Mapping ---
// Prioritize common web/code types with distinct theme colors
// Fallback uses variations of text/border colors
const luminaColorMap = {
    js: 'var(--accent-primary)',
    ts: 'var(--accent-secondary)', // Different blue
    jsx: 'var(--accent-primary)',
    tsx: 'var(--accent-secondary)',
    html: 'var(--success-color)', // Greenish
    css: 'var(--warning-color)', // Yellowish/Orange
    scss: 'var(--warning-color)',
    sass: 'var(--warning-color)',
    json: 'var(--text-secondary)', // Grey
    yaml: 'var(--text-secondary)',
    yml: 'var(--text-secondary)',
    md: 'var(--text-tertiary)', // Darker Grey
    py: '#4CAF50', // Specific bright green for Python example
    java: '#f0931e', // Specific orange for Java example
    sh: '#e0e1e6', // --text-primary (whiteish)
    txt: 'var(--text-tertiary)',
    // Add more specific mappings as needed
    default: 'var(--border-secondary)' // Fallback color
};

// D3 scale using the map
const luminaColorScale = (extension) => {
    const extLower = extension?.toLowerCase() || '';
    return luminaColorMap[extLower] || luminaColorMap.default;
};
// --- End Lumina Color Mapping ---


const margin = { top: 0, right: 0, bottom: 0, left: 0 };
let width = 0;
let height = 0;

/**
 * Initializes the SVG container and sets up layout, observers, and legend state.
 */
export function initializeVisualizer() {
    if (!ui.visualizationContainer) {
        console.error("Visualization container not found.");
        return;
    }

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
                // console.log(`Visualizer resized to ${width}x${height}. Triggering update.`);
                updateVisualization();
            }
        }
    });

    if (ui.visualizationContainer) {
        resizeObserver.observe(ui.visualizationContainer);
    }

    // Initialize legend state (hidden by default)
    if (ui.vizLegendContainer) {
        ui.vizLegendContainer.classList.add('hidden');
        isLegendVisible = false;
        updateToggleLegendButtonState(); // Update button visual state
    }


    console.log("Visualizer Initialized");
    updateVisualization(); // Initial render (likely empty)
}

/**
 * Prepares hierarchical data suitable for d3.treemap.
 */
function prepareTreemapData(files, metric) {
    if (!files || files.length === 0) {
        return null;
    }

    const dataMap = { name: "root", children: [] };
    const nodeMap = new Map([["root", dataMap]]);

    files.forEach(file => {
        const value = metric === 'tokens' ? (file.tokenCount || 0) : (file.size || 0);
        if (!file.path || value <= 0) { // Also check for path existence
            return;
        }

        const parts = file.path.split('/');
        let currentPath = "root";

        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            const isLeaf = i === parts.length - 1;
            const nodePath = `${currentPath}/${part}`;

            let currentNode = nodeMap.get(nodePath);

            if (!currentNode) {
                const parentNode = nodeMap.get(currentPath);
                if (!parentNode) {
                    // console.warn("Parent node not found for", nodePath); // Less verbose
                    continue;
                }
                if (!parentNode.children) {
                    parentNode.children = [];
                }

                if (isLeaf) {
                    currentNode = {
                        name: part,
                        path: file.path,
                        value: value,
                        originalSize: file.size || 0,
                        tokenCount: file.tokenCount || 0,
                        // Extract extension robustly
                        extension: file.path.includes('.') ? file.path.substring(file.path.lastIndexOf('.') + 1) : (file.path.includes('/') ? '' : file.path) // Handle no-extension files
                    };
                    parentNode.children.push(currentNode);
                } else {
                    currentNode = { name: part, children: [], path: parts.slice(0, i + 1).join('/') };
                    parentNode.children.push(currentNode);
                    nodeMap.set(nodePath, currentNode);
                }
            } else if (!isLeaf && !currentNode.children) {
                // If an existing leaf node needs to become a directory
                currentNode.children = [];
            }
            currentPath = nodePath;
        }
    });

    // Convert to D3 hierarchy and sum values
    try {
        const hierarchy = d3.hierarchy(dataMap)
            .sum(d => d.value || 0) // Ensure summing non-leaves with no value doesn't break
            .sort((a, b) => (b.value || 0) - (a.value || 0)); // Handle potential undefined values
        return hierarchy;
    } catch (error) {
        console.error("Error creating D3 hierarchy:", error, dataMap);
        return null;
    }
}

/**
 * Renders or updates the treemap visualization and its legend.
 */
function renderTreemap() {
    if (!svg || width <= 0 || height <= 0) {
        return;
    }

    const files = getState().latestProcessedContents || [];
    const metricRadio = ui.vizControls?.querySelector('input[name="vizMetric"]:checked');
    currentMetric = metricRadio ? metricRadio.value : 'size';

    // Token calculation should happen *before* calling prepareTreemapData if metric is 'tokens'
    // Assuming tokenCount is pre-populated in latestProcessedContents now
    if (currentMetric === 'tokens' && files.some(f => f.tokenCount === undefined || f.tokenCount === null)) {
        console.warn("Token counts missing in processed data for visualization.");
        // Potentially fall back to size or show error/warning in visualization
    }

    const hierarchyData = prepareTreemapData(files, currentMetric);

    svg.selectAll("*").remove(); // Clear previous render
    const emptyStateDiv = ui.vizEmptyState;

    if (!hierarchyData || !hierarchyData.leaves || hierarchyData.leaves().length === 0) {
        if (emptyStateDiv) {
            emptyStateDiv.classList.remove('hidden');
            const message = files.length === 0 ? "Generate output to visualize data." : "No data (size/tokens > 0) in selection.";
            emptyStateDiv.textContent = message;
        }
        updateLegend([]); // Clear legend
        return;
    } else {
        if (emptyStateDiv) emptyStateDiv.classList.add('hidden');
    }

    treemapLayout = d3.treemap()
        .size([width, height])
        .paddingTop(1)
        .paddingRight(1)
        .paddingInner(1)
        (hierarchyData);

    const leaves = treemapLayout.leaves();
    const uniqueExtensions = Array.from(new Set(leaves.map(d => d.data.extension || 'other')));
    updateLegend(uniqueExtensions); // Update legend with used extensions


    const cell = svg.selectAll("g")
        .data(leaves)
        .join("g")
        .attr("transform", d => `translate(${d.x0},${d.y0})`);

    cell.append("rect")
        .attr("id", d => `rect-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')}`)
        .attr("class", "treemap-rect")
        .attr("width", d => Math.max(0, d.x1 - d.x0)) // Ensure non-negative width/height
        .attr("height", d => Math.max(0, d.y1 - d.y0))
        .attr("fill", d => luminaColorScale(d.data.extension)) // Use Lumina color scale
        .attr("data-extension", d => d.data.extension || 'other') // For legend interaction
        .on("mouseover", handleMouseOver)
        .on("mousemove", handleMouseMove)
        .on("mouseout", handleMouseOut);

    cell.append("text")
        .attr("class", "treemap-label")
        .attr('clip-path', d => `url(#clip-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')})`) // Clip text to rect
        .selectAll("tspan")
        .data(d => {
            const w = d.x1 - d.x0;
            const h = d.y1 - d.y0;
            if (w < 35 || h < 25) return []; // Need more space for two lines
            const name = d.data.name;
            const valueText = currentMetric === 'size' ? formatBytes(d.data.originalSize) : `${(d.data.tokenCount || 0).toLocaleString()} tk`;
            return [{ text: name, dy: "0.9em", cls: "label-path" }, { text: valueText, dy: "1.1em", cls: "label-value" }];
        })
        .join("tspan")
        .attr("x", 4)
        .attr("y", (d, i) => i === 0 ? 8 : 0) // Adjust y positioning
        .attr("dy", d => d.dy)
        .attr("class", d => d.cls)
        .text(d => d.text);


    // Add clipPaths for text
    svg.append("defs")
        .selectAll("clipPath")
        .data(leaves)
        .join("clipPath")
        .attr("id", d => `clip-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')}`)
        .append("rect")
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0));

    // console.log("Treemap rendered/updated.");
}

// --- Tooltip Handlers ---
const tooltip = d3.select(ui.vizTooltip);

function handleMouseOver(event, d) {
    tooltip.style("opacity", 1);
    d3.select(this).style("opacity", 0.75).style("stroke", "var(--accent-secondary)").style("stroke-width", 1.5);
}

function handleMouseMove(event, d) {
    const sizeText = `Size: ${formatBytes(d.data.originalSize || 0)}`;
    const tokenText = `Tokens: ${(d.data.tokenCount || 0).toLocaleString()}`;

    // --- New Positioning Logic ---
    // Use clientX/clientY relative to the viewport
    // Get viewport dimensions
    const winWidth = window.innerWidth;
    const winHeight = window.innerHeight;

    // Estimate tooltip size (this might need adjustment based on content/CSS)
    const tooltipWidth = tooltip.node().offsetWidth || 200; // Use actual or estimated width
    const tooltipHeight = tooltip.node().offsetHeight || 50; // Use actual or estimated height

    // Calculate initial position (offset from cursor)
    let left = event.clientX + 15;
    let top = event.clientY - 28;

    // Adjust position if tooltip would go off-screen
    if (left + tooltipWidth > winWidth) {
        left = event.clientX - tooltipWidth - 15; // Flip to left of cursor
    }
    if (top < 0) {
        top = event.clientY + 15; // Flip below cursor
    }
    if (top + tooltipHeight > winHeight) {
        top = event.clientY - tooltipHeight - 15; // Adjust upwards if still off bottom
    }
    // --- End New Positioning Logic ---


    tooltip.html(`<strong>${d.data.path}</strong>${sizeText}<br>${tokenText}`)
        .style("left", left + "px")
        .style("top", top + "px");
}

function handleMouseOut(event, d) {
    tooltip.style("opacity", 0);
    d3.select(this).style("opacity", 1).style("stroke", "var(--bg-primary)").style("stroke-width", 0.5);
}

// --- Legend Logic ---

/**
 * Updates the legend based on currently displayed extensions.
 * @param {string[]} extensions - Array of unique extensions currently visible.
 */
function updateLegend(extensions) {
    if (!ui.vizLegendContainer) return;
    const container = ui.vizLegendContainer;
    container.innerHTML = ''; // Clear existing legend

    if (!extensions || extensions.length === 0) {
        return; // No legend needed if no data
    }

    // Sort extensions alphabetically, handle 'other' specifically if needed
    extensions.sort((a, b) => a.localeCompare(b));

    extensions.forEach(ext => {
        const item = document.createElement('div');
        item.className = 'viz-legend-item';
        item.dataset.extension = ext;

        const swatch = document.createElement('div');
        swatch.className = 'viz-legend-swatch';
        swatch.style.backgroundColor = luminaColorScale(ext); // Use actual color style
        item.appendChild(swatch);

        const label = document.createElement('span');
        label.className = 'viz-legend-label';
        label.textContent = ext || 'other'; // Display 'other' if ext is empty
        item.appendChild(label);

        // Add interaction
        item.addEventListener('click', () => handleLegendItemClick(ext));
        item.addEventListener('mouseover', () => handleLegendItemHover(ext, true));
        item.addEventListener('mouseout', () => handleLegendItemHover(ext, false));


        container.appendChild(item);
    });
}

/** Handles clicking on a legend item */
function handleLegendItemClick(extension) {
    console.log("Legend clicked:", extension);
    // Implement behavior: e.g., filter tree view, toggle selection, etc.
    // For now, just highlight in the viz
    highlightVizItems(extension);
}

/** Handles hovering over a legend item */
function handleLegendItemHover(extension, isHovering) {
    highlightVizItems(extension, isHovering);
}

/** Highlights/de-highlights treemap items corresponding to an extension */
function highlightVizItems(extension, makeHighlighted = true) {
    if (!svg) return;
    svg.selectAll(".treemap-rect")
        .transition().duration(150)
        .style("opacity", d => {
            const rectExt = d.data.extension || 'other';
            if (makeHighlighted) {
                return rectExt === extension ? 1 : 0.3; // Highlight selected, dim others
            } else {
                return 1; // Reset all to full opacity
            }
        })
        .style("stroke-width", d => {
            const rectExt = d.data.extension || 'other';
            if (makeHighlighted) {
                return rectExt === extension ? 1.5 : 0.5;
            } else {
                return 0.5; // Reset all stroke width
            }
        });
}

/** Toggles the visibility of the legend */
export function toggleLegend() {
    if (!ui.vizLegendContainer) return;
    isLegendVisible = !isLegendVisible;
    ui.vizLegendContainer.classList.toggle('hidden', !isLegendVisible);
    updateToggleLegendButtonState(); // Update button visual state
}

/** Updates the visual state of the legend toggle button */
function updateToggleLegendButtonState() {
    if (ui.toggleVizLegendBtn) {
        ui.toggleVizLegendBtn.classList.toggle('active', isLegendVisible);
        ui.toggleVizLegendBtn.title = isLegendVisible ? "Hide Legend" : "Show Legend";
    }
}

// --- Public Update/Toggle Functions ---

/** Public function to trigger visualization update. */
export function updateVisualization() {
    if (getState().isVisualizerVisible) {
        renderTreemap();
    }
}

/** Toggles the visibility of the Visualizer pane. */
export function toggleVisualizerPane(show) {
    if (!ui.paneVisualizer || !ui.toggleVizPaneBtn) return;
    const isVisible = !ui.paneVisualizer.classList.contains('hidden');
    if (show === isVisible) return;

    ui.paneVisualizer.classList.toggle('hidden', !show);
    setState({ isVisualizerVisible: show });
    updateToggleVizPaneButtonState(show); // Update main toggle state

    if (show) {
        // Trigger a render/update when pane becomes visible
        setTimeout(updateVisualization, 50); // Allow transition
        // Ensure legend state matches on show
        if (ui.vizLegendContainer) ui.vizLegendContainer.classList.toggle('hidden', !isLegendVisible);
        updateToggleLegendButtonState();

    } else {
        // Ensure legend is hidden when pane hides
        if (ui.vizLegendContainer) ui.vizLegendContainer.classList.add('hidden');
    }
}