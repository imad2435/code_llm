// File: js/ui/visualizer.js - ApexUI Quantum Canvas Logic (D3 Treemap)

import * as ui from '../uiElements.js';
import { getState, setState } from '../state.js'; // Added setState
import { formatBytes, calculateTokens } from '../utils.js'; // Removed getIconForFile (not used here)
import { updateToggleVizPaneButtonState } from '../handlers/eventListeners.js'; // Import button state updater
import { getSelectedFiles } from './treeView.js';

let svg;
let root;
let treemapLayout;
let currentMetric = 'size'; // 'size' or 'tokens'
const colorScale = d3.scaleOrdinal(d3.schemeTableau10); // Or define custom scale using theme vars

const margin = { top: 0, right: 0, bottom: 0, left: 0 };
let width = 0;
let height = 0;

/**
 * Initializes the SVG container and sets up the treemap layout.
 */
export function initializeVisualizer() {
    if (!ui.visualizationContainer) {
        console.error("Visualization container not found.");
        return;
    }

    // Ensure container is clear initially
    d3.select(ui.visualizationContainer).select("svg").remove();

    svg = d3.select(ui.visualizationContainer).append("svg")
        .attr("width", "100%")
        .attr("height", "100%")
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    // Use ResizeObserver to handle container resizing
    const resizeObserver = new ResizeObserver(entries => {
        for (let entry of entries) {
            const { width: newWidth, height: newHeight } = entry.contentRect;
            if (newWidth > 0 && newHeight > 0 && (newWidth !== width || newHeight !== height)) {
                width = newWidth - margin.left - margin.right;
                height = newHeight - margin.top - margin.bottom;
                console.log(`Visualizer resized to ${width}x${height}. Triggering update.`);
                updateVisualization(); // Re-render on resize
            }
        }
    });

    resizeObserver.observe(ui.visualizationContainer);

    console.log("Visualizer Initialized");
    // Initial render might be empty if no data yet
    updateVisualization();
}

/**
 * Prepares hierarchical data suitable for d3.treemap.
 * @param {Array} files - Array of file objects from state or selection.
 * @param {string} metric - 'size' or 'tokens'.
 * @returns {object|null} - A D3 hierarchy root node or null.
 */
function prepareTreemapData(files, metric) {
    if (!files || files.length === 0) {
        return null;
    }

    const dataMap = { name: "root", children: [] };
    const nodeMap = new Map([["root", dataMap]]);

    files.forEach(file => {
        // Ensure file has a value for the metric, otherwise skip
        const value = metric === 'tokens' ? (file.tokenCount || 0) : (file.size || 0);
        if (value <= 0) {
            return; // Skip files with no size/tokens for the treemap value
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
                    console.warn("Parent node not found for", nodePath);
                    continue; // Should not happen with root initialized
                }
                if (!parentNode.children) {
                    parentNode.children = [];
                }

                if (isLeaf) {
                    currentNode = {
                        name: part,
                        path: file.path,
                        value: value, // Use calculated value
                        originalSize: file.size || 0,
                        tokenCount: file.tokenCount || 0, // Store both metrics
                        extension: file.path.includes('.') ? file.path.split('.').pop() : ''
                    };
                    parentNode.children.push(currentNode);
                } else {
                    currentNode = { name: part, children: [], path: parts.slice(0, i + 1).join('/') };
                    parentNode.children.push(currentNode);
                    nodeMap.set(nodePath, currentNode);
                }
            }
            currentPath = nodePath;
        }
    });

    // Convert to D3 hierarchy and sum values
    try {
        const hierarchy = d3.hierarchy(dataMap)
            .sum(d => d.value) // Sum based on the chosen metric ('value' field we assigned)
            .sort((a, b) => b.value - a.value);
        return hierarchy;
    } catch (error) {
        console.error("Error creating D3 hierarchy:", error, dataMap);
        return null;
    }
}

/**
 * Renders or updates the treemap visualization.
 */
function renderTreemap() {
    if (!svg || width <= 0 || height <= 0) {
        // console.log("SVG container not ready or zero dimensions.");
        return; // Avoid rendering if dimensions aren't set
    }

    const files = getSelectedFiles(); // Get currently selected files
    const metricRadio = ui.vizControls?.querySelector('input[name="vizMetric"]:checked');
    currentMetric = metricRadio ? metricRadio.value : 'size';

    // --- Pre-calculate tokens if needed ---
    // This might be slow for many files, consider optimizing later
    if (currentMetric === 'tokens') {
        // TODO: This needs file CONTENT. getSelectedFiles only has paths/metadata.
        // We need to either:
        // 1. Fetch content here (potentially slow)
        // 2. Pre-calculate tokens during initial load/filtering and store in state/tree data
        // 3. Only visualize tokens AFTER generate is clicked (using data from Monaco?)
        console.warn("Token count visualization requires file content - currently not implemented efficiently.");
        // For now, let's fall back to size if tokens are requested but not available
        files.forEach(f => f.tokenCount = calculateTokens(f.path)); // Placeholder using path - needs fixing
        // If falling back: currentMetric = 'size';
    } else {
        files.forEach(f => f.tokenCount = 0); // Ensure field exists
    }
    // --- End Token Calculation ---


    const hierarchyData = prepareTreemapData(files, currentMetric);

    svg.selectAll("*").remove(); // Clear previous render
    const emptyStateDiv = ui.vizEmptyState; // Get reference to empty state div

    if (!hierarchyData || !hierarchyData.leaves || hierarchyData.leaves().length === 0) {
        // Show the empty state message div, hide SVG content (already cleared)
        if (emptyStateDiv) emptyStateDiv.classList.remove('hidden');
        const message = files.length === 0 ? "Select files to visualize." : "No valid data (size/tokens > 0) in selection.";
        if (emptyStateDiv) emptyStateDiv.textContent = message;
        return;
    } else {
        // Hide the empty state message div
        if (emptyStateDiv) emptyStateDiv.classList.add('hidden');
    }


    treemapLayout = d3.treemap()
        .size([width, height])
        .paddingTop(1)
        .paddingRight(1)
        .paddingInner(1) // Gap between cells
        (hierarchyData); // Apply layout to data

    const leaves = treemapLayout.leaves(); // Get only the leaf nodes (files)

    const cell = svg.selectAll("g")
        .data(leaves)
        .join("g")
        .attr("transform", d => `translate(${d.x0},${d.y0})`);

    // Add rectangles
    cell.append("rect")
        .attr("id", d => `rect-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')}`)
        .attr("class", "treemap-rect")
        .attr("width", d => d.x1 - d.x0)
        .attr("height", d => d.y1 - d.y0)
        .attr("fill", d => colorScale(d.data.extension)) // Color by extension
        .on("mouseover", handleMouseOver)
        .on("mousemove", handleMouseMove)
        .on("mouseout", handleMouseOut);

    // Add labels (only if space permits)
    cell.append("text")
        .attr("class", "treemap-label")
        .selectAll("tspan")
        .data(d => {
            const w = d.x1 - d.x0;
            const h = d.y1 - d.y0;
            // Basic check: enough space for ~2 lines?
            if (w < 30 || h < 20) return [];
            const name = d.data.name;
            const valueText = currentMetric === 'size' ? formatBytes(d.data.originalSize) : `${d.data.tokenCount || '?'} tokens`;
            return [{ text: name, dy: "1.1em", cls: "label-path" }, { text: valueText, dy: "1.2em", cls: "label-value" }];
        })
        .join("tspan")
        .attr("x", 4) // Padding
        .attr("y", (d, i) => i === 0 ? 4 : 0) // Position first line, others relative
        .attr("dy", d => d.dy)
        .attr("class", d => d.cls)
        .text(d => d.text)
        .each(function (d) { // Basic text clipping approximation
            const cellWidth = this.parentNode.previousSibling.getAttribute('width') - 8; // Width of rect - padding
            if (this.getComputedTextLength() > cellWidth) {
                let text = d.text;
                while (this.getComputedTextLength() > cellWidth && text.length > 3) {
                    text = text.slice(0, -4) + '...'; // Cut off and add ellipsis
                    this.textContent = text;
                }
                if (this.getComputedTextLength() > cellWidth) this.textContent = '...'; // Too small even for ellipsis
            }
        });


    console.log("Treemap rendered/updated.");
}

// --- Tooltip Handlers ---
const tooltip = d3.select(ui.vizTooltip);

function handleMouseOver(event, d) {
    tooltip.style("opacity", 1);
    d3.select(this).style("opacity", 0.8).style("stroke", "var(--accent-secondary)").style("stroke-width", 2);
}

function handleMouseMove(event, d) {
    const valueText = currentMetric === 'size' ? formatBytes(d.data.originalSize) : `${d.data.tokenCount || 'N/A'} tokens`;
    tooltip.html(`<strong>${d.data.path}</strong>${valueText}`)
        .style("left", (event.pageX + 15) + "px") // Position tooltip slightly offset from cursor
        .style("top", (event.pageY - 28) + "px");
}

function handleMouseOut(event, d) {
    tooltip.style("opacity", 0);
    d3.select(this).style("opacity", 1).style("stroke", "var(--bg-primary)").style("stroke-width", 1);
}


/**
 * Public function to trigger visualization update.
 */
export function updateVisualization() {
    // Only render if the pane is actually visible
    if (getState().isVisualizerVisible) {
        // Debounce or throttle this if it gets called too frequently
        // console.log("updateVisualization called");
        renderTreemap();
    } else {
        // console.log("Skipping visualization update, pane is hidden.");
    }
}

/**
 * Toggles the visibility of the Visualizer pane.
 * @param {boolean} show - True to show, false to hide.
 */
export function toggleVisualizerPane(show) {
    if (!ui.paneVisualizer || !ui.toggleVizPaneBtn) return;

    const isVisible = !ui.paneVisualizer.classList.contains('hidden');

    if (show === isVisible) return; // No change needed

    ui.paneVisualizer.classList.toggle('hidden', !show);
    setState({ isVisualizerVisible: show });
    updateToggleVizPaneButtonState(show); // Update button active state

    if (show) {
        // Trigger a render/update when pane becomes visible
        // Use setTimeout to allow CSS transition to start
        setTimeout(updateVisualization, 50);
    }

    // Optional: Trigger icon refresh if needed, though layout changes might handle it
    // if (typeof lucide !== 'undefined') {
    //    setTimeout(() => lucide.createIcons(), 50);
    // }
}