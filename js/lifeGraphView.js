// Life Ledger Life Graph View Module
import { stateManager } from './state.js';
import { lifeGraphEngine } from './lifeGraph.js';

let svg, svgGroup, svgNodes, svgLinks;
let scale = 0.8;
let translateX = 350;
let translateY = 220;
let isPanning = false;
let startX = 0;
let startY = 0;
let selectedNodeId = null;

export function initLifeGraph() {
    svg = document.getElementById('lifegraph-canvas');
    svgGroup = document.getElementById('lifegraph-group');
    svgNodes = document.getElementById('lifegraph-nodes');
    svgLinks = document.getElementById('lifegraph-links');

    if (!svg) return;

    // Zoom & Pan Event Listeners
    svg.addEventListener('mousedown', (e) => {
        if (e.target.tagName === 'svg' || e.target.id === 'lifegraph-canvas' || e.target.id === 'lifegraph-links') {
            isPanning = true;
            svg.style.cursor = 'grabbing';
            startX = e.clientX - translateX;
            startY = e.clientY - translateY;
        }
    });

    window.addEventListener('mousemove', (e) => {
        if (isPanning) {
            translateX = e.clientX - startX;
            translateY = e.clientY - startY;
            updateTransform();
        }
    });

    window.addEventListener('mouseup', () => {
        if (isPanning) {
            isPanning = false;
            svg.style.cursor = 'grab';
        }
    });

    // Zoom Buttons
    document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
        scale = Math.min(3, scale + 0.15);
        updateTransform();
    });
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
        scale = Math.max(0.2, scale - 0.15);
        updateTransform();
    });
    document.getElementById('btn-zoom-fit')?.addEventListener('click', () => {
        scale = 0.8;
        const rect = svg.getBoundingClientRect();
        translateX = rect.width / 2;
        translateY = rect.height / 2;
        updateTransform();
    });

    // Modals & Forms
    initModals();

    // Subscribe to state changes (only redraw if graph is active)
    stateManager.subscribe(() => {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        if (hash === 'lifegraph') {
            renderLifeGraph();
        }
    });

    // Set initial canvas translate to center
    setTimeout(() => {
        const rect = svg.getBoundingClientRect();
        translateX = rect.width / 2;
        translateY = rect.height / 2;
        updateTransform();
        renderLifeGraph();
    }, 100);
}

function updateTransform() {
    if (svgGroup) {
        svgGroup.setAttribute('transform', `translate(${translateX}, ${translateY}) scale(${scale})`);
    }
}

function initModals() {
    const nodeModal = document.getElementById('lifegraph-node-modal');
    const edgeModal = document.getElementById('lifegraph-edge-modal');
    const nodeForm = document.getElementById('lg-node-form');
    const edgeForm = document.getElementById('lg-edge-form');

    // Open/Close buttons
    document.getElementById('btn-lifegraph-add-node')?.addEventListener('click', () => {
        nodeForm.reset();
        document.getElementById('lg-node-extra-fields').innerHTML = '';
        nodeModal.classList.add('active');
    });

    document.getElementById('btn-lifegraph-add-connection')?.addEventListener('click', () => {
        populateLinkDropdowns();
        edgeModal.classList.add('active');
    });

    document.getElementById('btn-close-lg-node-modal')?.addEventListener('click', () => nodeModal.classList.remove('active'));
    document.getElementById('btn-cancel-lg-node-modal')?.addEventListener('click', () => nodeModal.classList.remove('active'));
    document.getElementById('btn-close-lg-edge-modal')?.addEventListener('click', () => edgeModal.classList.remove('active'));
    document.getElementById('btn-cancel-lg-edge-modal')?.addEventListener('click', () => edgeModal.classList.remove('active'));

    // Dynamic Extra Fields for node creation form
    document.getElementById('lg-node-type')?.addEventListener('change', (e) => {
        const type = e.target.value;
        const extraContainer = document.getElementById('lg-node-extra-fields');
        extraContainer.innerHTML = '';

        if (type === 'relationship') {
            extraContainer.innerHTML = `
                <div class="form-row">
                    <div class="form-group col">
                        <label class="form-label">Relationship Category</label>
                        <select id="lg-contact-type" class="form-input">
                            <option value="family">Family</option>
                            <option value="friend">Friend</option>
                            <option value="mentor">Mentor / Guide</option>
                        </select>
                    </div>
                    <div class="form-group col">
                        <label class="form-label">Contact Frequency (Days)</label>
                        <input type="number" id="lg-contact-freq" class="form-input" min="1" value="7">
                    </div>
                </div>
            `;
        } else if (type === 'learning') {
            extraContainer.innerHTML = `
                <div class="form-row">
                    <div class="form-group col">
                        <label class="form-label">Status</label>
                        <select id="lg-learning-status" class="form-input">
                            <option value="backlog">Backlog</option>
                            <option value="learning" selected>In Progress</option>
                            <option value="mastered">Mastered</option>
                        </select>
                    </div>
                    <div class="form-group col">
                        <label class="form-label">Progress</label>
                        <input type="number" id="lg-learning-progress" class="form-input" min="0" max="100" value="0">
                    </div>
                </div>
            `;
        } else if (type === 'health') {
            extraContainer.innerHTML = `
                <div class="form-row">
                    <div class="form-group col">
                        <label class="form-label">Metric Category</label>
                        <input type="text" id="lg-health-metric" class="form-input" placeholder="e.g. Steps, Sleep, Water" required>
                    </div>
                    <div class="form-group col">
                        <label class="form-label">Target / Daily Value</label>
                        <input type="text" id="lg-health-val" class="form-input" placeholder="e.g. 10000, 8h" required>
                    </div>
                </div>
            `;
        }
    });

    // Form Submissions
    nodeForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const type = document.getElementById('lg-node-type').value;
        const title = document.getElementById('lg-node-title').value;
        const desc = document.getElementById('lg-node-desc').value;

        // Construct node data
        const nodeData = { title, description: desc };

        // Append dynamic fields
        if (type === 'relationship') {
            nodeData.name = title;
            nodeData.relationshipType = document.getElementById('lg-contact-type').value;
            nodeData.reminderFrequencyDays = parseInt(document.getElementById('lg-contact-freq').value) || 7;
            nodeData.lastContactDate = '';
        } else if (type === 'learning') {
            nodeData.topic = title;
            nodeData.status = document.getElementById('lg-learning-status').value;
            nodeData.progress = parseInt(document.getElementById('lg-learning-progress').value) || 0;
            nodeData.notes = desc;
        } else if (type === 'health') {
            nodeData.metric = document.getElementById('lg-health-metric').value;
            nodeData.value = document.getElementById('lg-health-val').value;
            nodeData.unit = '';
            nodeData.date = new Date().toISOString().split('T')[0];
        }

        // Save node
        const collectionMap = {
            value: 'values',
            learning: 'learning',
            achievement: 'achievements',
            memory: 'memories',
            relationship: 'contacts',
            health: 'health',
            calendar: 'calendar'
        };

        const collectionName = collectionMap[type];
        if (collectionName) {
            await stateManager.addNode(collectionName, nodeData);
            nodeModal.classList.remove('active');
            renderLifeGraph();
        }
    });

    edgeForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const sourceSelect = document.getElementById('lg-edge-source');
        const targetSelect = document.getElementById('lg-edge-target');
        const edgeType = document.getElementById('lg-edge-type').value;

        const sourceOpt = sourceSelect.options[sourceSelect.selectedIndex];
        const targetOpt = targetSelect.options[targetSelect.selectedIndex];

        const sourceId = sourceSelect.value;
        const sourceType = sourceOpt.getAttribute('data-type');
        const targetId = targetSelect.value;
        const targetType = targetOpt.getAttribute('data-type');

        if (sourceId && targetId && sourceId !== targetId) {
            await stateManager.addEdge(sourceId, sourceType, targetId, targetType, edgeType);
            edgeModal.classList.remove('active');
            renderLifeGraph();
        }
    });
}

function populateLinkDropdowns() {
    const sourceSelect = document.getElementById('lg-edge-source');
    const targetSelect = document.getElementById('lg-edge-target');
    if (!sourceSelect || !targetSelect) return;

    const nodes = lifeGraphEngine.getAllNodes();
    let optionsHtml = '<option value="">-- Choose Node --</option>';
    
    nodes.forEach(n => {
        optionsHtml += `<option value="${n.id}" data-type="${n.type}">${n.label} (${n.subtitle})</option>`;
    });

    sourceSelect.innerHTML = optionsHtml;
    targetSelect.innerHTML = optionsHtml;
}

export function renderLifeGraph() {
    if (!svg || !svgNodes || !svgLinks) return;

    const nodes = lifeGraphEngine.getAllNodes();
    const edges = lifeGraphEngine.getAllEdges();

    // 1. Calculate Concentric Symmetrical Layout Positions
    const layout = calculateConcentricLayout(nodes);

    // 2. Render Alignment Progress Bars
    const metrics = lifeGraphEngine.getAlignmentMetrics();
    
    const valFill = document.getElementById('lg-value-alignment-fill');
    const valPct = document.getElementById('lg-value-alignment-pct');
    if (valFill) valFill.style.width = `${metrics.valueAlignment}%`;
    if (valPct) valPct.textContent = `${metrics.valueAlignment}%`;

    const habFill = document.getElementById('lg-habit-integrity-fill');
    const habPct = document.getElementById('lg-habit-integrity-pct');
    if (habFill) habFill.style.width = `${metrics.habitIntegrity}%`;
    if (habPct) habPct.textContent = `${metrics.habitIntegrity}%`;

    const goalFill = document.getElementById('lg-goal-velocity-fill');
    const goalPct = document.getElementById('lg-goal-velocity-pct');
    if (goalFill) goalFill.style.width = `${metrics.goalVelocity}%`;
    if (goalPct) goalPct.textContent = `${metrics.goalVelocity}%`;

    // 3. Render Link Edges
    let linksHtml = '';
    edges.forEach(edge => {
        const sourcePos = layout[edge.sourceId];
        const targetPos = layout[edge.targetId];

        if (sourcePos && targetPos) {
            const isAuto = edge.id.startsWith('edge_auto');
            linksHtml += `
                <line class="lg-link ${isAuto ? 'auto' : ''}" 
                      id="${edge.id}"
                      x1="${sourcePos.x}" y1="${sourcePos.y}" 
                      x2="${targetPos.x}" y2="${targetPos.y}"
                      data-source="${edge.sourceId}"
                      data-target="${edge.targetId}" />
            `;
        }
    });
    svgLinks.innerHTML = linksHtml;

    // 4. Render Nodes
    let nodesHtml = '';
    nodes.forEach(node => {
        const pos = layout[node.id] || { x: 0, y: 0 };
        const radius = node.type === 'user' ? 24 : 14;
        
        nodesHtml += `
            <g class="lg-node ${node.type}" id="node_g_${node.id}" transform="translate(${pos.x}, ${pos.y})" data-id="${node.id}">
                <circle r="${radius}" />
                <text y="${radius + 15}" text-anchor="middle">${escapeHtml(node.label)}</text>
            </g>
        `;
    });
    svgNodes.innerHTML = nodesHtml;

    // 5. Attach Interactivity (Hover & Details Click)
    attachNodeEventListeners(nodes, edges);
}

function calculateConcentricLayout(nodes) {
    const layout = {};

    // Group nodes by their concentric ring layer
    const layer0 = nodes.filter(n => n.type === 'user');
    const layer1 = nodes.filter(n => ['value', 'mood', 'ai_conversation'].includes(n.type));
    const layer2 = nodes.filter(n => ['goal', 'achievement', 'memory'].includes(n.type));
    const layer3 = nodes.filter(n => ['habit', 'learning', 'calendar', 'health', 'relationship'].includes(n.type));

    // Layer 0: Center
    layer0.forEach(n => {
        layout[n.id] = { x: 0, y: 0 };
    });

    // Layer 1: Radius 130px
    distributeNodesInCircle(layer1, 130, layout);

    // Layer 2: Radius 250px
    distributeNodesInCircle(layer2, 250, layout);

    // Layer 3: Radius 370px
    distributeNodesInCircle(layer3, 370, layout);

    return layout;
}

function distributeNodesInCircle(nodeList, radius, layoutMap) {
    const count = nodeList.length;
    nodeList.forEach((n, index) => {
        const angle = (2 * Math.PI * index) / count || 0;
        const x = radius * Math.cos(angle);
        const y = radius * Math.sin(angle);
        layoutMap[n.id] = { x, y };
    });
}

function attachNodeEventListeners(nodes, edges) {
    const nodeGroups = svgNodes.querySelectorAll('.lg-node');
    
    nodeGroups.forEach(group => {
        const id = group.getAttribute('data-id');
        const node = nodes.find(n => n.id === id);

        // Hover Effect: Highlight connected edges and nodes
        group.addEventListener('mouseenter', () => {
            highlightConnections(id);
            showInspectorPreview(node, edges, nodes);
        });

        group.addEventListener('mouseleave', () => {
            clearHighlights();
        });

        // Click Effect: Inspect Details permanently
        group.addEventListener('click', (e) => {
            e.stopPropagation();
            selectedNodeId = id;
            showInspectorDetails(node, edges, nodes);
        });
    });

    // Click outside clears selected node
    svg.addEventListener('click', () => {
        selectedNodeId = null;
        document.getElementById('lifegraph-inspector-default').classList.remove('hidden');
        document.getElementById('lifegraph-inspector-details').classList.add('hidden');
        clearHighlights();
    });
}

function highlightConnections(nodeId) {
    const lines = svgLinks.querySelectorAll('.lg-link');
    lines.forEach(line => {
        const src = line.getAttribute('data-source');
        const tgt = line.getAttribute('data-target');
        if (src === nodeId || tgt === nodeId) {
            line.classList.add('highlighted');
        } else {
            line.style.opacity = '0.15';
        }
    });

    const nodeG = svgNodes.querySelectorAll('.lg-node');
    nodeG.forEach(g => {
        const id = g.getAttribute('data-id');
        if (id === nodeId) return;
        
        // Check if connected
        const isConnected = Array.from(lines).some(line => {
            const src = line.getAttribute('data-source');
            const tgt = line.getAttribute('data-target');
            return (src === nodeId && tgt === id) || (src === id && tgt === nodeId);
        });

        if (!isConnected) {
            g.style.opacity = '0.3';
        }
    });
}

function clearHighlights() {
    svgLinks.querySelectorAll('.lg-link').forEach(line => {
        line.classList.remove('highlighted');
        line.style.opacity = '';
    });
    svgNodes.querySelectorAll('.lg-node').forEach(g => {
        g.style.opacity = '';
    });
}

function showInspectorPreview(node, edges, nodes) {
    if (selectedNodeId) return; // Selected Node details take precedence
    
    document.getElementById('lifegraph-inspector-default').classList.add('hidden');
    
    const detailsContainer = document.getElementById('lifegraph-inspector-details');
    detailsContainer.classList.remove('hidden');

    const typeBadge = document.getElementById('inspector-node-type');
    typeBadge.className = `goal-cat-badge ${node.type}`;
    typeBadge.textContent = node.type.toUpperCase();

    document.getElementById('inspector-node-label').textContent = node.label;
    document.getElementById('inspector-node-subtitle').textContent = node.subtitle;
    document.getElementById('inspector-node-details').textContent = node.details;

    // Render connection listing
    renderConnectionsList(node.id, edges, nodes, false);
}

function showInspectorDetails(node, edges, nodes) {
    document.getElementById('lifegraph-inspector-default').classList.add('hidden');
    
    const detailsContainer = document.getElementById('lifegraph-inspector-details');
    detailsContainer.classList.remove('hidden');

    const typeBadge = document.getElementById('inspector-node-type');
    typeBadge.className = `goal-cat-badge ${node.type}`;
    typeBadge.textContent = node.type.toUpperCase();

    document.getElementById('inspector-node-label').textContent = node.label;
    document.getElementById('inspector-node-subtitle').textContent = node.subtitle;
    document.getElementById('inspector-node-details').textContent = node.details;

    // Delete node handler configuration
    const deleteBtn = document.getElementById('btn-inspector-delete-node');
    if (node.type === 'user' || node.type === 'mood' || node.type === 'ai_conversation') {
        deleteBtn.classList.add('hidden');
    } else {
        deleteBtn.classList.remove('hidden');
        deleteBtn.onclick = async () => {
            if (confirm(`Are you sure you want to delete the node "${node.label}"? All relationship links to it will also be deleted.`)) {
                // Find collection
                const collectionMap = {
                    value: 'values',
                    learning: 'learning',
                    achievement: 'achievements',
                    memory: 'memories',
                    relationship: 'contacts',
                    health: 'health',
                    calendar: 'calendar',
                    goal: 'goals',
                    habit: 'habits'
                };
                const collectionName = collectionMap[node.type];
                if (collectionName) {
                    if (node.type === 'goal') {
                        await stateManager.deleteGoal(node.id);
                    } else if (node.type === 'habit') {
                        await stateManager.deleteHabit(node.id);
                    } else {
                        await stateManager.deleteNode(collectionName, node.id);
                    }
                    selectedNodeId = null;
                    detailsContainer.classList.add('hidden');
                    document.getElementById('lifegraph-inspector-default').classList.remove('hidden');
                    renderLifeGraph();
                }
            }
        };
    }

    // Render connection listing with deletion buttons enabled
    renderConnectionsList(node.id, edges, nodes, true);
}

function renderConnectionsList(nodeId, edges, nodes, allowDeletion) {
    const list = document.getElementById('inspector-connections-list');
    if (!list) return;

    // Find edges linking to this node
    const connectedEdges = edges.filter(e => e.sourceId === nodeId || e.targetId === nodeId);
    
    if (connectedEdges.length === 0) {
        list.innerHTML = `<span style="font-size:0.75rem; color:var(--text-muted); font-style:italic;">No active relationships established.</span>`;
        return;
    }

    list.innerHTML = connectedEdges.map(e => {
        const isSource = e.sourceId === nodeId;
        const otherId = isSource ? e.targetId : e.sourceId;
        const otherNode = nodes.find(n => n.id === otherId);
        const otherLabel = otherNode ? otherNode.label : otherId;

        const labelText = isSource 
            ? `--[${e.relationshipType}]--> ${otherLabel}`
            : `${otherLabel} --[${e.relationshipType}]-->`;

        const isAuto = e.id.startsWith('edge_auto');

        return `
            <div class="inspector-link-item">
                <span title="${labelText}" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:${allowDeletion && !isAuto ? '190' : '230'}px;">${labelText}</span>
                ${allowDeletion && !isAuto ? `
                    <button class="btn-delete-edge" data-id="${e.id}" title="Remove connection">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px;"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                ` : ''}
            </div>
        `;
    }).join('');

    // Attach edge deletion listeners
    if (allowDeletion) {
        list.querySelectorAll('.btn-delete-edge').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const edgeId = btn.getAttribute('data-id');
                if (confirm("Remove this connection link from the Life Graph?")) {
                    await stateManager.deleteEdge(edgeId);
                    // Re-render
                    const nodesLatest = lifeGraphEngine.getAllNodes();
                    const edgesLatest = lifeGraphEngine.getAllEdges();
                    const node = nodesLatest.find(n => n.id === nodeId);
                    showInspectorDetails(node, edgesLatest, nodesLatest);
                    renderLifeGraph();
                }
            });
        });
    }
}

function escapeHtml(text) {
    if (!text) return "";
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}
