// File: js/ui/visualizer.js

import * as ui from '../uiElements.js';
import { getState, setState } from '../state.js';
import { formatBytes, calculateTokens, getLanguageHint } from '../utils.js';
import { updateToggleVizPaneButtonState } from '../handlers/eventListeners.js';

let svg;
let root;
let treemapLayout;
let currentMetric = 'size';
let isLegendVisible = false;

const luminaColorMap = {
    js: 'var(--accent-primary)',
    ts: 'var(--accent-secondary)',
    jsx: 'var(--accent-primary)',
    tsx: 'var(--accent-secondary)',
    html: 'var(--success-color)',
    css: 'var(--warning-color)',
    scss: 'var(--warning-color)',
    sass: 'var(--warning-color)',
    json: 'var(--text-secondary)',
    yaml: 'var(--text-secondary)',
    yml: 'var(--text-secondary)',
    md: 'var(--text-tertiary)',
    py: '#4CAF50',
    java: '#f0931e',
    sh: '#e0e1e6',
    txt: 'var(--text-tertiary)',
    default: 'var(--border-secondary)'
};

const luminaColorScale = (extension) => {
    const extLower = extension?.toLowerCase() || '';
    return luminaColorMap[extLower] || luminaColorMap.default;
};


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

    d3.select(ui.visualizationContainer).select("svg").remove();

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
                updateVisualization();
            }
        }
    });

    if (ui.visualizationContainer) {
        resizeObserver.observe(ui.visualizationContainer);
    }

    if (ui.vizLegendContainer) {
        ui.vizLegendContainer.classList.add('hidden');
        isLegendVisible = false;
        updateToggleLegendButtonState();
    }


    console.log("Visualizer Initialized");
    updateVisualization();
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
        if (!file.path || value <= 0) {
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
                        loc: file.loc || 0,
                        languageHint: file.languageHint || '',
                        contentSnippet: file.contentSnippet || '',
                        isBinary: file.isBinary || false,
                        isError: file.isError || false,
                        extension: file.path.includes('.') ? file.path.substring(file.path.lastIndexOf('.') + 1) : (file.path.includes('/') ? '' : file.path)
                    };
                    parentNode.children.push(currentNode);
                } else {
                    currentNode = { name: part, children: [], path: parts.slice(0, i + 1).join('/') };
                    parentNode.children.push(currentNode);
                    nodeMap.set(nodePath, currentNode);
                }
            } else if (!isLeaf && !currentNode.children) {
                currentNode.children = [];
            }
            currentPath = nodePath;
        }
    });

    try {
        const hierarchy = d3.hierarchy(dataMap)
            .sum(d => d.value || 0)
            .sort((a, b) => (b.value || 0) - (a.value || 0));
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

    if (currentMetric === 'tokens' && files.some(f => f.tokenCount === undefined || f.tokenCount === null)) {
        console.warn("Token counts missing in processed data for visualization.");
    }

    const hierarchyData = prepareTreemapData(files, currentMetric);

    svg.selectAll("*").remove();
    const emptyStateDiv = ui.vizEmptyState;

    if (!hierarchyData || !hierarchyData.leaves || hierarchyData.leaves().length === 0) {
        if (emptyStateDiv) {
            emptyStateDiv.classList.remove('hidden');
            const message = files.length === 0 ? "Generate output to visualize data." : "No data (size/tokens > 0) in selection.";
            emptyStateDiv.textContent = message;
        }
        updateLegend([]);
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
    updateLegend(uniqueExtensions);


    const cell = svg.selectAll("g")
        .data(leaves)
        .join("g")
        .attr("transform", d => `translate(${d.x0},${d.y0})`);

    cell.append("rect")
        .attr("id", d => `rect-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')}`)
        .attr("class", "treemap-rect")
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0))
        .attr("fill", d => luminaColorScale(d.data.extension))
        .attr("data-extension", d => d.data.extension || 'other')
        .on("mouseover", handleMouseOver)
        .on("mousemove", handleMouseMove)
        .on("mouseout", handleMouseOut);

    cell.append("text")
        .attr("class", "treemap-label")
        .attr('clip-path', d => `url(#clip-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')})`)
        .selectAll("tspan")
        .data(d => {
            const w = d.x1 - d.x0;
            const h = d.y1 - d.y0;
            if (w < 35 || h < 25) return [];
            const name = d.data.name;
            const valueText = currentMetric === 'size' ? formatBytes(d.data.originalSize) : `${(d.data.tokenCount || 0).toLocaleString()} tk`;
            return [{ text: name, dy: "0.9em", cls: "label-path" }, { text: valueText, dy: "1.1em", cls: "label-value" }];
        })
        .join("tspan")
        .attr("x", 4)
        .attr("y", (d, i) => i === 0 ? 8 : 0)
        .attr("dy", d => d.dy)
        .attr("class", d => d.cls)
        .text(d => d.text);

    svg.append("defs")
        .selectAll("clipPath")
        .data(leaves)
        .join("clipPath")
        .attr("id", d => `clip-${d.data.path.replace(/[^a-zA-Z0-9]/g, '-')}`)
        .append("rect")
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0));

}

const tooltip = d3.select(ui.vizTooltip);

function handleMouseOver(event, d) {
    tooltip.style("opacity", 1);
    d3.select(this).style("opacity", 0.75).style("stroke", "var(--accent-secondary)").style("stroke-width", 1.5);
}

/**
 * Handles mouse movement over a treemap rectangle to display the tooltip.
 * @param {Event} event - The mouse event.
 * @param {object} d - The data bound to the hovered element.
 */
function handleMouseMove(event, d) {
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
        const escapedSnippet = snippet
            .replace(/&/g, "&")
            .replace(/</g, "<")
            .replace(/>/g, ">");
        tooltipHTML += `<pre class="tooltip-snippet"><code class="${langClass}">${escapedSnippet}</code></pre>`;
    } else if (d.data.isBinary) {
        tooltipHTML += `<span class="tooltip-binary">[Binary File]</span>`;
    } else if (d.data.isError) {
        tooltipHTML += `<span class="tooltip-error">[Error Reading]</span>`;
    }

    const winWidth = window.innerWidth;
    const winHeight = window.innerHeight;
    const tooltipNode = tooltip.node();

    tooltipNode.style.opacity = '0';
    tooltipNode.style.display = 'block';
    const tooltipWidth = tooltipNode.offsetWidth;
    const tooltipHeight = tooltipNode.offsetHeight;
    tooltipNode.style.display = '';
    tooltipNode.style.opacity = '';

    let left = event.clientX + 15;
    let top = event.clientY - 28;

    if (left + tooltipWidth > winWidth - 10) { left = event.clientX - tooltipWidth - 15; }
    if (left < 10) { left = 10; }
    if (top < 10) { top = event.clientY + 15; }
    if (top + tooltipHeight > winHeight - 10) { top = event.clientY - tooltipHeight - 15; if (top < 10) top = 10; }

    tooltip.html(tooltipHTML)
        .style("left", left + "px")
        .style("top", top + "px")
        .style("opacity", 1);
}

function handleMouseOut(event, d) {
    tooltip.style("opacity", 0);
    d3.select(this).style("opacity", 1).style("stroke", "var(--bg-primary)").style("stroke-width", 0.5);
}

/**
 * Updates the legend based on currently displayed extensions.
 * @param {string[]} extensions - Array of unique extensions currently visible.
 */
function updateLegend(extensions) {
    if (!ui.vizLegendContainer) return;
    const container = ui.vizLegendContainer;
    container.innerHTML = '';

    if (!extensions || extensions.length === 0) {
        return;
    }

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
        label.textContent = ext || 'other';
        item.appendChild(label);

        item.addEventListener('click', () => handleLegendItemClick(ext));
        item.addEventListener('mouseover', () => handleLegendItemHover(ext, true));
        item.addEventListener('mouseout', () => handleLegendItemHover(ext, false));


        container.appendChild(item);
    });
}

function handleLegendItemClick(extension) {
    console.log("Legend clicked:", extension);
    highlightVizItems(extension);
}

function handleLegendItemHover(extension, isHovering) {
    highlightVizItems(extension, isHovering);
}

function highlightVizItems(extension, makeHighlighted = true) {
    if (!svg) return;
    svg.selectAll(".treemap-rect")
        .transition().duration(150)
        .style("opacity", d => {
            const rectExt = d.data.extension || 'other';
            if (makeHighlighted) {
                return rectExt === extension ? 1 : 0.3;
            } else {
                return 1;
            }
        })
        .style("stroke-width", d => {
            const rectExt = d.data.extension || 'other';
            if (makeHighlighted) {
                return rectExt === extension ? 1.5 : 0.5;
            } else {
                return 0.5;
            }
        });
}

export function toggleLegend() {
    if (!ui.vizLegendContainer) return;
    isLegendVisible = !isLegendVisible;
    ui.vizLegendContainer.classList.toggle('hidden', !isLegendVisible);
    updateToggleLegendButtonState();
}

function updateToggleLegendButtonState() {
    if (ui.toggleVizLegendBtn) {
        ui.toggleVizLegendBtn.classList.toggle('active', isLegendVisible);
        ui.toggleVizLegendBtn.title = isLegendVisible ? "Hide Legend" : "Show Legend";
    }
}

export function updateVisualization() {
    if (getState().isVisualizerVisible) {
        renderTreemap();
    }
}

/** Toggles the visibility of the Visualizer pane. */
export function toggleVisualizerPane(show) {
    console.log(`>>> toggleVisualizerPane called with show=${show}`);
    if (!ui.paneVisualizer || !ui.toggleVizPaneBtn) {
        console.error("toggleVisualizerPane: Missing required UI elements!");
        return;
    }
    const currentIsHidden = ui.paneVisualizer.classList.contains('hidden');
    const targetIsHidden = !show;

    console.log(`   Current hidden state: ${currentIsHidden}, Target hidden state: ${targetIsHidden}`); // DEBUG LOG

    if (currentIsHidden === targetIsHidden) {
        console.log("   No change needed, returning."); // DEBUG LOG
        return;
    }

    ui.paneVisualizer.classList.toggle('hidden', targetIsHidden);
    setState({ isVisualizerVisible: show });
    updateToggleVizPaneButtonState(show);
    console.log(`   Toggled .hidden class. Element now hidden: ${ui.paneVisualizer.classList.contains('hidden')}`); // DEBUG LOG
    console.log(`   Set state isVisualizerVisible to: ${show}`); // DEBUG LOG

    // --- Explicitly clear conflicting inline styles when showing ---
    if (show) {
        console.log("   Pane is being shown. Clearing potential inline styles and scheduling updateVisualization."); // DEBUG LOG
        ui.paneVisualizer.style.removeProperty('opacity'); // Remove inline opacity
        ui.paneVisualizer.style.removeProperty('flex');    // Remove inline flex
        ui.paneVisualizer.style.removeProperty('width');   // Remove inline width if set
        ui.paneVisualizer.style.removeProperty('min-width');// Remove inline min-width if set

        setTimeout(updateVisualization, 50); // Keep timeout for rendering cycles
        if (ui.vizLegendContainer) ui.vizLegendContainer.classList.toggle('hidden', !isLegendVisible);
        updateToggleLegendButtonState();

    } else {
        if (ui.vizLegendContainer) ui.vizLegendContainer.classList.add('hidden');
    }
}