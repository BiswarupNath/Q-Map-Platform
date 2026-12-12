/**
 * Q-MAP Interactive Supply Chain Network Map (Cytoscape.js)
 * Consistent Dependency Direction:
 *   Edge A -> B means "Supplier A depends on Supplier B" (depends on).
 *   When B is selected, A is highlighted as an Affected Downstream Consumer.
 */
(function (global) {
  'use strict';

  const QMAP = (global.QMAP = global.QMAP || {});

  let cy = null;
  let selectedNodeId = null;
  let currentLayout = 'breadthfirst';
  let currentRiskFilter = 'ALL';

  function getEscaper() {
    return QMAP.Utils ? QMAP.Utils.escapeHTML : (s) => String(s ?? '');
  }

  function buildElements(suppliers, riskFilter) {
    const assessed = new Map();
    suppliers.forEach((s) => {
      assessed.set(s.id, {
        supplier: s,
        risk: QMAP.Risk.assessRisk(s),
        confidence: QMAP.Risk.assessConfidence(s)
      });
    });

    const visibleIds = new Set();
    suppliers.forEach((s) => {
      const r = assessed.get(s.id).risk;
      if (riskFilter === 'ALL' || r.category === riskFilter) {
        visibleIds.add(s.id);
      }
    });

    const nodes = [];
    const edges = [];

    suppliers.forEach((s) => {
      if (!visibleIds.has(s.id)) return;
      const { risk, confidence } = assessed.get(s.id);
      nodes.push({
        data: {
          id: s.id,
          label: `${s.name}\n(${risk.score} · ${risk.category})`,
          shortName: s.name,
          industry: s.industry,
          riskScore: risk.score,
          riskCategory: risk.category,
          riskColor: risk.color,
          pqcStatus: s.pqcStatus,
          confidenceScore: confidence.score
        }
      });
    });

    suppliers.forEach((s) => {
      if (!visibleIds.has(s.id) || !Array.isArray(s.dependencies)) return;
      s.dependencies.forEach((depId) => {
        if (visibleIds.has(depId) && depId !== s.id) {
          edges.push({
            data: {
              id: `${s.id}__${depId}`,
              source: s.id,
              target: depId,
              label: 'depends on'
            }
          });
        }
      });
    });

    return { nodes, edges, assessed };
  }

  function runLayout(layoutName) {
    if (!cy) return;
    currentLayout = layoutName || currentLayout;
    const opts =
      currentLayout === 'breadthfirst'
        ? { name: 'breadthfirst', directed: true, padding: 36, spacingFactor: 1.35, animate: true, animationDuration: 350 }
        : currentLayout === 'cose'
        ? { name: 'cose', padding: 40, nodeRepulsion: 7500, idealEdgeLength: 110, animate: true, animationDuration: 350 }
        : currentLayout === 'concentric'
        ? {
            name: 'concentric',
            padding: 36,
            concentric: (node) => node.data('riskScore'),
            levelWidth: () => 25,
            animate: true,
            animationDuration: 350
          }
        : { name: 'circle', padding: 36, animate: true, animationDuration: 350 };

    cy.layout(opts).run();
  }

  function initOrUpdate(suppliers, callbacks) {
    const container = document.getElementById('cy-network');
    if (!container) return;

    if (typeof global.cytoscape !== 'function') {
      container.innerHTML =
        '<div class="empty-state"><strong>Cytoscape.js failed to load.</strong><p>Please check network connectivity to load the interactive graph library, or review dependencies in the Suppliers table.</p></div>';
      return;
    }

    const { nodes, edges, assessed } = buildElements(suppliers, currentRiskFilter);

    const countPill = document.getElementById('net-count-pill');
    if (countPill) {
      countPill.textContent = `${nodes.length} node${nodes.length === 1 ? '' : 's'} · ${edges.length} link${edges.length === 1 ? '' : 's'}`;
    }

    const emptyOverlay = document.getElementById('cy-empty-overlay');
    if (emptyOverlay) {
      emptyOverlay.hidden = nodes.length > 0;
    }

    const focusSelect = document.getElementById('net-focus-select');
    if (focusSelect) {
      const esc = getEscaper();
      const visibleSuppliers = suppliers.filter((s) => nodes.some((n) => n.data.id === s.id));
      focusSelect.innerHTML =
        '<option value="">Select supplier to highlight...</option>' +
        visibleSuppliers
          .map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.id)})</option>`)
          .join('');
      if (selectedNodeId && visibleSuppliers.some((s) => s.id === selectedNodeId)) {
        focusSelect.value = selectedNodeId;
      }
    }

    if (!cy) {
      cy = global.cytoscape({
        container,
        elements: [...nodes, ...edges],
        minZoom: 0.3,
        maxZoom: 2.8,
        wheelSensitivity: 0.25,
        style: [
          {
            selector: 'node',
            style: {
              'background-color': 'data(riskColor)',
              'label': 'data(shortName)',
              'color': '#0f172a',
              'font-family': 'Inter, system-ui, sans-serif',
              'font-size': '11px',
              'font-weight': 600,
              'text-valign': 'bottom',
              'text-margin-y': 6,
              'text-background-color': '#ffffff',
              'text-background-opacity': 0.88,
              'text-background-padding': '3px',
              'text-background-shape': 'roundrectangle',
              'width': 36,
              'height': 36,
              'border-width': 3,
              'border-color': '#ffffff',
              'overlay-padding': 6
            }
          },
          {
            selector: 'node[pqcStatus = "Ready"]',
            style: {
              'border-color': '#06b6d4',
              'border-width': 4
            }
          },
          {
            selector: 'edge',
            style: {
              'width': 2,
              'line-color': '#94a3b8',
              'target-arrow-color': '#64748b',
              'target-arrow-shape': 'triangle',
              'curve-style': 'bezier',
              'arrow-scale': 1.15
            }
          },
          {
            selector: '.dimmed',
            style: {
              'opacity': 0.18
            }
          },
          {
            selector: '.selected-node',
            style: {
              'border-color': '#0284c7',
              'border-width': 5,
              'width': 46,
              'height': 46,
              'z-index': 20
            }
          },
          {
            selector: '.upstream-node',
            style: {
              'border-color': '#2563eb',
              'border-width': 4,
              'border-style': 'dashed',
              'opacity': 1
            }
          },
          {
            selector: '.affected-node',
            style: {
              'border-color': '#dc2626',
              'border-width': 4,
              'opacity': 1
            }
          },
          {
            selector: '.upstream-edge',
            style: {
              'line-color': '#2563eb',
              'target-arrow-color': '#2563eb',
              'width': 3,
              'opacity': 1
            }
          },
          {
            selector: '.affected-edge',
            style: {
              'line-color': '#dc2626',
              'target-arrow-color': '#dc2626',
              'width': 3,
              'opacity': 1
            }
          }
        ]
      });

      cy.on('tap', 'node', (evt) => {
        const id = evt.target.id();
        selectNode(id, QMAP.State ? QMAP.State.suppliers : suppliers, callbacks);
      });

      cy.on('tap', (evt) => {
        if (evt.target === cy) {
          clearSelection(QMAP.State ? QMAP.State.suppliers : suppliers, callbacks);
        }
      });
    } else {
      cy.elements().remove();
      cy.add([...nodes, ...edges]);
    }

    runLayout(currentLayout);

    if (selectedNodeId && assessed.has(selectedNodeId)) {
      selectNode(selectedNodeId, suppliers, callbacks);
    } else {
      selectedNodeId = null;
      renderEmptyInspector();
    }
  }

  function selectNode(nodeId, suppliers, callbacks) {
    if (!cy) return;
    const targetNode = cy.getElementById(nodeId);
    if (!targetNode || targetNode.empty()) return;

    selectedNodeId = nodeId;
    cy.elements().removeClass('dimmed selected-node upstream-node affected-node upstream-edge affected-edge');
    cy.elements().addClass('dimmed');

    targetNode.removeClass('dimmed').addClass('selected-node');

    const supplier = QMAP.Data.getSupplierById(suppliers, nodeId);
    const { direct, transitive } = QMAP.Data.getAffectedDependents(suppliers, nodeId);
    const affectedIds = new Set([...direct.map((s) => s.id), ...transitive.map((s) => s.id)]);

    // Upstream: suppliers this node depends on (outgoing edges from selectedNode)
    const upstreamIds = new Set(Array.isArray(supplier?.dependencies) ? supplier.dependencies : []);

    upstreamIds.forEach((uid) => {
      const n = cy.getElementById(uid);
      if (n && !n.empty()) n.removeClass('dimmed').addClass('upstream-node');
      const e = cy.getElementById(`${nodeId}__${uid}`);
      if (e && !e.empty()) e.removeClass('dimmed').addClass('upstream-edge');
    });

    // Downstream affected: suppliers that depend on selectedNode (directly or transitively)
    affectedIds.forEach((aid) => {
      const n = cy.getElementById(aid);
      if (n && !n.empty()) n.removeClass('dimmed').addClass('affected-node');
    });

    cy.edges().forEach((edge) => {
      const src = edge.data('source');
      const tgt = edge.data('target');
      if (affectedIds.has(src) && (tgt === nodeId || affectedIds.has(tgt))) {
        edge.removeClass('dimmed').addClass('affected-edge');
      }
    });

    const focusSelect = document.getElementById('net-focus-select');
    if (focusSelect) focusSelect.value = nodeId;

    renderInspector(supplier, suppliers, direct, transitive, callbacks);
  }

  function clearSelection() {
    selectedNodeId = null;
    if (cy) {
      cy.elements().removeClass('dimmed selected-node upstream-node affected-node upstream-edge affected-edge');
    }
    const focusSelect = document.getElementById('net-focus-select');
    if (focusSelect) focusSelect.value = '';
    renderEmptyInspector();
  }

  function renderEmptyInspector() {
    const panel = document.getElementById('network-inspector');
    if (!panel) return;
    panel.innerHTML = `
      <div class="inspector-placeholder">
        <div class="inspector-icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
            <circle cx="12" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/>
            <path d="M10.5 7.6 6.5 16.4M13.5 7.6l4 8.8M8 19h8"/>
          </svg>
        </div>
        <h3>Select a Supplier Node</h3>
        <p>Click any node on the graph to inspect cryptographic exposure, upstream dependencies, and affected downstream suppliers.</p>
        <div class="direction-callout">
          <strong>Direction Rule:</strong> An arrow <code>A → B</code> means <em>Supplier A depends on Supplier B</em>.
        </div>
      </div>
    `;
  }

  function renderInspector(supplier, suppliers, directAffected, transitiveAffected, callbacks) {
    const panel = document.getElementById('network-inspector');
    if (!panel || !supplier) return;
    const esc = getEscaper();
    const risk = QMAP.Risk.assessRisk(supplier);
    const conf = QMAP.Risk.assessConfidence(supplier);

    const upstreamList = (supplier.dependencies || [])
      .map((id) => QMAP.Data.getSupplierById(suppliers, id))
      .filter(Boolean);

    const makeChip = (s, badgeText) => {
      const sr = QMAP.Risk.assessRisk(s);
      return `
        <button type="button" class="dep-chip" data-focus-node="${esc(s.id)}">
          <span class="risk-dot risk-dot-${esc(sr.categoryKey)}"></span>
          <span class="dep-chip-name">${esc(s.name)}</span>
          <span class="dep-chip-meta">${esc(badgeText || sr.category)}</span>
        </button>
      `;
    };

    panel.innerHTML = `
      <div class="inspector-content">
        <div class="inspector-header">
          <div>
            <span class="mono-id">${esc(supplier.id)}</span>
            <h3>${esc(supplier.name)}</h3>
            <p class="muted-text">${esc(supplier.industry)}</p>
          </div>
          <span class="badge badge-${esc(risk.categoryKey)}">${esc(risk.score)} · ${esc(risk.category)}</span>
        </div>

        <dl class="inspector-meta">
          <div><dt>Encryption</dt><dd>${esc(supplier.encryptionMethod)} — ${esc(supplier.encryptionDetail || 'Unspecified')}</dd></div>
          <div><dt>PQC Status</dt><dd><span class="status-pill status-${esc(supplier.pqcStatus.toLowerCase().replace(/\s+/g, '-'))}">${esc(supplier.pqcStatus)}</span></dd></div>
          <div><dt>Confidence</dt><dd>${esc(conf.score)}% (${esc(conf.evidenceStatus)})</dd></div>
          <div><dt>Data Lifetime</dt><dd>${esc(supplier.dataLifetimeYears)} years · ${esc(supplier.businessCriticality)}</dd></div>
        </dl>

        <div class="inspector-group">
          <h4>Upstream Dependencies (${upstreamList.length})</h4>
          <p class="hint-text">Suppliers that <strong>${esc(supplier.name)}</strong> relies upon:</p>
          <div class="chip-list">
            ${upstreamList.length ? upstreamList.map((u) => makeChip(u, 'Upstream')).join('') : '<span class="muted-text">No upstream dependencies mapped.</span>'}
          </div>
        </div>

        <div class="inspector-group">
          <h4>Affected Downstream Suppliers (${directAffected.length + transitiveAffected.length})</h4>
          <p class="hint-text">Suppliers impacted if <strong>${esc(supplier.name)}</strong> experiences compromise or PQC protocol changes:</p>
          <div class="chip-list">
            ${
              directAffected.length + transitiveAffected.length
                ? [
                    ...directAffected.map((d) => makeChip(d, 'Direct')),
                    ...transitiveAffected.map((t) => makeChip(t, 'Transitive'))
                  ].join('')
                : '<span class="muted-text">No downstream suppliers depend on this node.</span>'
            }
          </div>
        </div>

        <div class="inspector-actions">
          <button type="button" class="btn btn-primary btn-sm" id="net-goto-risk">Risk Breakdown</button>
          <button type="button" class="btn btn-secondary btn-sm" id="net-goto-sim">Simulate Upgrade</button>
          <button type="button" class="btn btn-ghost btn-sm" id="net-clear-sel">Clear</button>
        </div>
      </div>
    `;

    panel.querySelectorAll('[data-focus-node]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextId = btn.getAttribute('data-focus-node');
        const target = cy && cy.getElementById(nextId);
        if (target && !target.empty()) {
          selectNode(nextId, suppliers, callbacks);
          cy.animate({ center: { eles: target }, duration: 300 });
        }
      });
    });

    panel.querySelector('#net-goto-risk')?.addEventListener('click', () => {
      if (callbacks?.onOpenRisk) callbacks.onOpenRisk(supplier.id);
    });
    panel.querySelector('#net-goto-sim')?.addEventListener('click', () => {
      if (callbacks?.onOpenSimulator) callbacks.onOpenSimulator(supplier.id);
    });
    panel.querySelector('#net-clear-sel')?.addEventListener('click', () => {
      clearSelection();
    });
  }

  function zoomIn() {
    if (!cy) return;
    cy.zoom({ level: cy.zoom() * 1.25, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }

  function zoomOut() {
    if (!cy) return;
    cy.zoom({ level: cy.zoom() * 0.8, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }

  function fit() {
    if (!cy) return;
    cy.resize();
    cy.fit(undefined, 36);
  }

  function setLayout(name) {
    runLayout(name);
  }

  function setRiskFilter(riskCategory, suppliers, callbacks) {
    currentRiskFilter = riskCategory || 'ALL';
    initOrUpdate(suppliers, callbacks);
  }

  function focusSupplier(supplierId, suppliers, callbacks) {
    if (!cy) initOrUpdate(suppliers, callbacks);
    if (!cy) return;
    const node = cy.getElementById(supplierId);
    if (node && !node.empty()) {
      selectNode(supplierId, suppliers, callbacks);
      cy.animate({ center: { eles: node }, zoom: 1.25, duration: 300 });
    }
  }

  QMAP.Network = {
    initOrUpdate,
    zoomIn,
    zoomOut,
    fit,
    setLayout,
    setRiskFilter,
    clearSelection,
    focusSupplier
  };
})(window);
