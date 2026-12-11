(() => {
  'use strict';
  const cfg = window.ARES_CONFIG;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const number = value => Number.isFinite(Number(value)) ? new Intl.NumberFormat('en-US').format(Number(value)) : '—';
  const state = {
    api: 'pending', rpc: 'pending', apiBase: cfg.entangleApiBase, rpcUrl: cfg.robinhoodRpc,
    lastBlock: null, lastBlockDetail: null, blockHistory: [], latency: null, rpcPromise: null, rpcRetryTimer: null, rpcRetryAttempt: 0, githubTokenHint: false, source: 'checking',
    repoRows: [], orgRows: [], devRows: [], paperRows: [], paperSource: 'offline', dataSource: 'offline', quantumCanvasFrames: [], selectedDiscipline: 'algorithms'
  };

  function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove('show'), 3400);
  }

  function setSourceStatus(status, message) {
    state.api = status;
    const el = $('#source-status');
    if (!el) return;
    el.innerHTML = `<span class="status-dot ${status}"></span><span>${escapeHtml(message)}</span>`;
    el.setAttribute('title', 'Click to configure live data sources');
  }

  function setChainStatus(status, message) {
    state.rpc = status;
    const badge = $('#chain-badge');
    const pageBadge = $('#chain-badge-page');
    [badge, pageBadge].filter(Boolean).forEach(el => {
      el.classList.toggle('online', status === 'online');
      el.classList.toggle('offline', status === 'offline');
      const label = status === 'online' ? 'ROBINHOOD CHAIN LIVE' : status === 'offline' ? 'RPC OFFLINE' : 'VERIFYING RPC';
      el.innerHTML = `<i></i> ${label}`;
    });
    const dot = $('#side-chain-dot');
    if (dot) dot.style.background = status === 'online' ? '#76e7ba' : status === 'offline' ? '#ff788f' : '#e3ba63';
    const side = $('#side-chain-status');
    if (side) side.textContent = status === 'online' ? 'Robinhood Chain verified' : status === 'offline' ? 'RPC not responding' : 'Checking Robinhood Chain';
    const introDot = $('#intro-network-dot');
    if (introDot) introDot.className = `intro-network-dot ${status}`;
    const introLabel = $('#intro-network-label');
    if (introLabel) introLabel.textContent = status === 'online' ? 'ROBINHOOD CHAIN LIVE' : status === 'offline' ? 'ROBINHOOD CHAIN OFFLINE' : 'VERIFYING ROBINHOOD CHAIN';
    const rpcStatus = $('#rpc-status');
    if (rpcStatus) rpcStatus.textContent = status === 'online' ? 'Connected · chain 4663' : status === 'offline' ? 'Unavailable' : 'Checking…';
    const metric = $('#metric-chain-state');
    if (metric) metric.textContent = status === 'online' ? 'Mainnet verified' : status === 'offline' ? 'Provider unreachable' : 'Checking network';
    const foot = $('#chain-foot');
    if (foot) foot.textContent = status === 'online' ? message : status === 'offline' ? message : 'Read-only mainnet check · no wallet required';
  }

  async function fetchJson(url, options = {}, timeoutMs = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...options, signal: controller.signal,
        headers: { Accept: 'application/json', ...(options.headers || {}) }
      });
      const text = await response.text();
      let parsed;
      try { parsed = text ? JSON.parse(text) : {}; } catch { parsed = { message: text.slice(0, 250) }; }
      if (!response.ok) throw new Error(parsed?.detail || parsed?.message || parsed?.error || `HTTP ${response.status}`);
      if (parsed?.error) throw new Error(parsed.error.message || parsed.error);
      return parsed;
    } finally { clearTimeout(timer); }
  }

  function unwrap(obj) {
    let value = obj;
    for (let i = 0; i < 4; i++) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) break;
      const next = value.data ?? value.result ?? value.payload;
      if (next === undefined || next === value) break;
      value = next;
    }
    return value;
  }

  function firstNumber(objects, paths) {
    for (const obj of objects.filter(Boolean)) {
      for (const path of paths) {
        const value = path.split('.').reduce((acc, part) => acc?.[part], obj);
        if (value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value))) return Number(value);
      }
    }
    return null;
  }

  function findArray(obj, keys = []) {
    if (!obj || typeof obj !== 'object') return [];
    if (Array.isArray(obj)) return obj;
    for (const key of keys) {
      const value = key.split('.').reduce((acc, part) => acc?.[part], obj);
      if (Array.isArray(value)) return value;
      if (Array.isArray(value?.items)) return value.items;
      if (Array.isArray(value?.results)) return value.results;
    }
    for (const key of ['items', 'results', 'repositories', 'organizations', 'users', 'contributors', 'data', 'result']) {
      if (Array.isArray(obj[key])) return obj[key];
    }
    return [];
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function repoDetails(repo) {
    const nested = repo?.repository && typeof repo.repository === 'object' ? repo.repository :
      (repo?.repo && typeof repo.repo === 'object' ? repo.repo : {});
    const ownerObject = repo?.owner && typeof repo.owner === 'object' ? repo.owner : {};
    const nestedOwner = nested?.owner && typeof nested.owner === 'object' ? nested.owner : {};
    const fullCandidate = repo?.full_name || repo?.fullName ||
      nested?.full_name || nested?.fullName ||
      (typeof repo?.repository === 'string' ? repo.repository : '') ||
      repo?.slug || nested?.slug ||
      [ownerObject.login || repo?.owner || nestedOwner.login || nested?.owner || '', repo?.name || nested?.name || repo?.project_name || ''].filter(Boolean).join('/');
    const full = String(fullCandidate || repo?.name || nested?.name || 'Quantum repository');
    const [owner, name] = full.includes('/') ? full.split('/') : [ownerObject.login || repo?.owner || nestedOwner.login || nested?.owner || 'GitHub', full];
    return {
      full: `${owner}/${name}`, owner, name,
      description: repo?.description || nested?.description || repo?.summary || nested?.summary || 'Open-source project contributing to quantum computing research and tooling.',
      language: repo?.language || repo?.primary_language || repo?.main_language || nested?.language || '—',
      stars: repo?.stargazers_count ?? repo?.stars ?? repo?.star_count ?? nested?.stargazers_count ?? nested?.stars,
      updated: repo?.updated_at || repo?.updatedAt || repo?.pushed_at || repo?.last_updated || nested?.updated_at || nested?.pushed_at,
      url: repo?.html_url || repo?.url || nested?.html_url || nested?.url || `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
      topics: Array.isArray(repo?.topics) ? repo.topics.slice(0, 12) :
        Array.isArray(nested?.topics) ? nested.topics.slice(0, 12) : []
    };
  }


  // Preserve the maintained research catalogue independently of live API availability.
  // GitHub/Entangle metadata enriches these records but never controls their existence.
  const curatedQuantumCatalogue = [
    ['Qiskit/qiskit', 'Open-source SDK for working with quantum computers and simulators.', 'Python', ['quantum-computing','quantum-circuit','qiskit']],
    ['quantumlib/Cirq', 'Python framework for creating, editing, and running quantum circuits.', 'Python', ['quantum-computing','quantum-circuit','cirq']],
    ['PennyLaneAI/pennylane', 'Cross-platform library for quantum machine learning, quantum computing, and quantum chemistry.', 'Python', ['quantum-machine-learning','quantum-computing','pennylane']],
    ['qutip/qutip', 'Quantum Toolbox in Python for simulating open quantum-system dynamics.', 'Python', ['quantum-physics','quantum-simulation','qutip']],
    ['microsoft/qdk', 'Microsoft Quantum Development Kit and tools for quantum programming.', 'C#', ['quantum-computing','quantum-programming','qdk']],
    ['amazon-braket/amazon-braket-sdk-python', 'Python SDK for building and executing quantum tasks with Amazon Braket.', 'Python', ['quantum-computing','quantum-circuits','amazon-braket']],
    ['NVIDIA/cuda-quantum', 'Programming model and compiler platform for quantum-classical computing.', 'C++', ['quantum-computing','hybrid-computing','cuda-q']],
    ['unitaryfund/mitiq', 'Open-source toolkit for quantum error mitigation.', 'Python', ['quantum-error-mitigation','quantum-computing','mitiq']],
    ['Qiskit/qiskit-aer', 'High-performance simulator for quantum circuits and noise models.', 'C++', ['quantum-simulation','quantum-circuit','qiskit']],
    ['quantumlib/qsim', 'Fast state-vector simulator for quantum circuits.', 'C++', ['quantum-simulation','state-vector','quantum-circuit']],
    ['quantumlib/ReCirq', 'Research-oriented library and examples for quantum computing experiments.', 'Python', ['quantum-research','quantum-computing','cirq']],
    ['qosf/awesome-quantum-software', 'Curated directory of open-source quantum software, libraries, and tools.', '—', ['quantum-software','awesome-list','quantum-computing']],
    ['Qiskit/qiskit-machine-learning', 'Machine-learning tools and algorithms built on Qiskit.', 'Python', ['quantum-machine-learning','qiskit','machine-learning']],
    ['Qiskit/qiskit-nature', 'Quantum computing methods for natural sciences, chemistry, and materials.', 'Python', ['quantum-chemistry','quantum-computing','materials']],
    ['GBisi/qsimbench', 'Benchmark suite and data for quantum circuit simulation.', 'Jupyter Notebook', ['quantum-benchmark','quantum-simulation','qsim']],
    ['QSBench/QSBench-Core-v1.0.0-demo', 'Demo dataset of synthetic quantum circuits for benchmarking and research.', '—', ['quantum-benchmark','quantum-dataset','quantum-circuit']],
    ['quantumlib/Stim', 'Fast stabilizer circuit simulator for quantum error-correction research.', 'C++', ['quantum-error-correction','stabilizer-simulator','quantum-computing']],
    ['open-quantum-safe/liboqs', 'C library for prototyping and evaluating post-quantum cryptographic algorithms.', 'C', ['post-quantum-cryptography','cryptography','liboqs']]
  ].map(([full, description, language, topics]) => {
    const [owner, name] = full.split('/');
    return {
      id: `curated:${full}`, full_name: full, name,
      owner: { login: owner, html_url: `https://github.com/${owner}` },
      html_url: `https://github.com/${full}`,
      description, language, topics,
      stargazers_count: null, forks_count: null,
      updated_at: null, pushed_at: null, license: null,
      _catalogue_fallback: true
    };
  });

  function mergeRepositoryRows(...collections) {
    const merged = new Map();
    const mergeOne = repo => {
      if (!repo || typeof repo !== 'object') return;
      const details = repoDetails(repo);
      const key = String(details.full || '').toLowerCase();
      if (!key || key === '/') return;
      const previous = merged.get(key);
      if (!previous) {
        merged.set(key, { ...repo });
        return;
      }
      const currentIsFallback = Boolean(repo._metadata_fallback || repo._catalogue_fallback);
      const previousIsFallback = Boolean(previous._metadata_fallback || previous._catalogue_fallback);
      const next = { ...previous, ...repo };
      const preferPrevious = field => {
        if ((repo[field] === null || repo[field] === undefined || repo[field] === '') ||
            (currentIsFallback && !previousIsFallback && previous[field] != null && previous[field] !== '')) {
          next[field] = previous[field];
        }
      };
      ['description','language','stargazers_count','stars','star_count','forks_count',
       'updated_at','updatedAt','pushed_at','last_updated','license','html_url','url'].forEach(preferPrevious);
      const previousTopics = Array.isArray(previous.topics) ? previous.topics : [];
      const currentTopics = Array.isArray(repo.topics) ? repo.topics : [];
      next.topics = [...new Set([...previousTopics, ...currentTopics])];
      next._metadata_fallback = currentIsFallback && previousIsFallback;
      next._catalogue_fallback = currentIsFallback && previousIsFallback;
      merged.set(key, next);
    };
    // Seed known projects first so the original 18 stay in a stable, predictable order.
    curatedQuantumCatalogue.forEach(mergeOne);
    collections.forEach(collection => (Array.isArray(collection) ? collection : []).forEach(mergeOne));
    return [...merged.values()];
  }


  function renderOverviewProjectNodes() {
    const wrap = $('#hero-project-nodes');
    if (!wrap) return;
    const positions = [
      [17, 23], [33, 19], [50, 20], [67, 19], [83, 23], [92, 34],
      [91, 61], [82, 77], [67, 83], [50, 86], [33, 83], [17, 77],
      [8, 62], [8, 34], [28, 34], [72, 34], [28, 64], [72, 64]
    ];
    const displayNames = {
      'Qiskit/qiskit': 'QISKIT',
      'quantumlib/Cirq': 'CIRQ',
      'PennyLaneAI/pennylane': 'PENNYLANE',
      'qutip/qutip': 'QUTIP',
      'microsoft/qdk': 'MICROSOFT QDK',
      'amazon-braket/amazon-braket-sdk-python': 'AMAZON BRAKET',
      'NVIDIA/cuda-quantum': 'CUDA-Q',
      'unitaryfund/mitiq': 'MITIQ',
      'Qiskit/qiskit-aer': 'QISKIT AER',
      'quantumlib/qsim': 'QSIM',
      'quantumlib/ReCirq': 'RECIRQ',
      'qosf/awesome-quantum-software': 'AWESOME QUANTUM SOFTWARE',
      'Qiskit/qiskit-machine-learning': 'QISKIT ML',
      'Qiskit/qiskit-nature': 'QISKIT NATURE',
      'GBisi/qsimbench': 'QSIMBENCH',
      'QSBench/QSBench-Core-v1.0.0-demo': 'QSBENCH',
      'quantumlib/Stim': 'STIM',
      'open-quantum-safe/liboqs': 'LIBOQS'
    };
    const catalogue = curatedQuantumCatalogue.slice(0, 18);
    wrap.innerHTML = catalogue.map((repo, index) => {
      const details = repoDetails(repo);
      const full = details.full || repo.full_name;
      const [x, y] = positions[index] || [50, 50];
      const label = displayNames[full] || details.name;
      return `<a class="hero-project-node" href="${escapeHtml(details.url)}" target="_blank" rel="noopener"
        style="--project-x:${x}%;--project-y:${y}%;--project-delay:${index * 55}ms"
        title="${escapeHtml(full)}" aria-label="Open ${escapeHtml(full)} on GitHub">
        <i aria-hidden="true"></i><span>${escapeHtml(label)}</span>
      </a>`;
    }).join('');
  }

  const disciplineCatalog = {
    algorithms: { title: 'Quantum algorithms', icon: '⌘', description: 'Algorithms translate a problem into quantum circuits, measurements, and classical optimization steps. This field includes search, simulation, optimization, and chemistry algorithms.', methods: ['QAOA', 'VQE', 'Grover', 'Shor'], pattern: /qaoa|\bvqe\b|grover|shor|algorithm|openfermion|pyquil|qiskit/i },
    qml: { title: 'Quantum machine learning', icon: '◈', description: 'Quantum machine learning explores how quantum circuits can represent, transform, or learn from data — often in hybrid workflows that combine quantum circuits with classical optimizers.', methods: ['Variational circuits', 'Quantum kernels', 'Hybrid ML', 'PennyLane'], pattern: /quantum.?machine.?learning|\bqml\b|pennylane|tensorflow.?quantum|quantum.?kernel|hybrid/i },
    hardware: { title: 'Hardware & qubits', icon: '⬡', description: 'Quantum hardware builds and controls physical qubits. Research spans superconducting circuits, trapped ions, neutral atoms, photonics, calibration, noise, and error correction.', methods: ['Superconducting', 'Trapped ions', 'Neutral atoms', 'NISQ'], pattern: /qubit|hardware|superconduct|trapped.?ion|neutral.?atom|quantum.?chip|qiskit.?runtime|cuda.?q/i },
    simulation: { title: 'Quantum simulation', icon: '◉', description: 'Classical simulators and tensor-network methods model quantum states and circuits. They help researchers test algorithms and understand where classical simulation becomes difficult.', methods: ['State vector', 'Density matrix', 'Tensor networks', 'QuTiP'], pattern: /simulat|state.?vector|tensor.?network|qutip|qulacs|qibo|cirq|quimb/i },
    chemistry: { title: 'Quantum chemistry & materials', icon: '✧', description: 'Quantum chemistry applies quantum algorithms to molecular energies, chemical reactions, materials, and many-body systems — often through hybrid variational methods.', methods: ['Molecular energy', 'VQE', 'Hamiltonians', 'Materials'], pattern: /quantum.?chem|molecular|chemistry|materials|hamiltonian|fermion|openfermion|vqe/i },
    security: { title: 'Quantum security', icon: '⬢', description: 'Quantum security spans post-quantum cryptography designed to resist quantum attacks and quantum information protocols such as quantum key distribution. These are related but distinct topics.', methods: ['Post-quantum crypto', 'QKD', 'Lattice schemes', 'Cryptanalysis'], pattern: /post.?quantum|crypt|qkd|pqc|liboqs|quantum.?safe|lattice/i }
  };

  function collectRepositoryMetadata(value, depth = 0, result = []) {
    if (value == null || depth > 3) return result;
    if (typeof value === 'string' || typeof value === 'number') {
      result.push(String(value));
      return result;
    }
    if (Array.isArray(value)) {
      value.slice(0, 40).forEach(item => collectRepositoryMetadata(item, depth + 1, result));
      return result;
    }
    if (typeof value === 'object') {
      const keys = [
        'name','full_name','fullName','repository','repo','slug','project_name','projectName',
        'description','summary','topics','topic','keywords','tags','language','primary_language',
        'main_language','technology','technologies','framework','category','categories','labels',
        'metadata','repository_metadata','readme','readme_text'
      ];
      keys.forEach(key => {
        if (Object.prototype.hasOwnProperty.call(value, key)) {
          collectRepositoryMetadata(value[key], depth + 1, result);
        }
      });
    }
    return result;
  }

  function repoSearchText(repo) {
    const r = repoDetails(repo);
    const fields = [
      r.full, r.name, r.description, r.language, ...(r.topics || []),
      ...collectRepositoryMetadata(repo)
    ];
    return fields.join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  }

  function classifyRepositories(rows) {
    const counts = Object.fromEntries(Object.keys(disciplineCatalog).map(key => [key, 0]));
    (rows || []).forEach(repo => {
      const text = repoSearchText(repo);
      Object.entries(disciplineCatalog).forEach(([key, item]) => { if (item.pattern.test(text)) counts[key] += 1; });
    });
    return counts;
  }

  function renderDisciplineCounts(rows) {
    const counts = classifyRepositories(rows);
    const hasSource = state.dataSource !== 'offline' && Array.isArray(rows);
    const scopeCount = rows?.length || 0;
    const countEl = $('#discipline-index-count');
    if (countEl) countEl.textContent = hasSource ? `LIVE INDEX · ${number(scopeCount)} PROJECTS` : 'LIVE INDEX · SOURCE OFFLINE';
    Object.keys(counts).forEach(key => {
      const el = $(`#discipline-count-${key}`);
      if (el) el.textContent = hasSource ? `${counts[key]} indexed` : '— indexed';
    });
    const totals = [
      ['universe-project-count', hasSource ? rows?.length : null], ['universe-org-count', hasSource ? state.orgRows.length : null], ['universe-dev-count', hasSource ? state.devRows.length : null]
    ];
    totals.forEach(([id, value]) => { const el = $(`#${id}`); if (el) el.textContent = value == null ? '—' : number(value); });
    return counts;
  }

  function selectDiscipline(key) {
    const item = disciplineCatalog[key];
    if (!item) return;
    state.selectedDiscipline = key;
    $$('.universe-node, .discipline-node').forEach(node => node.classList.toggle('selected', node.dataset.discipline === key));
    const set = (id, value) => { const el = $(`#${id}`); if (el) el.textContent = value; };
    set('universe-inspector-index', `${String(Object.keys(disciplineCatalog).indexOf(key) + 1).padStart(2, '0')} / 06`);
    set('universe-inspector-icon', item.icon);
    set('universe-inspector-title', item.title);
    set('universe-inspector-description', item.description);
    const methods = $('#universe-inspector-methods');
    if (methods) methods.innerHTML = item.methods.map(method => `<span>${escapeHtml(method)}</span>`).join('');
    const matching = (state.repoRows || []).filter(repo => item.pattern.test(repoSearchText(repo))).slice(0, 4);
    const related = $('#universe-related-projects');
    if (related) {
      related.innerHTML = matching.length ? matching.map(repo => {
        const r = repoDetails(repo);
        return `<a class="related-project" href="${escapeHtml(r.url)}" target="_blank" rel="noopener"><span><b>${escapeHtml(r.name)}</b><small>${escapeHtml(r.owner)} · ${escapeHtml(r.language)}</small></span><i>↗</i></a>`;
      }).join('') : '<div class="related-empty">No indexed repository currently matches this field. Try refreshing the research sources or browse all projects.</div>';
    }
    set('universe-related-count', matching.length ? `${matching.length} MATCHED` : 'NO MATCHES');
    const signal = $('#universe-inspector');
    if (signal) signal.classList.remove('inspector-pulse');
    requestAnimationFrame(() => signal?.classList.add('inspector-pulse'));
  }

  function updateMetric(id, value, stateText) {
    const el = $(`#${id}`);
    if (el && value !== null && value !== undefined) {
      el.textContent = number(value);
      el.classList.add('loaded', 'metric-pop');
      setTimeout(() => el.classList.remove('metric-pop'), 700);
    }
    const statusId = `${id}-state`;
    if (stateText && $(`#${statusId}`)) $(`#${statusId}`).textContent = stateText;
  }

  function beginRepositoryLoading() {
    const table = $('#repo-table');
    if (!table) return;
    const heading = '<div class="repo-row repo-head"><span>PROJECT</span><span>LANGUAGE</span><span class="repo-stars-heading">STARS<small>RELATIVE INDEX</small></span><span>UPDATED</span></div>';
    table.classList.add('is-loading');
    table.innerHTML = heading + Array.from({ length: 7 }, (_, index) => `
      <div class="repo-skeleton" style="--repo-delay:${index * 70}ms">
        <span><i></i><i></i></span><i></i><i></i><i></i>
      </div>`).join('');
    const source = $('#repo-source');
    if (source) source.textContent = 'FETCHING INDEX';
    const status = $('#repo-sync-status');
    if (status) { status.textContent = 'FETCHING REPOSITORIES'; status.dataset.state = 'pending'; }
  }

  function animateRepositoryRows(table) {
    const rows = [...table.querySelectorAll('.repo-row:not(.repo-head)')];
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let completed = 0;
    const completeRow = () => {
      completed += 1;
      if (completed === rows.length) {
        const status = $('#repo-sync-status');
        if (status) { status.textContent = 'LIVE INDEX · SYNCED'; status.dataset.state = 'online'; }
      }
    };
    rows.forEach((row, index) => {
      const delay = index * 125;
      row.style.setProperty('--repo-row-delay', `${delay}ms`);
      const stars = row.querySelector('[data-stars-target]');
      const fill = row.querySelector('[data-star-fill]');
      const target = Math.max(0, Number(stars?.dataset.starsTarget || 0));
      const targetRatio = Math.max(0, Math.min(100, Number(fill?.dataset.starFill || 0)));

      if (reduced) {
        if (stars) stars.textContent = number(target);
        if (fill) fill.style.width = `${targetRatio}%`;
        row.classList.add('is-visible', 'is-loaded');
        completeRow();
        return;
      }

      if (stars) stars.textContent = '0';
      if (fill) fill.style.width = '0%';
      requestAnimationFrame(() => row.classList.add('is-visible'));

      const startAt = performance.now() + delay;
      const duration = 1350;
      const countFrame = now => {
        if (!row.isConnected) return;
        const progress = Math.max(0, Math.min(1, (now - startAt) / duration));
        const eased = 1 - Math.pow(1 - progress, 3);
        if (stars) stars.textContent = number(Math.round(target * eased));
        if (fill) fill.style.width = `${(targetRatio * eased).toFixed(2)}%`;
        if (progress < 1) {
          requestAnimationFrame(countFrame);
        } else {
          row.classList.add('is-loaded');
          completeRow();
        }
      };
      requestAnimationFrame(countFrame);
    });
  }

  function displayRepositories(rows, source = 'LIVE DATA') {
    const table = $('#repo-table');
    if (!table) return false;
    const heading = '<div class="repo-row repo-head"><span>PROJECT</span><span>LANGUAGE</span><span class="repo-stars-heading">STARS<small>RELATIVE INDEX</small></span><span>UPDATED</span></div>';
    table.classList.remove('is-loading');
    if (!Array.isArray(rows) || !rows.length) {
      table.innerHTML = heading + '<div class="repo-empty">No live repository records were returned by the connected sources.</div>';
      if ($('#repo-source')) $('#repo-source').textContent = source;
      const status = $('#repo-sync-status');
      if (status) {
        status.textContent = source === 'SOURCE OFFLINE' ? 'SOURCE OFFLINE' : 'NO RECORDS';
        status.dataset.state = 'offline';
      }
      return false;
    }

    const displayed = rows.slice(0, 8).map(repo => ({ repo, details: repoDetails(repo) }));
    const maxStars = Math.max(1, ...displayed.map(({ details }) => {
      const value = Number(details.stars);
      return Number.isFinite(value) && value > 0 ? value : 0;
    }));

    const content = displayed.map(({ repo, details: r }) => {
      const stars = r.stars == null ? null : Math.max(0, Number(r.stars) || 0);
      const relative = stars == null ? 0 : Math.round((stars / maxStars) * 100);
      const starMarkup = stars == null
        ? '<span class="repo-stars-cell"><strong class="repo-stars">—</strong></span>'
        : `<span class="repo-stars-cell">
             <strong class="repo-stars" data-stars-target="${stars}">0</strong>
             <span class="repo-star-track" title="Relative to the highest star count in this displayed repository sample">
               <i data-star-fill="${relative}"></i>
             </span>
           </span>`;
      return `<div class="repo-row">
        <span class="repo-name">
          <b><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.name)}</a></b>
          <small>${escapeHtml(r.full)}</small>
        </span>
        <span>${escapeHtml(r.language)}</span>
        ${starMarkup}
        <span>${escapeHtml(formatDate(r.updated))}</span>
      </div>`;
    }).join('');

    table.innerHTML = heading + content;
    if ($('#repo-source')) $('#repo-source').textContent = source;
    const status = $('#repo-sync-status');
    if (status) {
      status.textContent = 'RENDERING LIVE DATA';
      status.dataset.state = 'online';
    }
    animateRepositoryRows(table);
    return true;
  }

  function displayResearchCards(rows) {
    const grid = $('#research-grid');
    if (!grid) return false;
    if (!Array.isArray(rows) || !rows.length) {
      grid.innerHTML = '<div class="data-empty">No live repository matches are available from the current sources.</div>';
      return false;
    }
    const colors = ['purple', 'mint', 'blue', 'pink', 'amber'];
    grid.innerHTML = rows.map((repo, index) => {
      const r = repoDetails(repo);
      const topics = r.topics.length ? r.topics : [r.language, 'Quantum research'].filter(Boolean);
      const initial = (r.name || 'Q').slice(0, 1).toUpperCase();
      const catalogueOnly = Boolean(repo._metadata_fallback || repo._catalogue_fallback);
      const sourceLabel = catalogueOnly ? 'CURATED INDEX' : 'GITHUB LIVE';
      const stars = r.stars == null ? '—' : number(r.stars);
      return `<article class="research-card g2 reveal-card"><div class="repo-card-top"><span class="watch-icon ${colors[index % colors.length]}">${escapeHtml(initial)}</span><span class="watch-tag">${sourceLabel}</span></div><h3>${escapeHtml(r.name)}</h3><p>${escapeHtml(r.description)}</p><div class="topic-list">${topics.slice(0, 3).map(topic => `<span>${escapeHtml(topic)}</span>`).join('')}</div><div class="research-card-foot"><span>★ ${stars} · ${escapeHtml(r.language)}</span><a href="${escapeHtml(r.url)}" target="_blank" rel="noopener">GitHub ↗</a></div></article>`;
    }).join('');
    observeReveal();
    return true;
  }

  function displayOrganizations(rows) {
    const wrap = $('#organization-grid');
    if (!wrap) return false;
    if (!Array.isArray(rows) || !rows.length) {
      wrap.innerHTML = '<div class="data-empty">No live organization matches are available from the current sources.</div>';
      return false;
    }
    wrap.innerHTML = rows.slice(0, 8).map((org, index) => {
      const name = org.login || org.name || org.full_name || 'Quantum organization';
      const description = org.description || org.bio || org.summary || `GitHub organization · ${number(org.followers ?? org.followers_count ?? 0)} followers`;
      const url = org.html_url || org.url || `https://github.com/${encodeURIComponent(name)}`;
      const initials = String(name).split(/[-_\s]/).filter(Boolean).slice(0, 2).map(v => v[0]).join('').toUpperCase();
      return `<article class="org-card g2 reveal-card"><div class="org-avatar">${escapeHtml(initials || 'Q')}</div><div><h3>${escapeHtml(name)}</h3><p>${escapeHtml(description)}</p><span class="topic-list"><i>GitHub live</i><i>Organization</i></span></div><a href="${escapeHtml(url)}" target="_blank" rel="noopener">Explore ↗</a></article>`;
    }).join('');
    observeReveal();
    return true;
  }

  function renderEntangleGraph(graph) {
    const svg = $('.network-svg');
    const badge = $('#network-source');
    const note = $('#network-disclaimer');
    if (!svg || !graph) return false;
    const payload = unwrap(graph) || {};
    const nodes = findArray(payload, ['nodes', 'graph.nodes', 'network.nodes', 'vertices', 'data.nodes', 'items']);
    const edges = findArray(payload, ['edges', 'graph.edges', 'network.edges', 'links', 'relationships', 'data.edges']);
    if (!nodes.length || !edges.length) return false;

    const getId = value => {
      if (value && typeof value === 'object') return value.id ?? value._id ?? value.node_id ?? value.login ?? value.name ?? '';
      return value ?? '';
    };
    const prepared = nodes.slice(0, 34).map((node, index, all) => {
      const angle = (Math.PI * 2 * index / all.length) - Math.PI / 2;
      const id = getId(node);
      return {
        id: String(id),
        label: String(node.label ?? node.name ?? node.login ?? node.username ?? node.full_name ?? id ?? `Node ${index + 1}`),
        kind: String(node.type ?? node.kind ?? node.entity_type ?? 'node').toLowerCase(),
        x: 450 + Math.cos(angle) * 320,
        y: 215 + Math.sin(angle) * 158
      };
    });
    const byId = new Map(prepared.map(node => [node.id, node]));
    const edgeMarkup = edges.slice(0, 90).map(edge => {
      const from = getId(edge.source ?? edge.from ?? edge.source_id ?? edge.org_id);
      const to = getId(edge.target ?? edge.to ?? edge.target_id ?? edge.repo_id);
      const a = byId.get(String(from));
      const b = byId.get(String(to));
      return a && b ? `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" />` : '';
    }).join('');
    if (!edgeMarkup) return false;
    const palette = ['#dba180', '#9c91d9', '#7ecab9', '#e58c91'];
    const nodeMarkup = prepared.map((node, index) => {
      const color = palette[index % palette.length];
      const label = escapeHtml(node.label.length > 21 ? `${node.label.slice(0, 19)}…` : node.label);
      const radius = index === 0 ? 18 : 9 + (index % 4) * 1.7;
      return `<g class="live-graph-node"><circle cx="${node.x.toFixed(1)}" cy="${node.y.toFixed(1)}" r="${radius}" fill="${color}"/><text x="${node.x.toFixed(1)}" y="${(node.y + radius + 14).toFixed(1)}" text-anchor="middle">${label}</text></g>`;
    }).join('');
    svg.innerHTML = `<g class="network-edges live-edges">${edgeMarkup}</g><g class="network-nodes live-nodes">${nodeMarkup}</g>`;
    if (badge) badge.textContent = `ENTANGLE LIVE GRAPH · ${prepared.length} NODES`;
    if (note) note.textContent = 'Live collaboration graph from Entangle Core. Nodes and edges are drawn from the API response; the displayed subset is capped for browser performance.';
    return true;
  }

  function setTechnologySignalStatus(label, state = 'pending') {
    const status = $('#watch-sync-status');
    if (!status) return;
    const text = status.querySelector('b');
    if (text) text.textContent = label;
    status.dataset.state = state;
  }

  function beginTechnologySignalsLoading() {
    const wrap = $('#technology-signals');
    if (!wrap) return;
    setTechnologySignalStatus('SYNCING REPOSITORIES', 'pending');
    wrap.classList.add('is-loading');
    wrap.innerHTML = Array.from({ length: 5 }, (_, index) => `
      <div class="watch-skeleton" style="--skeleton-delay:${index * 85}ms">
        <span class="watch-skeleton-icon"></span>
        <span class="watch-skeleton-copy"><i></i><i></i></span>
        <span class="watch-skeleton-tag"></span>
      </div>`).join('');
  }

  function animateTechnologySignalRows(wrap) {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rows = [...wrap.querySelectorAll('.watch-row')];
    rows.forEach((row, index) => {
      const delay = index * 115;
      row.style.setProperty('--watch-row-delay', `${delay}ms`);
      const value = row.querySelector('[data-count-target]');
      const target = Math.max(0, Number(value?.dataset.countTarget || 0));
      if (value) value.textContent = reduced ? number(target) : '0';
      if (reduced) {
        row.classList.add('is-visible');
        return;
      }
      requestAnimationFrame(() => row.classList.add('is-visible'));
      if (!value) return;
      const startAt = performance.now() + delay;
      const duration = 860;
      const tick = now => {
        if (!value.isConnected) return;
        const progress = Math.min(1, Math.max(0, (now - startAt) / duration));
        const eased = 1 - Math.pow(1 - progress, 3);
        value.textContent = number(Math.round(target * eased));
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function displayTechnologySignals(rows) {
    const wrap = $('#technology-signals');
    if (!wrap) return;
    const catalog = [
      ['Qiskit', /qiskit/i, 'Quantum software framework'],
      ['Cirq', /\bcirq\b/i, 'Quantum circuit framework'],
      ['PennyLane', /pennylane/i, 'Quantum machine learning'],
      ['CUDA-Q', /cuda.?q/i, 'Hybrid quantum-classical programming'],
      ['QuTiP', /qutip/i, 'Quantum dynamics simulation'],
      ['QAOA / VQE', /qaoa|\bvqe\b/i, 'Variational quantum algorithms'],
      ['Quantum ML', /quantum.?machine.?learning|\bqml\b/i, 'Quantum machine learning research'],
      ['OpenQASM', /openqasm/i, 'Quantum instruction language']
    ];
    const matches = new Map();
    (Array.isArray(rows) ? rows : []).forEach(repo => {
      const text = repoSearchText(repo);
      catalog.forEach(([name, pattern, description]) => {
        if (pattern.test(text)) {
          const current = matches.get(name) || { name, description, count: 0 };
          current.count += 1;
          matches.set(name, current);
        }
      });
    });
    const colors = ['purple', 'blue', 'mint', 'pink', 'amber'];
    const technologyGlyph = name => {
      const icons = {
        'Qiskit': `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="3"/><ellipse cx="16" cy="16" rx="12" ry="5.5" transform="rotate(35 16 16)"/><ellipse cx="16" cy="16" rx="12" ry="5.5" transform="rotate(-35 16 16)"/><circle cx="7" cy="9" r="1.7"/><circle cx="25" cy="23" r="1.7"/></svg>`,
        'Cirq': `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 8h20M6 16h20M6 24h20M10 5v6M16 13v6M23 21v6"/><circle cx="10" cy="8" r="2.5"/><circle cx="16" cy="16" r="2.5"/><circle cx="23" cy="24" r="2.5"/></svg>`,
        'PennyLane': `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 8l9 8-9 8M25 8l-9 8 9 8M16 4v24"/><circle cx="7" cy="8" r="2"/><circle cx="7" cy="24" r="2"/><circle cx="25" cy="8" r="2"/><circle cx="25" cy="24" r="2"/><circle cx="16" cy="16" r="2.5"/></svg>`,
        'CUDA-Q': `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="8" y="8" width="16" height="16" rx="3"/><path d="M12 3v5M20 3v5M12 24v5M20 24v5M3 12h5M3 20h5M24 12h5M24 20h5"/><path d="M12 16h8M16 12v8"/><circle cx="16" cy="16" r="2.2"/></svg>`,
        'QuTiP': `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 17c3.2 0 3.2-9 6.5-9s3.3 16 6.5 16 3.3-16 6.5-16S25.8 17 29 17"/><path d="M4 26h24" opacity=".5"/></svg>`,
        'QAOA / VQE': `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 8h7l4 8 4-8h7M5 24h7l4-8 4 8h7"/><circle cx="5" cy="8" r="2"/><circle cx="27" cy="8" r="2"/><circle cx="5" cy="24" r="2"/><circle cx="27" cy="24" r="2"/><circle cx="16" cy="16" r="2"/></svg>`,
        'Quantum ML': `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 8l9 8-9 8M25 8l-9 8 9 8"/><path d="M7 8l18 16M7 24L25 8"/><circle cx="7" cy="8" r="2"/><circle cx="7" cy="24" r="2"/><circle cx="16" cy="16" r="2.6"/><circle cx="25" cy="8" r="2"/><circle cx="25" cy="24" r="2"/></svg>`,
        'OpenQASM': `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M11 6H7v20h4M21 6h4v20h-4M13 16h6M16 12v8"/><circle cx="16" cy="16" r="2.5"/></svg>`
      };
      return icons[name] || `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l11 6v14l-11 6-11-6V9z"/><path d="M5 9l11 7 11-7M16 16v13"/><circle cx="16" cy="16" r="3"/></svg>`;
    };
    const signals = [...matches.values()].sort((a, b) => b.count - a.count).slice(0, 5);
    wrap.classList.remove('is-loading');
    if (!signals.length) {
      const liveRows = (Array.isArray(rows) ? rows : []).slice(0, 5);
      if (liveRows.length) {
        setTechnologySignalStatus('LIVE REPOSITORY SAMPLE', 'online');
        const fallbackSignals = liveRows.map(repo => {
          const details = repoDetails(repo);
          return { name: details.name, description: details.description, count: 1 };
        });
        wrap.innerHTML = fallbackSignals.map((item, index) => `<div class="watch-row" style="--watch-row-delay:${index * 115}ms"><span class="watch-icon ${colors[index % colors.length]}">${technologyGlyph(item.name)}</span><div class="watch-row-copy"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.description)}</small><span class="watch-row-signal"><i></i> LIVE REPOSITORY</span></div><span class="watch-tag"><strong data-count-target="1">0</strong> REPO</span></div>`).join('');
        animateTechnologySignalRows(wrap);
        return;
      }
      setTechnologySignalStatus('NO LIVE DATA', 'offline');
      wrap.innerHTML = '<div class="watch-empty-state"><span class="watch-empty-orb"></span><b>Waiting for repository data</b><small>The connected source has not returned repository records yet. Use Refresh to try again.</small></div>';
      return;
    }
    setTechnologySignalStatus('LIVE INDEX · RECEIVED', 'online');
    wrap.innerHTML = signals.map((item, index) => `<div class="watch-row" style="--watch-row-delay:${index * 115}ms"><span class="watch-icon ${colors[index % colors.length]}">${technologyGlyph(item.name)}</span><div class="watch-row-copy"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.description)}</small><span class="watch-row-signal"><i></i> REPOSITORY SIGNAL</span></div><span class="watch-tag"><strong data-count-target="${item.count}">0</strong> REPOS</span></div>`).join('');
    animateTechnologySignalRows(wrap);
  }

  function displayDevelopers(rows) {
    const list = $('#developer-live-list');
    if (!list) return false;
    if (!Array.isArray(rows) || !rows.length) {
      list.innerHTML = '<div class="developer-empty">No live developer profiles returned by the current sources.</div>';
      return false;
    }
    list.innerHTML = rows.slice(0, 8).map(user => {
      const login = user.login || user.name || 'Contributor';
      const url = user.html_url || `https://github.com/${encodeURIComponent(login)}`;
      const avatar = user.avatar_url ? `<img src="${escapeHtml(user.avatar_url)}" alt="" loading="lazy">` : `<span>${escapeHtml(login.slice(0, 1).toUpperCase())}</span>`;
      return `<a class="developer-chip" href="${escapeHtml(url)}" target="_blank" rel="noopener">${avatar}<b>${escapeHtml(login)}</b><small>GitHub</small></a>`;
    }).join('');
    return true;
  }

  function formatFullDate(value) {
    if (!value) return 'Date unavailable';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function renderEdaDashboard(rows) {
    const repos = Array.isArray(rows) ? rows : [];
    const valid = repos.filter(repo => repo && (repo.full_name || repo.name));
    const totalStars = valid.reduce((sum, repo) => sum + Number(repo.stargazers_count ?? repo.stars ?? 0), 0);
    const totalForks = valid.reduce((sum, repo) => sum + Number(repo.forks_count ?? repo.forks ?? 0), 0);
    const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const recent = valid.filter(repo => repo.pushed_at && new Date(repo.pushed_at).getTime() >= since).length;
    const languages = new Map();
    const licenses = new Map();
    valid.forEach(repo => {
      const language = repo.language || 'Not specified';
      languages.set(language, (languages.get(language) || 0) + 1);
      const license = repo.license?.spdx_id || repo.license?.name || 'Not specified';
      licenses.set(license, (licenses.get(license) || 0) + 1);
    });
    setText('eda-repo-count', number(valid.length));
    setText('eda-star-total', number(totalStars));
    setText('eda-fork-total', number(totalForks));
    setText('eda-active-30d', number(recent));
    setText('eda-scope-note', `${valid.length} tracked public repositories · GitHub REST metadata · updated ${new Date().toLocaleTimeString()}`);

    const langWrap = $('#eda-language-chart');
    if (langWrap) {
      const entries = [...languages.entries()].sort((a,b) => b[1]-a[1]).slice(0,6);
      const max = Math.max(1, ...entries.map(item => item[1]));
      langWrap.innerHTML = entries.length ? entries.map(([name,count],i) => `<div class="eda-bar-row"><div class="eda-bar-label"><span>${escapeHtml(name)}</span><b>${count}</b></div><div class="eda-bar-track"><i class="eda-bar-fill tone-${i%5}" style="--bar:${(count/max*100).toFixed(1)}%"></i></div></div>`).join('') : '<div class="data-empty">Language statistics will appear when GitHub responds.</div>';
    }

    const domainWrap = $('#eda-domain-chart');
    if (domainWrap) {
      const counts = classifyRepositories(valid);
      const entries = Object.entries(counts).map(([key,count]) => ({ key, count, label: disciplineCatalog[key]?.title || key })).sort((a,b) => b.count-a.count);
      const max = Math.max(1, ...entries.map(item => item.count));
      domainWrap.innerHTML = entries.map((item,i) => `<div class="eda-bar-row"><div class="eda-bar-label"><span>${escapeHtml(item.label)}</span><b>${item.count}</b></div><div class="eda-bar-track"><i class="eda-bar-fill tone-${(i+1)%5}" style="--bar:${(item.count/max*100).toFixed(1)}%"></i></div></div>`).join('');
    }

    const activityWrap = $('#eda-activity-chart');
    if (activityWrap) {
      const monthBuckets = [];
      const now = new Date();
      for (let offset=5; offset>=0; offset--) {
        const date = new Date(now.getFullYear(), now.getMonth()-offset, 1);
        monthBuckets.push({ key:`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`, label:date.toLocaleDateString(undefined,{month:'short'}), count:0 });
      }
      valid.forEach(repo => {
        if (!repo.pushed_at) return;
        const date = new Date(repo.pushed_at);
        const key = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
        const bucket = monthBuckets.find(item => item.key === key);
        if (bucket) bucket.count++;
      });
      const max = Math.max(1, ...monthBuckets.map(item=>item.count));
      activityWrap.innerHTML = monthBuckets.map(item => `<div class="eda-column"><div class="eda-column-value">${item.count}</div><div class="eda-column-track"><i style="--height:${Math.max(4,item.count/max*100)}%"></i></div><small>${item.label}</small></div>`).join('');
    }

    const licenseWrap = $('#eda-license-list');
    if (licenseWrap) {
      const entries = [...licenses.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4);
      licenseWrap.innerHTML = entries.length ? entries.map(([name,count]) => `<span><b>${escapeHtml(name)}</b><i>${count}</i></span>`).join('') : '<span>License metadata unavailable</span>';
    }
    renderBenchmarkDirectory(valid);
    renderRepoPulse(valid);
  }

  function renderBenchmarkDirectory(rows) {
    const wrap = $('#benchmark-directory');
    if (!wrap) return;
    const lookup = new Map((rows || []).map(repo => [String(repo.full_name || '').toLowerCase(), repo]));
    const resources = [
      { key:'QSBench/QSBench-Core-v1.0.0-demo', title:'QSBench Core', type:'SYNTHETIC DATASET', desc:'A public demo subset of synthetic quantum circuits for QML and circuit benchmarking. The QSBench organization describes the core demo as 2,000 circuits.', note:'Dataset terms: CC BY-NC 4.0 · check restrictions before commercial reuse.', url:'https://github.com/QSBench/QSBench-Core-v1.0.0-demo', tone:'purple' },
      { key:'GBisi/qsimbench', title:'QSimBench', type:'EXECUTION BENCHMARK', desc:'Precomputed quantum-circuit execution outcomes with algorithm, input-size, backend, and noise-model metadata.', note:'Repository license: AGPL-3.0 · linked as an external resource, not bundled.', url:'https://github.com/GBisi/qsimbench', tone:'blue' },
      { key:'unitaryfund/mitiq', title:'Mitiq', type:'ERROR MITIGATION', desc:'Open-source tooling for quantum error-mitigation methods across quantum programming frameworks.', note:'Live repository metadata is shown when available.', url:'https://github.com/unitaryfund/mitiq', tone:'mint' },
      { key:'Qiskit/qiskit-aer', title:'Qiskit Aer', type:'CIRCUIT SIMULATOR', desc:'High-performance quantum circuit simulation with configurable noise models for local experiments.', note:'Live repository metadata is shown when available.', url:'https://github.com/Qiskit/qiskit-aer', tone:'amber' }
    ];
    wrap.innerHTML = resources.map(item => {
      const repo = lookup.get(item.key.toLowerCase());
      const stars = repo ? `★ ${number(repo.stargazers_count || 0)}` : 'GitHub resource';
      const license = repo?.license?.spdx_id || item.note;
      return `<article class="benchmark-card ${item.tone}"><div class="benchmark-top"><span>${item.type}</span><i>↗</i></div><h3>${item.title}</h3><p>${item.desc}</p><div class="benchmark-meta"><b>${escapeHtml(stars)}</b><small>${escapeHtml(license)}</small></div><a href="${item.url}" target="_blank" rel="noopener">Open source ↗</a></article>`;
    }).join('');
  }

  function renderRepoPulse(rows) {
    const wrap = $('#repo-pulse-feed');
    if (!wrap) return;
    const latest = [...(rows || [])].filter(repo => repo.pushed_at).sort((a,b)=>new Date(b.pushed_at)-new Date(a.pushed_at)).slice(0,7);
    if (!latest.length) { wrap.innerHTML = '<div class="data-empty">Recent push signals will appear when repository metadata is available.</div>'; return; }
    wrap.innerHTML = latest.map(repo => {
      const r = repoDetails(repo);
      return `<a class="repo-pulse-row" href="${escapeHtml(r.url)}" target="_blank" rel="noopener"><span class="repo-pulse-mark">↗</span><span><b>${escapeHtml(r.full)}</b><small>${escapeHtml(r.description)}</small></span><time>${escapeHtml(formatFullDate(repo.pushed_at))}</time></a>`;
    }).join('');
  }

  function renderPublicationAnalytics(payload) {
    const works = Array.isArray(payload?.works) ? payload.works : [];
    state.paperRows = works;
    state.paperSource = works.length ? 'openalex' : 'offline';
    const cites = works.reduce((sum, work) => sum + Number(work.cited_by_count || 0), 0);
    const openAccess = works.filter(work => work.open_access?.is_oa === true).length;
    const years = new Map();
    works.forEach(work => {
      const year = String(work.publication_date || '').slice(0,4);
      if (/^20\d{2}$/.test(year)) years.set(year, (years.get(year) || 0) + 1);
    });
    setText('eda-paper-count', number(works.length));
    setText('eda-citation-sum', number(cites));
    setText('eda-open-access', works.length ? `${Math.round(openAccess/works.length*100)}%` : '—');
    setText('paper-source', works.length ? (payload.partial ? 'OPENALEX · PARTIAL SAMPLE' : 'OPENALEX · LIVE SAMPLE') : 'OPENALEX OFFLINE');
    setText('paper-scope-note', works.length ? `${works.length} records returned across ${payload.query_count || 0} keyword searches · sample, not a full literature census.` : 'OpenAlex did not return records. Research repository analytics remain available separately.');
    const yearWrap = $('#eda-publication-chart');
    if (yearWrap) {
      const currentYear = new Date().getFullYear();
      const yearsToShow = Array.from({length:6},(_,i)=>String(currentYear-5+i));
      const max = Math.max(1,...yearsToShow.map(year=>years.get(year)||0));
      yearWrap.innerHTML = yearsToShow.map(year=>`<div class="eda-column"><div class="eda-column-value">${years.get(year)||0}</div><div class="eda-column-track"><i style="--height:${Math.max(3,(years.get(year)||0)/max*100)}%"></i></div><small>${year.slice(2)}</small></div>`).join('');
    }
    const feed = $('#publication-feed');
    if (!feed) return;
    if (!works.length) { feed.innerHTML = '<div class="data-empty">Live publication records will appear when OpenAlex responds.</div>'; return; }
    feed.innerHTML = works.slice(0,7).map((work,index) => {
      const title = work.display_name || 'Untitled research work';
      const authors = (work.authorships || []).slice(0,2).map(item=>item.author?.display_name).filter(Boolean).join(', ');
      const source = work.primary_location?.source?.display_name || work.type || 'Research work';
      const doi = work.doi || work.id || '#';
      const url = doi.startsWith('http') ? doi : `https://doi.org/${doi}`;
      const oa = work.open_access?.is_oa === true ? '<i class="oa-mark">OPEN ACCESS</i>' : '';
      return `<article class="publication-row"><span class="publication-index">${String(index+1).padStart(2,'0')}</span><div class="publication-main"><a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(title)}</a><small>${escapeHtml(authors || 'Author details not supplied')} · ${escapeHtml(source)}</small></div><div class="publication-stats"><b>${number(work.cited_by_count || 0)}</b><small>CITATIONS</small>${oa}</div></article>`;
    }).join('');
  }

  async function loadResearchPapers() {
    const source = $('#paper-source');
    if (source) source.textContent = 'OPENALEX · SYNCING';
    try {
      const response = await fetchJson('/proxy/research/papers', {}, 30000);
      renderPublicationAnalytics(response);
    } catch (error) {
      console.warn('[ARES] OpenAlex research source unavailable:', error.message);
      renderPublicationAnalytics({ works: [], query_count: 0 });
      setText('paper-source', 'OPENALEX OFFLINE');
    }
  }

  function getCount(data, keys) {
    return firstNumber([data, data?.metrics, data?.counts, data?.kpis, data?.summary], keys);
  }

  async function loadEntangleCore() {
    const base = (cfg.entangleProxyBase && state.apiBase === cfg.entangleApiBase ? cfg.entangleProxyBase : state.apiBase).replace(/\/+$/, '');
    const jobs = await Promise.all([
      fetchJson(`${base}/health`).catch(() => null),
      fetchJson(`${base}/dashboard/stats`).catch(() => null),
      fetchJson(`${base}/stats`).catch(() => null),
      fetchJson(`${base}/repositories?page=1&limit=10`).catch(() => null),
      fetchJson(`${base}/organizations?page=1&limit=8`).catch(() => null),
      fetchJson(`${base}/users?page=1&limit=8`).catch(() => null),
      fetchJson(`${base}/network/contributors`).catch(() => null)
    ]);
    const [health, dashboard, stats, repos, orgs, users, networkGraph] = jobs;
    if (![health, dashboard, stats, repos, orgs, users].some(Boolean)) throw new Error('Entangle Core API did not respond');
    const d = unwrap(dashboard) || {};
    const b = unwrap(stats) || {};
    const h = unwrap(health) || {};
    const repoRows = findArray(unwrap(repos), ['repositories', 'items', 'results', 'data']);
    const orgRows = findArray(unwrap(orgs), ['organizations', 'items', 'results', 'data']);
    const devRows = findArray(unwrap(users), ['users', 'developers', 'contributors', 'items', 'results', 'data']);
    const repoCount = getCount(d, ['repositories', 'total_repositories', 'totalRepositories', 'totalRepos', 'total_repos', 'repos', 'counts.repositories', 'kpis.repositories'])
      ?? getCount(b, ['repositories', 'total_repositories', 'totalRepositories', 'totalRepos', 'repos']);
    const orgCount = getCount(d, ['organizations', 'total_organizations', 'totalOrganizations', 'totalOrgs', 'orgs', 'counts.organizations', 'kpis.organizations'])
      ?? getCount(b, ['organizations', 'total_organizations', 'totalOrganizations', 'totalOrgs', 'orgs']);
    const userCount = getCount(d, ['users', 'developers', 'total_users', 'total_developers', 'totalUsers', 'totalDevelopers', 'counts.users', 'kpis.users'])
      ?? getCount(b, ['users', 'developers', 'total_users', 'total_developers']);
    const hasUsefulData = repoRows.length || orgRows.length || devRows.length || repoCount !== null || orgCount !== null || userCount !== null;
    if (!hasUsefulData) throw new Error('Entangle API is responding but returned no usable dashboard data');
    return { source: 'ENTANGLE CORE LIVE', repoRows, orgRows, devRows, repoCount, orgCount, userCount, networkGraph, health: h };
  }

  async function loadGithubFallback() {
    const base = cfg.githubApiBase.replace(/\/+$/, '');
    try {
      // The server builds this index from several upstream GitHub requests. Give
      // the first cold-start request enough time to finish instead of aborting
      // at the generic 12-second API timeout (a later manual refresh then
      // appeared to work only because the server cache had warmed).
      const curated = await fetchJson(`${base}/curated`, {}, 35000);
      const payload = unwrap(curated) || {};
      const sourceRows = findArray(payload, ['repositories', 'items', 'results']);
      const repoRows = mergeRepositoryRows(sourceRows);
      const orgRows = findArray(payload, ['organizations', 'items', 'orgs']);
      const devRows = findArray(payload, ['developers', 'users', 'contributors']);
      const liveCount = Number(payload.live_metadata_count ?? sourceRows.filter(repo => !repo._metadata_fallback).length);
      return {
        source: liveCount < curatedQuantumCatalogue.length
          ? 'GITHUB REST · CURATED QUANTUM CATALOGUE · PARTIAL METADATA'
          : 'GITHUB REST · CURATED QUANTUM PROJECTS',
        repoRows, orgRows, devRows,
        repoCount: Math.max(Number(payload.tracked_project_count ?? payload.total_count ?? 0), repoRows.length),
        orgCount: Number(payload.summary?.organizations ?? orgRows.length),
        userCount: Number(payload.summary?.contributor_sample ?? devRows.length)
      };
    } catch (error) { console.warn('[ARES] Curated GitHub index unavailable:', error.message); }
    const route = (kind, perPage) => `${base}/${kind}?per_page=${perPage}`;
    const searchResults = await Promise.allSettled([
      fetchJson(route('repositories', 20)), fetchJson(route('organizations', 8)), fetchJson(route('developers', 8))
    ]);
    const repos = searchResults[0].status === 'fulfilled' ? searchResults[0].value : {};
    const orgs = searchResults[1].status === 'fulfilled' ? searchResults[1].value : {};
    const developers = searchResults[2].status === 'fulfilled' ? searchResults[2].value : {};
    const searchRepoRows = findArray(repos, ['items', 'repositories', 'results']);
    const repoRows = mergeRepositoryRows(searchRepoRows);
    const orgRows = findArray(orgs, ['items', 'organizations', 'results']);
    const devRows = findArray(developers, ['items', 'users', 'developers', 'results']);
    if (!repoRows.length && !orgRows.length && !devRows.length) throw new Error('GitHub Search API returned no Quantum matches and the curated catalogue was unavailable');
    return {
      source: searchRepoRows.length ? 'GITHUB SEARCH API + CURATED QUANTUM CATALOGUE' : 'CURATED QUANTUM CATALOGUE · GITHUB SEARCH OFFLINE',
      repoRows, orgRows, devRows,
      repoCount: Math.max(Number.isFinite(repos.total_count) ? repos.total_count : 0, repoRows.length),
      orgCount: Number.isFinite(orgs.total_count) ? orgs.total_count : orgRows.length,
      userCount: Number.isFinite(developers.total_count) ? developers.total_count : devRows.length
    };
  }

  async function loadEntangle() {
    setSourceStatus('pending', 'QUANTUM DATA · SYNCING');
    beginTechnologySignalsLoading();
    beginRepositoryLoading();
    const refresh = $('#refresh-all');
    refresh?.classList.add('is-refreshing');
    try {
      let data;
      let coreError = null;
      try { data = await loadEntangleCore(); }
      catch (error) { coreError = error; }

      // Always merge the curated GitHub index with Entangle's analytics page.
      // This creates a broader project sample even when Entangle itself is healthy.
      try {
        const github = await loadGithubFallback();
        if (data) {
          const mergedRepositories = mergeRepositoryRows(data.repoRows || [], github.repoRows || []);
          const mergePeople = (a, b, key) => [...new Map([...(a || []), ...(b || [])].map(item => [String(item[key] || item.login || item.name || ''), item])).values()].filter(item => item && (item.login || item.name));
          data = {
            ...data,
            source: coreError
              ? 'GITHUB CURATED · ENTANGLE CORE PARTIAL'
              : (String(github.source || '').includes('OFFLINE') || String(github.source || '').includes('PARTIAL')
                ? 'ENTANGLE CORE + CURATED QUANTUM CATALOGUE · GITHUB PARTIAL'
                : 'ENTANGLE CORE + GITHUB CURATED'),
            repoRows: mergedRepositories,
            repoCount: Math.max(Number(data.repoCount || 0), Number(github.repoCount || 0), mergedRepositories.length),
            orgRows: mergePeople(data.orgRows, github.orgRows, 'login'),
            devRows: mergePeople(data.devRows, github.devRows, 'login'),
            repoCount: data.repoCount ?? github.repoCount,
            orgCount: data.orgCount ?? github.orgCount,
            userCount: data.userCount ?? github.userCount
          };
        } else data = github;
      } catch (githubError) {
        if (!data) throw new Error(`${coreError?.message || 'Entangle offline'}; ${githubError.message}`);
      }

      data.repoRows = mergeRepositoryRows(data.repoRows || []);
      data.repoCount = Math.max(Number(data.repoCount || 0), data.repoRows.length);
      state.repoRows = data.repoRows; state.orgRows = data.orgRows || []; state.devRows = data.devRows || []; state.dataSource = data.source;
      renderDisciplineCounts(state.repoRows);
      renderEdaDashboard(state.repoRows);
      if ($('#universe-signal-source')) $('#universe-signal-source').textContent = data.source.includes('GITHUB') ? 'GITHUB LIVE' : 'ENTANGLE LIVE';
      if (data.repoCount !== null && data.repoCount !== undefined) updateMetric('metric-repos', data.repoCount, data.source.includes('ENTANGLE') ? 'Entangle Core live' : 'GitHub live search');
      if (data.orgCount !== null && data.orgCount !== undefined) updateMetric('metric-orgs', data.orgCount);
      if (data.userCount !== null && data.userCount !== undefined) updateMetric('metric-users', data.userCount);
      displayRepositories(data.repoRows, data.source.includes('GITHUB') ? 'GITHUB LIVE' : 'ENTANGLE LIVE');
      displayResearchCards(data.repoRows);
      displayOrganizations(data.orgRows);
      displayDevelopers(data.devRows);
      displayTechnologySignals(data.repoRows);
      renderQuantumResearchFeed(data.repoRows);
      renderDisciplineCounts(data.repoRows);
      updateLiveTicker();
      selectDiscipline(state.selectedDiscipline);
      if (!renderEntangleGraph(data.networkGraph)) {
        if ($('#network-source')) $('#network-source').textContent = 'ILLUSTRATIVE PREVIEW';
        if ($('#network-disclaimer')) $('#network-disclaimer').textContent = 'The map uses the Entangle Core contributor graph when available. Otherwise, its fallback layout is illustrative and is not presented as measured collaboration data. Developer profiles below are fetched from GitHub.';
      }

      const collectionsPartial = !data.repoRows.length || !data.orgRows.length || !data.devRows.length;
      const partial = data.source.includes('GITHUB') && (Boolean(coreError) || data.source.includes('PARTIAL')) || (data.source.includes('ENTANGLE') && collectionsPartial);
      setSourceStatus(partial ? 'partial' : 'online', partial ? `${data.source} · PARTIAL COLLECTIONS` : data.source);
      const note = $('#data-source-note');
      if (note) note.textContent = data.source.includes('ENTANGLE') && data.source.includes('GITHUB')
        ? 'Combined live index: Entangle ecosystem analytics enriched with a curated GitHub REST project sample. OpenAlex publication data loads independently.'
        : data.source.includes('GITHUB')
          ? 'Live quantum project metadata from GitHub REST. Entangle Core analytics will be merged when reachable.'
          : 'Live indexed ecosystem data from Entangle Core.';
      const tableNote = $('.table-note');
      if (tableNote) tableNote.textContent = data.source.includes('GITHUB')
        ? 'Repository metadata is merged from Entangle Core and the curated GitHub REST index. This is a tracked sample, not a complete census.'
        : 'Repository statistics are served by Entangle Core.';
      return true;
    } catch (err) {
      console.warn('[ARES] Quantum data sources unavailable:', err.message);
      setSourceStatus('offline', 'GITHUB + ENTANGLE DATA OFFLINE');
      if ($('#metric-repos-state')) $('#metric-repos-state').textContent = 'Data source offline';
      if ($('#repo-source')) $('#repo-source').textContent = 'SOURCE OFFLINE';
      displayRepositories([], 'SOURCE OFFLINE');
      displayResearchCards([]);
      displayOrganizations([]);
      displayDevelopers([]);
      displayTechnologySignals([]);
      setTechnologySignalStatus('SOURCE OFFLINE', 'offline');
      state.repoRows = []; state.orgRows = []; state.devRows = []; state.dataSource = 'offline';
      renderDisciplineCounts([]); renderEdaDashboard([]); renderQuantumResearchFeed([]); updateLiveTicker(); selectDiscipline(state.selectedDiscipline);
      if ($('#network-source')) $('#network-source').textContent = 'ILLUSTRATIVE PREVIEW';
      if ($('#network-disclaimer')) $('#network-disclaimer').textContent = 'No live collaboration graph was returned. This fallback map is illustrative only; live developer profiles will appear when GitHub Search API is available.';
      const note = $('#data-source-note');
      if (note) note.textContent = `Live data could not be loaded: ${err.message}. Check internet, API status, or GitHub rate limits.`;
      toast('Quantum data sources are offline. See source status for details.');
      return false;
    } finally {
      refresh?.classList.remove('is-refreshing');
    }
  }

  function renderQuantumResearchFeed(rows) {
    const wrap = $('#universe-research-feed');
    if (!wrap) return;
    if (!rows?.length) {
      wrap.innerHTML = '<div class="data-empty">Research feed is waiting for GitHub / Entangle data. The Robinhood Chain block monitor remains available independently.</div>';
      return;
    }
    const latest = [...rows].sort((a, b) => new Date(b.updated_at || b.pushed_at || 0) - new Date(a.updated_at || a.pushed_at || 0)).slice(0, 5);
    wrap.innerHTML = latest.map((repo, index) => {
      const r = repoDetails(repo);
      return `<a class="research-feed-item" href="${escapeHtml(r.url)}" target="_blank" rel="noopener"><span class="feed-index">0${index + 1}</span><span class="feed-project"><b>${escapeHtml(r.full)}</b><small>${escapeHtml(r.description)}</small></span><span class="feed-date">${escapeHtml(formatDate(r.updated))}</span><i>↗</i></a>`;
    }).join('');
  }

  function setupLiveTickerMotion() {
    const track = $('#live-ticker');
    if (!track || track.dataset.motionReady === '1') return;
    track.dataset.motionReady = '1';
    let offset = 0, previous = 0, copyWidth = 0, raf = 0;
    const measure = () => {
      copyWidth = track.scrollWidth / 2;
      offset = 0;
      track.style.setProperty('transform', 'translate3d(0,0,0)', 'important');
    };
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    measure();
    const tick = now => {
      if (!track.isConnected) return;
      if (!previous) previous = now;
      const delta = Math.min(50, now - previous);
      previous = now;
      if (copyWidth > 0) {
        offset -= 52 * delta / 1000;
        if (offset <= -copyWidth) offset += copyWidth;
        track.style.setProperty('transform', `translate3d(${offset.toFixed(2)}px,0,0)`, 'important');
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; previous = 0; }
      else if (!raf) raf = requestAnimationFrame(tick);
    });
  }

  function updateLiveTicker() {
    const track = $('#live-ticker');
    if (!track) return;
    const items = [];
    (state.repoRows || []).slice(0, 5).forEach(repo => {
      const r = repoDetails(repo);
      items.push(`<span><i class="ticker-dot research"></i> RESEARCH INDEX · ${escapeHtml(r.full)} · UPDATED ${escapeHtml(formatDate(r.updated))}</span>`);
    });
    if (state.lastBlockDetail) {
      const txCount = Array.isArray(state.lastBlockDetail.transactions) ? state.lastBlockDetail.transactions.length : 0;
      items.push(`<span><i class="ticker-dot chain"></i> ROBINHOOD CHAIN MAINNET · BLOCK #${number(state.lastBlock)} · ${number(txCount)} TX IN HEAD</span>`);
    }
    if (!items.length) items.push('<span><i class="ticker-dot offline"></i> WAITING FOR LIVE RESEARCH AND MAINNET SIGNALS</span>');
    const line = items.join('<b class="ticker-separator">✦</b>');
    track.innerHTML = line + '<b class="ticker-separator">✦</b>' + line;
    setupLiveTickerMotion();
  }

  function renderBlockObservations() {
    const wrap = $('#block-observations');
    if (!wrap) return;
    if (!state.blockHistory.length) {
      wrap.innerHTML = '<span class="observation-empty">Waiting for a verified block observation…</span>';
      return;
    }
    wrap.innerHTML = state.blockHistory.slice(-6).reverse().map(item => `<span class="block-observation"><i></i><b>#${number(item.number)}</b><small>${item.txCount} TX · ${new Date(item.timestamp * 1000).toLocaleTimeString()}</small></span>`).join('');
  }

  function parseHex(value) {
    if (typeof value === 'string' && /^0x[0-9a-f]+$/i.test(value)) return Number.parseInt(value, 16);
    return Number(value);
  }

  function formatCompact(value) {
    if (!Number.isFinite(value)) return '—';
    return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value);
  }

  function setText(id, value) { const el = $(`#${id}`); if (el) el.textContent = value; }

  async function rpc(method, params = []) {
    const endpoint = cfg.robinhoodRpcProxy && state.rpcUrl === cfg.robinhoodRpc ? cfg.robinhoodRpcProxy : state.rpcUrl;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
      signal: AbortSignal.timeout(30000)
    });
    const text = await response.text();
    let result;
    try { result = text ? JSON.parse(text) : {}; } catch { throw new Error(`RPC returned invalid JSON (HTTP ${response.status})`); }
    if (!response.ok) throw new Error(result?.error || result?.message || `RPC HTTP ${response.status}`);
    if (result?.error) throw new Error(result.error.message || 'JSON-RPC error');
    state.rpcProvider = response.headers.get('X-Ares-Rpc-Provider') || 'Configured RPC endpoint';
    return result;
  }

  async function performRobinhoodCheck() {
    setChainStatus('pending', 'Checking Robinhood Chain Mainnet · 4663');
    const started = performance.now();
    try {
      // Fetch chain identity + latest block through one verified RPC transaction.
      // The proxy validates each provider once, then returns a consistent payload.
      let snapshot = {};
      if (state.rpcUrl === cfg.robinhoodRpc && cfg.robinhoodRpcProxy) {
        const snapshotResult = await rpc('ares_getVerifiedLatestBlock');
        snapshot = snapshotResult?.result || {};
      } else {
        // Preserve support for user-supplied RPC endpoints that do not expose our proxy method.
        const [chainResult, latestResult] = await Promise.all([
          rpc('eth_chainId'), rpc('eth_getBlockByNumber', ['latest', false])
        ]);
        const chainHex = chainResult?.result;
        snapshot = {
          chainId: typeof chainHex === 'string' ? parseInt(chainHex, 16) : Number(chainHex),
          block: latestResult?.result,
          previousBlock: null
        };
      }
      const rpcLatency = Math.round(performance.now() - started);
      const chainId = Number(snapshot.chainId);
      if (chainId !== cfg.robinhoodChainId) throw new Error(`Wrong network returned chain ID ${chainId}; expected 4663`);
      const block = snapshot.block;
      if (!block || !block.number) throw new Error('RPC did not return the latest block object');
      const blockNumber = parseHex(block.number);
      const timestamp = parseHex(block.timestamp);
      const gasUsed = parseHex(block.gasUsed);
      const gasLimit = parseHex(block.gasLimit);
      const txCount = Array.isArray(block.transactions) ? block.transactions.length : null;
      if (![blockNumber, timestamp].every(Number.isFinite)) throw new Error('Latest block contains invalid number or timestamp fields');

      let blockTimeSeconds = null;
      const previousTime = parseHex(snapshot.previousBlock?.timestamp);
      if (Number.isFinite(previousTime) && timestamp > previousTime) {
        blockTimeSeconds = timestamp - previousTime;
      }

      state.lastBlock = blockNumber;
      state.lastBlockDetail = block;
      state.latency = rpcLatency;
      const gasRatio = gasLimit > 0 ? (gasUsed / gasLimit) * 100 : null;
      setText('metric-block', number(blockNumber));
      setText('metric-txs', txCount == null ? '—' : number(txCount));
      setText('metric-gas', gasRatio == null ? '—' : `${gasRatio.toFixed(1)}%`);
      setText('metric-rpc', `${state.latency} ms`);
      setText('chain-block-small', number(blockNumber));
      setText('chain-block-large', number(blockNumber));
      setText('side-chain-block', `Block ${number(blockNumber)}`);
      setText('rpc-latency', `${state.latency} ms`);
      setText('rpc-checked', new Date().toLocaleTimeString());
      setText('chain-last-updated', `UPDATED ${new Date().toLocaleTimeString()}`);
      setText('metric-chain-state', 'Mainnet verified');
      setText('metric-txs-state', 'Latest block payload');
      setText('metric-gas-state', gasLimit > 0 ? `${formatCompact(gasUsed)} / ${formatCompact(gasLimit)} gas` : 'Gas limit not returned');
      setText('metric-rpc-state', 'Read-only JSON-RPC');
      setText('chain-block-time', blockTimeSeconds == null ? '—' : `${blockTimeSeconds.toFixed(2)} s`);
      setText('chain-block-time-utc', new Date(timestamp * 1000).toLocaleTimeString());
      setText('chain-gas-detail', gasLimit > 0 ? `${formatCompact(gasUsed)} / ${formatCompact(gasLimit)}` : '—');
      setText('chain-provider-short', state.rpcProvider || 'Configured RPC');
      setText('universe-block-stat', `#${number(blockNumber)}`);
      const provider = $('#rpc-provider');
      if (provider) provider.textContent = `${state.rpcProvider || 'Configured RPC endpoint'} · read-only`;
      if (!state.blockHistory.length || state.blockHistory[state.blockHistory.length - 1].number !== blockNumber) {
        state.blockHistory.push({ number: blockNumber, txCount: txCount == null ? 0 : txCount, timestamp });
        if (state.blockHistory.length > 12) state.blockHistory.shift();
        renderBlockObservations();
      }
      const badge = $('#chain-live-badge');
      if (badge) { badge.classList.add('online'); badge.innerHTML = '<i></i> LIVE MAINNET · VERIFIED'; }
      const lastBlockText = $('#chain-foot');
      if (lastBlockText) lastBlockText.textContent = `Live block #${number(blockNumber)} · ${txCount == null ? 'transaction count unavailable' : `${number(txCount)} transactions`} · ${state.latency} ms`;
      setChainStatus('online', `Mainnet verified · block ${number(blockNumber)} · ${state.latency} ms`);
      updateLiveTicker();
      return true;
    } catch (err) {
      console.warn('[ARES] Robinhood Chain RPC check failed:', err.message);
      state.lastBlock = null; state.lastBlockDetail = null;
      setChainStatus('offline', `${err.message}. Check the RPC endpoint or provider settings.`);
      ['metric-block','metric-txs','metric-gas','metric-rpc','chain-block-small','chain-block-large','rpc-latency','chain-block-time','chain-block-time-utc','chain-gas-detail','chain-provider-short','universe-block-stat'].forEach(id => setText(id, '—'));
      ['metric-chain-state','metric-txs-state','metric-gas-state','metric-rpc-state'].forEach(id => setText(id, 'RPC unavailable'));
      setText('rpc-checked', new Date().toLocaleTimeString());
      setText('chain-last-updated', 'RPC CONNECTION FAILED');
      setText('side-chain-block', 'Block unavailable');
      const badge = $('#chain-live-badge');
      if (badge) { badge.classList.remove('online'); badge.classList.add('offline'); badge.innerHTML = '<i></i> RPC UNAVAILABLE'; }
      const note = $('#chain-foot');
      if (note) note.textContent = err.message;
      updateLiveTicker();
      return false;
    }
  }

  // Single-flight RPC polling prevents startup, interval, visibility and manual
  // refresh events from creating overlapping requests. Failed cold starts retry
  // independently of the other dashboard data sources.
  function loadRobinhood() {
    if (state.rpcPromise) return state.rpcPromise;
    if (state.rpcRetryTimer) {
      clearTimeout(state.rpcRetryTimer);
      state.rpcRetryTimer = null;
    }
    state.rpcPromise = performRobinhoodCheck()
      .then(online => {
        if (online) {
          state.rpcRetryAttempt = 0;
        } else {
          const delay = Math.min(30000, 2000 * (2 ** Math.min(state.rpcRetryAttempt, 4)));
          state.rpcRetryAttempt += 1;
          state.rpcRetryTimer = setTimeout(() => {
            state.rpcRetryTimer = null;
            if (!document.hidden) loadRobinhood();
          }, delay);
        }
        return online;
      })
      .catch(error => {
        console.warn('[ENCYCLO] Unexpected Robinhood Chain polling error:', error);
        const delay = Math.min(30000, 2000 * (2 ** Math.min(state.rpcRetryAttempt, 4)));
        state.rpcRetryAttempt += 1;
        state.rpcRetryTimer = setTimeout(() => {
          state.rpcRetryTimer = null;
          if (!document.hidden) loadRobinhood();
        }, delay);
        return false;
      })
      .finally(() => { state.rpcPromise = null; });
    return state.rpcPromise;
  }

  async function addRobinhood() {
    if (!window.ethereum?.request) { toast('No EVM wallet detected. Install MetaMask or Rabby first.'); return; }
    try {
      await window.ethereum.request({ method: 'wallet_addEthereumChain', params: [{
        chainId: cfg.robinhoodChainHex,
        chainName: 'Robinhood Chain Mainnet',
        nativeCurrency: cfg.robinhoodNativeCurrency,
        rpcUrls: [cfg.robinhoodPublicRpc],
        blockExplorerUrls: [cfg.robinhoodExplorer]
      }] });
      toast('Robinhood Chain Mainnet (4663) added to your wallet.');
    } catch (err) {
      toast(err.code === 4001 ? 'Wallet request was rejected.' : `Wallet error: ${err.message || 'Unable to add network'}`);
    }
  }

  function switchView(view) {
    const target = $(`#view-${view}`);
    if (!target) return;
    $$('.view').forEach(el => el.classList.toggle('active', el === target));
    $$('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === view));
    const label = $('.nav-item.active span:last-child')?.textContent || 'Platform';
    $('#crumb-current').textContent = label;
    history.replaceState(null, '', `#${view}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (view === 'robinhood') loadRobinhood();
    if (view === 'research' && !$('#research-grid .research-card')) loadEntangle();
  }

  function setupQuantumCanvas(canvas, mode = 'overview') {
    if (!canvas || canvas.dataset.initialized === '1') return;
    canvas.dataset.initialized = '1';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let width = 0, height = 0, frame = 0, raf = 0;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const particleCount = mode === 'universe' ? 96 : 52;
    const particles = Array.from({ length: particleCount }, () => ({
      angle: Math.random() * Math.PI * 2,
      radius: .12 + Math.random() * .42,
      speed: (.00012 + Math.random() * .00042) * (Math.random() > .5 ? 1 : -1),
      size: .5 + Math.random() * 1.7,
      alpha: .25 + Math.random() * .65,
      orbit: Math.random() > .5 ? 0 : 1
    }));
    const stars = Array.from({ length: mode === 'universe' ? 85 : 48 }, () => ({ x: Math.random(), y: Math.random(), r: .4 + Math.random() * 1.1, a: .15 + Math.random() * .55, p: Math.random() * 6.28 }));
    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width; height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.65);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const palette = ['#b79cff', '#83d7f0', '#e7a3ce', '#77e7c3'];
    function draw() {
      if (!width || !height) { raf = requestAnimationFrame(draw); return; }
      frame += reduced ? .25 : 1;
      ctx.clearRect(0, 0, width, height);
      if (mode === 'overview') {
        const map = canvas.closest('.discipline-map');
        const centerEl = map?.querySelector('.discipline-center');
        const nodeEls = [...(map?.querySelectorAll('.discipline-node') || [])];
        const canvasRect = canvas.getBoundingClientRect();
        const getPoint = el => {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2 - canvasRect.left, y: r.top + r.height / 2 - canvasRect.top, el, key: el.dataset.discipline };
        };
        const core = centerEl ? getPoint(centerEl) : { x: width / 2, y: height / 2 };
        const nodes = nodeEls.map(getPoint);
        const hovered = nodeEls.find(el => el.matches(':hover') || el === document.activeElement)?.dataset.discipline || null;
        const palette = ['#9f91d4', '#78a8c9', '#69bda8', '#c596ae', '#9cacc1'];

        // Faint inter-node topology: each domain is linked to its neighbors and to the Ares core.
        const edges = [];
        nodes.forEach((node, idx) => {
          edges.push({ a: core, b: node, index: idx, primary: true });
          if (nodes.length > 2) edges.push({ a: node, b: nodes[(idx + 1) % nodes.length], index: idx, primary: false });
        });
        edges.forEach(edge => {
          const active = !hovered || edge.a.key === hovered || edge.b.key === hovered ||
            (edge.primary && edge.b.key === hovered);
          const ax = edge.a.x, ay = edge.a.y, bx = edge.b.x, by = edge.b.y;
          const dx = bx - ax, dy = by - ay;
          const bend = edge.primary ? (edge.index % 2 ? -1 : 1) * Math.min(20, Math.abs(dx) * .035) : 0;
          const mx = (ax + bx) / 2 - (dy / Math.max(1, Math.hypot(dx, dy))) * bend;
          const my = (ay + by) / 2 + (dx / Math.max(1, Math.hypot(dx, dy))) * bend;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by);
          ctx.setLineDash(edge.primary ? [3, 6] : [1, 8]);
          ctx.lineDashOffset = -frame * (edge.primary ? .18 : .08);
          ctx.strokeStyle = active ? (edge.primary ? 'rgba(116,151,162,.34)' : 'rgba(151,164,170,.15)') : 'rgba(130,145,151,.055)';
          ctx.lineWidth = edge.primary ? 1.15 : .7;
          ctx.stroke(); ctx.setLineDash([]);

          // Two-way signal packets travelling along each active connection.
          const packets = edge.primary ? 2 : 1;
          for (let packet = 0; packet < packets; packet++) {
            const t = (frame * (edge.primary ? .0032 : .0018) + edge.index * .173 + packet * .5) % 1;
            const inv = packet % 2 === 1;
            const pt = inv ? 1 - t : t;
            const mt = 1 - pt;
            const x = mt * mt * ax + 2 * mt * pt * mx + pt * pt * bx;
            const y = mt * mt * ay + 2 * mt * pt * my + pt * pt * by;
            const col = palette[edge.index % palette.length];
            const glow = ctx.createRadialGradient(x, y, 0, x, y, active ? 12 : 7);
            glow.addColorStop(0, active ? col + 'ee' : 'rgba(160,170,174,.45)');
            glow.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, active ? 12 : 7, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = active ? col : '#c4c9ca'; ctx.globalAlpha = active ? .92 : .24;
            ctx.beginPath(); ctx.arc(x, y, active ? 2.15 : 1.35, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;

            // Small moving arrowhead follows each primary signal packet toward its destination node.
            if (edge.primary && active) {
              const tangentX = 2 * (1 - pt) * (mx - ax) + 2 * pt * (bx - mx);
              const tangentY = 2 * (1 - pt) * (my - ay) + 2 * pt * (by - my);
              const direction = inv ? -1 : 1;
              const rotation = Math.atan2(tangentY * direction, tangentX * direction);
              ctx.save();
              ctx.translate(x, y);
              ctx.rotate(rotation);
              ctx.beginPath();
              ctx.moveTo(7.2, 0);
              ctx.lineTo(-3.8, -3.7);
              ctx.lineTo(-1.7, 0);
              ctx.lineTo(-3.8, 3.7);
              ctx.closePath();
              ctx.fillStyle = col;
              ctx.shadowBlur = 7;
              ctx.shadowColor = col;
              ctx.globalAlpha = .95;
              ctx.fill();
              ctx.restore();
              ctx.globalAlpha = 1;
              ctx.shadowBlur = 0;
            }
          }
        });

        // Soft signal halos around the Ares core and connected disciplines.
        [core, ...nodes].forEach((point, idx) => {
          const active = !hovered || point.key === hovered || idx === 0;
          const pulse = .5 + .5 * Math.sin(frame * .035 + idx * 1.3);
          const radius = idx === 0 ? 34 + pulse * 8 : 13 + pulse * 5;
          const glow = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
          glow.addColorStop(0, idx === 0 ? 'rgba(155,183,190,.12)' : (palette[(idx - 1) % palette.length] + (active ? '30' : '0a')));
          glow.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2); ctx.fill();
          if (point.el) point.el.classList.toggle('network-dimmed', !!hovered && !active);
        });

        raf = requestAnimationFrame(draw);
        return;
      }
      if (mode === 'universe') {
        const stage = canvas.closest('.universe-stage');
        const coreEl = stage?.querySelector('.universe-core');
        const nodeEls = [...(stage?.querySelectorAll('.universe-node') || [])];
        const canvasRect = canvas.getBoundingClientRect();
        const pointFor = el => {
          const rect = el.getBoundingClientRect();
          return {
            x: rect.left + rect.width / 2 - canvasRect.left,
            y: rect.top + rect.height / 2 - canvasRect.top,
            key: el.dataset.discipline || 'core',
            el
          };
        };
        const core = coreEl ? pointFor(coreEl) : { x: width / 2, y: height / 2, key: 'core' };
        const nodes = nodeEls.map(pointFor);
        const hovered = nodeEls.find(el => el.matches(':hover') || el === document.activeElement)?.dataset.discipline || null;
        const palette = ['#E6A15C', '#76C7DE', '#D7A6C4', '#8DBEAF', '#B5A5E8', '#C8D3DA'];
        const edges = [];
        nodes.forEach((node, index) => {
          edges.push({ a: core, b: node, index, primary: true });
          if (nodes.length > 2) edges.push({ a: node, b: nodes[(index + 1) % nodes.length], index, primary: false });
        });

        edges.forEach(edge => {
          const active = !hovered || edge.a.key === hovered || edge.b.key === hovered ||
            (edge.primary && edge.b.key === hovered);
          const ax = edge.a.x, ay = edge.a.y, bx = edge.b.x, by = edge.b.y;
          const dx = bx - ax, dy = by - ay;
          const bend = edge.primary ? (edge.index % 2 ? -1 : 1) * Math.min(26, Math.abs(dx) * .04) : 0;
          const mx = (ax + bx) / 2 - (dy / Math.max(1, Math.hypot(dx, dy))) * bend;
          const my = (ay + by) / 2 + (dx / Math.max(1, Math.hypot(dx, dy))) * bend;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.quadraticCurveTo(mx, my, bx, by);
          ctx.setLineDash(edge.primary ? [4, 8] : [2, 10]);
          ctx.lineDashOffset = -frame * (edge.primary ? .22 : .1);
          ctx.strokeStyle = active
            ? (edge.primary ? 'rgba(231,157,91,.34)' : 'rgba(141,192,209,.18)')
            : 'rgba(155,170,181,.06)';
          ctx.lineWidth = edge.primary ? 1.2 : .7;
          ctx.stroke();
          ctx.setLineDash([]);

          const packets = edge.primary ? 2 : 1;
          for (let packet = 0; packet < packets; packet++) {
            const t = (frame * (edge.primary ? .003 : .0017) + edge.index * .161 + packet * .5) % 1;
            const reverse = packet % 2 === 1;
            const pt = reverse ? 1 - t : t;
            const mt = 1 - pt;
            const x = mt * mt * ax + 2 * mt * pt * mx + pt * pt * bx;
            const y = mt * mt * ay + 2 * mt * pt * my + pt * pt * by;
            const color = palette[edge.index % palette.length];
            const radius = active ? 9 : 5;
            const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
            glow.addColorStop(0, active ? `${color}d8` : 'rgba(174,188,195,.25)');
            glow.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = color;
            ctx.globalAlpha = active ? .92 : .2;
            ctx.beginPath();
            ctx.arc(x, y, active ? 1.8 : 1.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;

            if (edge.primary && active) {
              const tx = 2 * (1 - pt) * (mx - ax) + 2 * pt * (bx - mx);
              const ty = 2 * (1 - pt) * (my - ay) + 2 * pt * (by - my);
              const rotation = Math.atan2(ty * (reverse ? -1 : 1), tx * (reverse ? -1 : 1));
              ctx.save();
              ctx.translate(x, y);
              ctx.rotate(rotation);
              ctx.beginPath();
              ctx.moveTo(6, 0);
              ctx.lineTo(-3.1, -2.7);
              ctx.lineTo(-1.5, 0);
              ctx.lineTo(-3.1, 2.7);
              ctx.closePath();
              ctx.fillStyle = color;
              ctx.shadowBlur = 6;
              ctx.shadowColor = color;
              ctx.fill();
              ctx.restore();
              ctx.shadowBlur = 0;
            }
          }
        });

        [core, ...nodes].forEach((point, index) => {
          const isActive = !hovered || point.key === hovered || index === 0;
          const pulse = .5 + .5 * Math.sin(frame * .032 + index * 1.27);
          const radius = index === 0 ? 48 + pulse * 12 : 17 + pulse * 8;
          const halo = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius);
          halo.addColorStop(0, index === 0 ? 'rgba(255,152,71,.14)' : `${palette[(index - 1) % palette.length]}${isActive ? '28' : '08'}`);
          halo.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
          ctx.fill();
          if (point.el) point.el.classList.toggle('network-dimmed', !!hovered && !isActive);
        });

        raf = requestAnimationFrame(draw);
        return;
      }
      const cx = width * .5, cy = height * .5;
      const scale = Math.min(width, height);
      stars.forEach(star => {
        const pulse = .45 + .45 * Math.sin(frame * .018 + star.p);
        ctx.beginPath(); ctx.fillStyle = `rgba(216,205,255,${star.a * pulse})`;
        ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2); ctx.fill();
      });
      // Layered elliptical orbital lanes.
      for (let i = 0; i < 4; i++) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate((frame * (i % 2 ? -.0008 : .00065)) + i * .48);
        ctx.beginPath(); ctx.ellipse(0, 0, scale * (.24 + i * .085), scale * (.09 + i * .028), 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(173,151,255,${.10 + (i % 2) * .045})`; ctx.lineWidth = 1; ctx.setLineDash(i % 2 ? [2, 7] : [5, 8]); ctx.stroke(); ctx.restore();
      }
      const pointPositions = [];
      particles.forEach((particle, i) => {
        const angle = particle.angle + frame * particle.speed * (reduced ? .2 : 1);
        const rx = scale * particle.radius * (particle.orbit ? 1.22 : .87);
        const ry = scale * particle.radius * (particle.orbit ? .53 : .36);
        const x = cx + Math.cos(angle) * rx;
        const y = cy + Math.sin(angle) * ry;
        pointPositions.push({ x, y, color: palette[i % palette.length] });
      });
      // Connections and moving signal particles.
      const stride = mode === 'universe' ? 9 : 12;
      for (let i = 0; i < pointPositions.length; i += stride) {
        const a = pointPositions[i], b = pointPositions[(i + stride * 2) % pointPositions.length];
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = 'rgba(170,154,255,.13)'; ctx.lineWidth = .7; ctx.stroke();
      }
      pointPositions.forEach((p, i) => {
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 9);
        glow.addColorStop(0, 'rgba(225,219,255,.95)'); glow.addColorStop(.25, p.color + 'aa'); glow.addColorStop(1, p.color + '00');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = p.color; ctx.globalAlpha = .55 + .4 * Math.sin(frame * .028 + i); ctx.beginPath(); ctx.arc(p.x, p.y, .9 + (i % 3) * .4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      });
      // Luminous central quantum core.
      const pulse = 1 + Math.sin(frame * .025) * .045;
      const coreRadius = scale * (mode === 'universe' ? .105 : .09) * pulse;
      const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, coreRadius * 2.6);
      glow.addColorStop(0, 'rgba(239,229,255,.96)'); glow.addColorStop(.18, 'rgba(172,143,255,.58)'); glow.addColorStop(.56, 'rgba(109,89,210,.20)'); glow.addColorStop(1, 'rgba(109,89,210,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, coreRadius * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2); ctx.fillStyle = 'rgba(30,24,53,.52)'; ctx.fill();
      ctx.strokeStyle = 'rgba(215,195,255,.58)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, coreRadius * 1.52, frame * .005, frame * .005 + Math.PI * 1.35); ctx.strokeStyle = 'rgba(130,222,238,.55)'; ctx.lineWidth = 1.4; ctx.stroke();
      // Signal sweep across the field.
      const sweep = ((frame * .0018) % 1) * (width + height) - height * .5;
      ctx.beginPath(); ctx.moveTo(sweep, 0); ctx.lineTo(sweep - height * .22, height);
      ctx.strokeStyle = 'rgba(173,151,255,.075)'; ctx.lineWidth = 16; ctx.stroke();
      if (frame % (mode === 'universe' ? 60 : 90) < 1) {
        canvas.dispatchEvent(new CustomEvent('ares:field-pulse', { bubbles: false, detail: { frame } }));
      }
      raf = requestAnimationFrame(draw);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else if (!raf) { resize(); raf = requestAnimationFrame(draw); }
    });
    raf = requestAnimationFrame(draw);
  }


  function setupOverviewParticleField() {
    const canvas = $('#overview-particle-field');
    if (!canvas || canvas.dataset.initialized === '1' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    canvas.dataset.initialized = '1';
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let w=0,h=0,frame=0,dpr=1,raf=0;
    const pointer={x:0,y:0,tx:0,ty:0};
    const stars=Array.from({length:850},()=>({
      x:Math.random(),y:Math.random(),z:.12+Math.random()*.88,
      r:.2+Math.random()*1.25,p:Math.random()*Math.PI*2,
      tint:Math.random()
    }));

    // Exact four-arm spiral particle geometry used by the approved intro.
    const arms=4, galaxy=[], total=11000;
    for(let i=0;i<total;i++){
      const arm=i%arms;
      const radius=Math.pow(Math.random(),.64);
      const angle=radius*Math.PI*6.4+arm*(Math.PI*2/arms)+(Math.random()-.5)*.72;
      galaxy.push({
        arm,radius,angle,
        y:(Math.random()-.5)*(.018+radius*.085),
        size:.28+Math.random()*.95,
        phase:Math.random()*Math.PI*2,
        speed:.00055+Math.random()*.0012,
        brightness:.25+Math.random()*.75,
        depth:Math.random(),
        jitter:(Math.random()-.5)*.035,
        color:Math.random()
      });
    }

    // Additional all-over dust layer makes the entire visual stage feel filled,
    // instead of concentrating every particle into a narrow horizontal band.
    const dust=Array.from({length:7600},()=>({
      x:Math.random(),y:Math.random(),
      vx:(Math.random()-.5)*.000035,
      vy:(Math.random()-.5)*.000055,
      size:.18+Math.random()*.8,
      alpha:.08+Math.random()*.28,
      phase:Math.random()*Math.PI*2,
      depth:.25+Math.random()*.75,
      tint:Math.random()
    }));

    const resize=()=>{
      const rect=canvas.getBoundingClientRect();
      dpr=Math.min(window.devicePixelRatio||1,1.45);
      w=rect.width;h=rect.height;
      canvas.width=Math.max(1,Math.floor(w*dpr));
      canvas.height=Math.max(1,Math.floor(h*dpr));
      ctx.setTransform(dpr,0,0,dpr,0,0);
    };
    const parent=canvas.parentElement;
    parent?.addEventListener('pointermove',e=>{
      const r=parent.getBoundingClientRect();
      pointer.tx=(e.clientX-r.left)/Math.max(1,r.width)*2-1;
      pointer.ty=(e.clientY-r.top)/Math.max(1,r.height)*2-1;
    },{passive:true});
    parent?.addEventListener('pointerleave',()=>{pointer.tx=0;pointer.ty=0;},{passive:true});

    const draw=()=>{
      if(!canvas.isConnected)return;
      frame++;
      pointer.x+=(pointer.tx-pointer.x)*.028;
      pointer.y+=(pointer.ty-pointer.y)*.028;
      ctx.clearRect(0,0,w,h);
      const cx=w*.5,cy=h*.51;
      const scaleX=Math.min(w*.50,h*1.55);
      const rot=frame*.00095+pointer.x*.11;
      const tilt=.49+pointer.y*.035;

      // Full-stage ambient star field.
      for(const s of stars){
        const x=((s.x*w+pointer.x*26*s.z)%w+w)%w;
        const y=((s.y*h+pointer.y*18*s.z)%h+h)%h;
        const twinkle=.22+.78*(.5+.5*Math.sin(frame*.018+s.p));
        const col=s.tint<.72?'205,220,232':(s.tint<.9?'112,190,218':'227,174,126');
        ctx.beginPath();ctx.arc(x,y,s.r*s.z,0,Math.PI*2);
        ctx.fillStyle=`rgba(${col},${twinkle*.48*s.z})`;ctx.fill();
      }
      // Fine dust is distributed from edge to edge, with very slow drift and shimmer.
      for(const p of dust){
        p.x+=p.vx*p.depth;p.y+=p.vy*p.depth;
        if(p.x<0)p.x=1;if(p.x>1)p.x=0;
        if(p.y<0)p.y=1;if(p.y>1)p.y=0;
        const x=p.x*w+pointer.x*10*p.depth;
        const y=p.y*h+pointer.y*8*p.depth;
        const pulse=.5+.5*Math.sin(frame*.014+p.phase);
        const col=p.tint<.12?'255,171,101':(p.tint<.38?'94,179,207':'191,213,225');
        ctx.beginPath();ctx.arc(x,y,p.size*(.55+pulse*.45),0,Math.PI*2);
        ctx.fillStyle=`rgba(${col},${p.alpha*(.55+pulse*.45)})`;ctx.fill();
      }

      // Compact central nebula only. The transparent outer fade prevents a visible
      // rectangular canvas boundary; the global starfield continues behind the whole site.
      const hazeRadius=Math.min(w*.5,h*.58);
      const haze=ctx.createRadialGradient(cx,cy,0,cx,cy,hazeRadius);
      haze.addColorStop(0,'rgba(255,132,46,.13)');
      haze.addColorStop(.18,'rgba(210,69,38,.075)');
      haze.addColorStop(.42,'rgba(105,107,117,.045)');
      haze.addColorStop(.72,'rgba(39,131,160,.018)');
      haze.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);

      const projected=[];
      for(const p of galaxy){
        const angle=p.angle+rot+p.radius*.88+Math.sin(frame*.002+p.phase)*.012;
        const radius=p.radius;
        const x0=Math.cos(angle)*radius*scaleX;
        const z0=Math.sin(angle)*radius*scaleX;
        const y0=p.y*scaleX*2.4;
        const perspective=1/(1+(z0/scaleX)*.12);
        const x=cx+(x0*Math.cos(.08)-z0*Math.sin(.08))*perspective+pointer.x*19;
        const y=cy+(x0*Math.sin(.08)*tilt+y0+z0*tilt*.28)*perspective+pointer.y*11;
        projected.push({x,y,z:z0,p,perspective});
      }
      projected.sort((a,b)=>a.z-b.z);
      for(const q of projected){
        const p=q.p;
        const pulse=.68+.32*Math.sin(frame*.022+p.phase);
        const size=p.size*(.55+q.perspective*.68)*pulse;
        const alpha=p.brightness*(.20+q.perspective*.47);
        let color;
        if(p.radius<.16) color=p.color<.28?'255,248,203':(p.color<.72?'255,174,65':'255,112,38');
        else if(p.radius<.48) color=p.color<.16?'255,194,116':(p.color<.72?'255,119,55':'224,75,45');
        else if(p.radius<.78) color=p.color<.10?'105,190,218':(p.color<.32?'255,164,103':(p.color<.82?'218,226,233':'244,237,222'));
        else color=p.color<.18?'95,181,207':(p.color<.32?'255,157,92':(p.color<.84?'207,218,228':'237,235,226'));
        ctx.beginPath();ctx.arc(q.x,q.y,size,0,Math.PI*2);
        ctx.fillStyle=`rgba(${color},${alpha})`;
        if(p.size>1.02&&p.brightness>.72){
          ctx.shadowBlur=3;
          ctx.shadowColor=p.radius<.48?'rgba(255,135,68,.42)':'rgba(170,213,232,.28)';
        }else ctx.shadowBlur=0;
        ctx.fill();ctx.shadowBlur=0;
      }
      const core=ctx.createRadialGradient(cx,cy,0,cx,cy,scaleX*.18);
      core.addColorStop(0,'rgba(255,235,173,.38)');
      core.addColorStop(.13,'rgba(255,156,62,.25)');
      core.addColorStop(.38,'rgba(230,81,43,.12)');
      core.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=core;ctx.beginPath();ctx.arc(cx,cy,scaleX*.18,0,Math.PI*2);ctx.fill();
      raf=requestAnimationFrame(draw);
    };
    resize();
    const observer=new ResizeObserver(resize);
    if(parent)observer.observe(parent);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){cancelAnimationFrame(raf);raf=0;}
      else if(!raf)raf=requestAnimationFrame(draw);
    });
    raf=requestAnimationFrame(draw);
  }

  function setupOverviewTitleMarquee() {
    const viewport = $('#view-overview h1.ares-title-marquee');
    const track = viewport?.querySelector('.ares-marquee-track');
    if (!viewport || !track || track.dataset.jsMarquee === '1') return;
    track.dataset.jsMarquee = '1';

    let viewportWidth = 0;
    let trackWidth = 0;
    let x = 0;
    let last = 0;
    let raf = 0;

    const measure = () => {
      viewportWidth = Math.max(1, viewport.clientWidth);
      // The track itself is exactly one viewport wide and contains three evenly spaced ENCYCLO wordmarks.
      trackWidth = viewportWidth;
      track.style.setProperty('width', `${trackWidth}px`, 'important');
      x = viewportWidth + 14;
      track.style.setProperty('transform', `translate3d(${x.toFixed(2)}px,0,0)`, 'important');
    };

    measure();
    if (document.fonts?.ready) document.fonts.ready.then(measure).catch(() => {});
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);

    const tick = now => {
      if (!track.isConnected) return;
      if (!last) last = now;
      const delta = Math.min(48, now - last);
      last = now;
      x -= 112 * delta / 1000;
      // After all three ENCYCLO marks leave the left edge, the complete strip re-enters from the right.
      if (x <= -trackWidth - 14) x = viewportWidth + 14;
      track.style.setProperty('transform', `translate3d(${x.toFixed(2)}px,0,0)`, 'important');
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
      } else if (!raf) {
        raf = requestAnimationFrame(tick);
      }
    });
  }

  function setupDisciplineGalaxy() {
    const canvas = $('#discipline-galaxy-canvas');
    if (!canvas || canvas.dataset.initialized === '1' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    canvas.dataset.initialized = '1';
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;
    let width=0,height=0,frame=0,dpr=1,raf=0;
    const host=canvas.parentElement;
    const pointer={x:0,y:0,tx:0,ty:0};
    const stars=Array.from({length:520},()=>({
      x:Math.random(),y:Math.random(),z:.12+Math.random()*.88,
      r:.2+Math.random()*1.15,p:Math.random()*Math.PI*2,
      tint:Math.random()
    }));
    const arms=4,particles=[],total=7600;
    for(let i=0;i<total;i++){
      const arm=i%arms;
      const radius=Math.pow(Math.random(),.64);
      const angle=radius*Math.PI*6.4+arm*(Math.PI*2/arms)+(Math.random()-.5)*.72;
      particles.push({
        arm,radius,angle,
        y:(Math.random()-.5)*(.018+radius*.085),
        size:.24+Math.random()*.9,
        phase:Math.random()*Math.PI*2,
        brightness:.22+Math.random()*.78,
        depth:Math.random(),
        color:Math.random()
      });
    }
    const resize=()=>{
      const rect=host.getBoundingClientRect();
      width=Math.max(1,rect.width);height=Math.max(1,rect.height);
      dpr=Math.min(window.devicePixelRatio||1,1.45);
      canvas.width=Math.floor(width*dpr);canvas.height=Math.floor(height*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
    };
    const observer=new ResizeObserver(resize);
    observer.observe(host);
    host.addEventListener('pointermove',event=>{
      const rect=host.getBoundingClientRect();
      pointer.tx=(event.clientX-rect.left)/Math.max(1,rect.width)*2-1;
      pointer.ty=(event.clientY-rect.top)/Math.max(1,rect.height)*2-1;
    },{passive:true});
    host.addEventListener('pointerleave',()=>{pointer.tx=0;pointer.ty=0;},{passive:true});
    const draw=()=>{
      if(!canvas.isConnected)return;
      frame++;
      pointer.x+=(pointer.tx-pointer.x)*.028;
      pointer.y+=(pointer.ty-pointer.y)*.028;
      ctx.clearRect(0,0,width,height);
      const cx=width*.5,cy=height*.49;
      const scaleX=Math.min(width*.49,height*1.34);
      const rotation=frame*.00095+pointer.x*.09;
      const tilt=.34+pointer.y*.025;

      // Distant particles cover the complete map plane.
      for(const s of stars){
        const x=((s.x*width+pointer.x*20*s.z)%width+width)%width;
        const y=((s.y*height+pointer.y*14*s.z)%height+height)%height;
        const twinkle=.25+.75*(.5+.5*Math.sin(frame*.018+s.p));
        const col=s.tint<.72?'205,220,232':(s.tint<.9?'112,190,218':'227,174,126');
        ctx.beginPath();ctx.arc(x,y,s.r*s.z,0,Math.PI*2);
        ctx.fillStyle=`rgba(${col},${twinkle*.42*s.z})`;ctx.fill();
      }

      // Wide cinematic spiral field, with the same warm nucleus and silver/cyan outer arms as intro.
      const haze=ctx.createRadialGradient(cx,cy,0,cx,cy,scaleX*.98);
      haze.addColorStop(0,'rgba(255,132,46,.14)');
      haze.addColorStop(.16,'rgba(210,69,38,.09)');
      haze.addColorStop(.38,'rgba(105,107,117,.07)');
      haze.addColorStop(.68,'rgba(39,131,160,.055)');
      haze.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=haze;ctx.fillRect(0,0,width,height);

      const projected=[];
      for(const p of particles){
        const angle=p.angle+rotation+p.radius*.88+Math.sin(frame*.002+p.phase)*.012;
        const x0=Math.cos(angle)*p.radius*scaleX;
        const z0=Math.sin(angle)*p.radius*scaleX;
        const y0=p.y*scaleX*2.4;
        const perspective=1/(1+(z0/scaleX)*.12);
        const x=cx+(x0*Math.cos(.08)-z0*Math.sin(.08))*perspective+pointer.x*15;
        const y=cy+(x0*Math.sin(.08)*tilt+y0+z0*tilt*.28)*perspective+pointer.y*9;
        projected.push({x,y,z:z0,p,perspective});
      }
      projected.sort((a,b)=>a.z-b.z);
      for(const q of projected){
        const p=q.p;
        const pulse=.68+.32*Math.sin(frame*.022+p.phase);
        const size=p.size*(.55+q.perspective*.68)*pulse;
        const alpha=p.brightness*(.19+q.perspective*.48);
        let color;
        if(p.radius<.16) color=p.color<.28?'255,248,203':(p.color<.72?'255,174,65':'255,112,38');
        else if(p.radius<.48) color=p.color<.16?'255,194,116':(p.color<.72?'255,119,55':'224,75,45');
        else if(p.radius<.78) color=p.color<.10?'105,190,218':(p.color<.32?'255,164,103':(p.color<.82?'218,226,233':'244,237,222'));
        else color=p.color<.18?'95,181,207':(p.color<.32?'255,157,92':(p.color<.84?'207,218,228':'237,235,226'));
        ctx.beginPath();ctx.arc(q.x,q.y,size,0,Math.PI*2);
        ctx.fillStyle=`rgba(${color},${alpha})`;
        if(p.size>1.02&&p.brightness>.72){
          ctx.shadowBlur=3;
          ctx.shadowColor=p.radius<.48?'rgba(255,135,68,.42)':'rgba(170,213,232,.28)';
        }else ctx.shadowBlur=0;
        ctx.fill();ctx.shadowBlur=0;
      }
      const core=ctx.createRadialGradient(cx,cy,0,cx,cy,scaleX*.18);
      core.addColorStop(0,'rgba(255,235,173,.36)');
      core.addColorStop(.13,'rgba(255,156,62,.24)');
      core.addColorStop(.38,'rgba(230,81,43,.12)');
      core.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=core;ctx.beginPath();ctx.arc(cx,cy,scaleX*.18,0,Math.PI*2);ctx.fill();
      raf=requestAnimationFrame(draw);
    };
    resize();
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){cancelAnimationFrame(raf);raf=0;}
      else if(!raf)raf=requestAnimationFrame(draw);
    });
    raf=requestAnimationFrame(draw);
  }

  function setupUniverseGalaxy() {
    const canvas = $('#universe-galaxy-canvas');
    const stage = $('#universe-stage');
    if (!canvas || !stage || canvas.dataset.initialized === '1' ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    canvas.dataset.initialized = '1';
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = 0, height = 0, dpr = 1, frame = 0, raf = 0;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const stars = Array.from({ length: 420 }, () => ({
      x: Math.random(), y: Math.random(), z: .12 + Math.random() * .88,
      size: .2 + Math.random() * 1.05, phase: Math.random() * Math.PI * 2,
      tint: Math.random()
    }));
    const particles = [];
    const arms = 4;
    const total = 9200;
    for (let index = 0; index < total; index++) {
      const arm = index % arms;
      const radius = Math.pow(Math.random(), .7);
      particles.push({
        arm,
        radius,
        angle: radius * Math.PI * 5.8 + arm * (Math.PI * 2 / arms) + (Math.random() - .5) * .84,
        spread: (Math.random() - .5) * (.035 + radius * .09),
        size: .22 + Math.random() * 1.0,
        phase: Math.random() * Math.PI * 2,
        speed: .00045 + Math.random() * .0009,
        alpha: .22 + Math.random() * .78,
        color: Math.random()
      });
    }

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.45);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    stage.addEventListener('pointermove', event => {
      const rect = stage.getBoundingClientRect();
      pointer.tx = (event.clientX - rect.left) / Math.max(1, rect.width) * 2 - 1;
      pointer.ty = (event.clientY - rect.top) / Math.max(1, rect.height) * 2 - 1;
    }, { passive: true });
    stage.addEventListener('pointerleave', () => {
      pointer.tx = 0;
      pointer.ty = 0;
    }, { passive: true });

    const draw = () => {
      if (!canvas.isConnected) return;
      frame++;
      pointer.x += (pointer.tx - pointer.x) * .026;
      pointer.y += (pointer.ty - pointer.y) * .026;
      ctx.clearRect(0, 0, width, height);
      const cx = width * .5;
      const cy = height * .51;
      const scaleX = Math.min(width * .55, height * 1.2);
      const scaleY = Math.min(height * .38, width * .22);
      const rotation = frame * .00072 + pointer.x * .055;

      // Fine star dust covers the full stage, fading naturally into the site background.
      stars.forEach(star => {
        const pulse = .28 + .72 * (.5 + .5 * Math.sin(frame * .018 + star.phase));
        const x = ((star.x * width + pointer.x * 15 * star.z) % width + width) % width;
        const y = ((star.y * height + pointer.y * 12 * star.z) % height + height) % height;
        const tint = star.tint < .78 ? '224,237,244' : (star.tint < .91 ? '111,194,218' : '255,174,112');
        ctx.beginPath();
        ctx.arc(x, y, star.size * star.z, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${tint},${pulse * .34 * star.z})`;
        ctx.fill();
      });

      // Wide four-arm particle galaxy, silver/cyan on the outer field and warm near the nucleus.
      const projected = [];
      particles.forEach(particle => {
        const angle = particle.angle + rotation + particle.radius * .64 +
          Math.sin(frame * .002 + particle.phase) * .009;
        const x0 = Math.cos(angle) * particle.radius * scaleX;
        const y0 = Math.sin(angle) * particle.radius * scaleY + particle.spread * height;
        const x = cx + x0 + pointer.x * 12;
        const y = cy + y0 + pointer.y * 7;
        projected.push({ x, y, particle });
      });
      projected.forEach(({ x, y, particle }) => {
        const pulse = .66 + .34 * Math.sin(frame * .021 + particle.phase);
        const radius = particle.size * pulse;
        const alpha = particle.alpha * (.19 + particle.radius * .5) * pulse;
        let tint;
        if (particle.radius < .18) {
          tint = particle.color < .32 ? '255,245,204' : (particle.color < .76 ? '255,163,71' : '255,111,46');
        } else if (particle.radius < .48) {
          tint = particle.color < .18 ? '255,187,114' : (particle.color < .72 ? '244,112,62' : '207,85,58');
        } else {
          tint = particle.color < .18 ? '110,190,215' : (particle.color < .38 ? '238,165,115' : '213,226,235');
        }
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${tint},${alpha})`;
        if (particle.size > 1.02 && particle.alpha > .72) {
          ctx.shadowBlur = 3;
          ctx.shadowColor = particle.radius < .48 ? 'rgba(255,139,65,.42)' : 'rgba(171,215,235,.28)';
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      // Soft central nebula only; the edge stays transparent so no canvas boundary is visible.
      const nebulaRadius = Math.min(width * .42, height * .67);
      const nebula = ctx.createRadialGradient(cx, cy, 0, cx, cy, nebulaRadius);
      nebula.addColorStop(0, 'rgba(255,144,68,.15)');
      nebula.addColorStop(.18, 'rgba(222,83,48,.085)');
      nebula.addColorStop(.42, 'rgba(111,151,172,.045)');
      nebula.addColorStop(.74, 'rgba(57,142,169,.018)');
      nebula.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = nebula;
      ctx.fillRect(0, 0, width, height);

      raf = requestAnimationFrame(draw);
    };

    resize();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        raf = requestAnimationFrame(draw);
      }
    });
    raf = requestAnimationFrame(draw);
  }

  function setupQuantumVisuals() {
    setupQuantumCanvas($('#discipline-canvas'), 'overview');
    setupQuantumCanvas($('#universe-field-canvas'), 'universe');
    setupUniverseGalaxy();
    $$('.discipline-node, .universe-node').forEach(node => node.addEventListener('click', () => {
      const key = node.dataset.discipline;
      if (node.classList.contains('discipline-node')) switchView('universe');
      selectDiscipline(key);
    }));
    $('#universe-related-projects')?.addEventListener('click', event => event.stopPropagation());
    selectDiscipline(state.selectedDiscipline);
  }

  function setupOrb() {
    if (!window.J?.Orb) return;
    try {
      const ember = [[248, 105, 81], [205, 120, 82], [151, 114, 255], [91, 190, 221]];
      const orb = J.Orb($('#hero-orb'), { energy: 1.35, size: .35, rings: true, cols: ember });
      J.Orb($('#side-orb'), { energy: .9, size: .33, rings: true, cols: ember });
      $('#hero-orb-wrap')?.addEventListener('mouseenter', () => { orb.energy = 2.45; });
      $('#hero-orb-wrap')?.addEventListener('mouseleave', () => { orb.energy = 1.25; });
    } catch (err) { console.warn('Aurora quantum sphere could not initialize', err); }
  }


  function setupHomeGalaxy() {
    const canvas = $('#home-galaxy-canvas');
    if (!canvas || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    let w=0,h=0,frame=0,dpr=1;
    const particles=Array.from({length:850},()=>({
      a:Math.random()*Math.PI*2,r:.12+Math.random()*.88,
      s:.35+Math.random()*1.25,p:Math.random()*Math.PI*2,
      speed:.00025+Math.random()*.00055
    }));
    const resize=()=>{
      dpr=Math.min(window.devicePixelRatio||1,1.5);
      w=canvas.clientWidth;h=canvas.clientHeight;
      canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
    };
    resize();window.addEventListener('resize',resize,{passive:true});
    const draw=()=>{
      frame++;ctx.clearRect(0,0,w,h);
      const cx=w*.62,cy=h*.48,rx=Math.min(w*.42,690),ry=Math.min(h*.39,360);
      const haze=ctx.createRadialGradient(cx,cy,0,cx,cy,rx);
      haze.addColorStop(0,'rgba(76,166,202,.17)');haze.addColorStop(.45,'rgba(50,116,151,.07)');haze.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);
      particles.forEach(p=>{
        const a=p.a+frame*p.speed;
        const x=cx+Math.cos(a)*rx*p.r;
        const y=cy+Math.sin(a)*ry*p.r;
        const alpha=.18+.5*(.5+.5*Math.sin(frame*.018+p.p));
        ctx.beginPath();ctx.arc(x,y,p.s,0,Math.PI*2);
        ctx.fillStyle=`rgba(151,207,229,${alpha})`;ctx.fill();
      });
      requestAnimationFrame(draw);
    };
    draw();
  }

  function setupIntro() {
    const intro = $('#intro-screen');
    if (!intro) return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    const INTRO_DURATION = 10000;
    let progressFrame = 0;
    let progressTimer = 0;
    let progressStart = 0;
    const progressRoot = $('#intro-progress');
    const progressValue = $('#intro-progress-value');
    const progressFill = $('#intro-progress-fill');
    const setProgress = value => {
      const percent = Math.max(1, Math.min(100, Math.round(value)));
      if (progressValue) progressValue.textContent = `${String(percent).padStart(2, '0')}%`;
      if (progressFill) progressFill.style.width = `${percent}%`;
      if (progressRoot) progressRoot.setAttribute('aria-valuenow', String(percent));
    };
    const finish = () => {
      if (!intro.isConnected || intro.classList.contains('intro-exit')) return;
      if (progressFrame) cancelAnimationFrame(progressFrame);
      if (progressTimer) clearTimeout(progressTimer);
      setProgress(100);
      try { sessionStorage.setItem('encyclo-quantum-intro-seen-v5', '1'); } catch {}
      intro.classList.add('intro-exit');
      document.body.classList.remove('intro-pending');
      window.setTimeout(() => intro.remove(), 1050);
    };
    let seen = false;
    try { seen = sessionStorage.getItem('encyclo-quantum-intro-seen-v5') === '1'; } catch {}
    if (seen) {
      intro.remove();
      document.body.classList.remove('intro-pending');
      return;
    }
    $('#skip-intro')?.addEventListener('click', finish);
    $('#enter-platform')?.addEventListener('click', finish);

    // Ten-second timed boot: the visible counter advances smoothly from 01 to 100.
    progressStart = performance.now();
    setProgress(1);
    const updateProgress = now => {
      if (!intro.isConnected || intro.classList.contains('intro-exit')) return;
      const elapsed = Math.max(0, now - progressStart);
      const value = 1 + 99 * Math.min(1, elapsed / INTRO_DURATION);
      setProgress(value);
      if (value < 100) progressFrame = requestAnimationFrame(updateProgress);
    };
    progressFrame = requestAnimationFrame(updateProgress);
    progressTimer = window.setTimeout(() => finish(), INTRO_DURATION);

    const canvas = $('#intro-portal-canvas');
    if (canvas && !reducedMotion) {
      const ctx = canvas.getContext('2d', { alpha: true });
      let w=0,h=0,frame=0,dpr=1;
      const pointer={x:0,y:0,tx:0,ty:0};
      const stars=Array.from({length:340},()=>({
        x:Math.random(),y:Math.random(),z:.15+Math.random()*.85,
        r:.25+Math.random()*1.25,p:Math.random()*Math.PI*2,
        tint:Math.random()
      }));
      const arms=4, galaxy=[];
      const total=11000;
      for(let i=0;i<total;i++){
        const arm=i%arms;
        const radius=Math.pow(Math.random(),.64);
        const angle=radius*Math.PI*6.4+arm*(Math.PI*2/arms)+(Math.random()-.5)*.72;
        galaxy.push({
          arm,radius,angle,
          y:(Math.random()-.5)*(.018+radius*.085),
          size:.28+Math.random()*.95,
          phase:Math.random()*Math.PI*2,
          speed:.00055+Math.random()*.0012,
          brightness:.25+Math.random()*.75,
          depth:Math.random(),
          jitter:(Math.random()-.5)*.035,
          color:Math.random()
        });
      }
      const resize=()=>{
        dpr=Math.min(window.devicePixelRatio||1,1.6);
        w=canvas.clientWidth;h=canvas.clientHeight;
        canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
        ctx.setTransform(dpr,0,0,dpr,0,0);
      };
      resize();
      window.addEventListener('resize',resize,{passive:true});
      intro.addEventListener('pointermove',e=>{
        pointer.tx=(e.clientX/w-.5)*2;
        pointer.ty=(e.clientY/h-.5)*2;
      },{passive:true});
      intro.addEventListener('pointerleave',()=>{pointer.tx=0;pointer.ty=0;},{passive:true});

      const draw=()=>{
        frame++;
        pointer.x+=(pointer.tx-pointer.x)*.028;
        pointer.y+=(pointer.ty-pointer.y)*.028;
        ctx.clearRect(0,0,w,h);
        const cx=w*.5, cy=h*.51;
        const scaleX=Math.min(w*.47,h*.80);
        const scaleY=scaleX*.40;
        const rot=frame*.00095+pointer.x*.11;
        const tilt=.25+pointer.y*.035;

        // Sparse distant stars in the black space surrounding the galaxy.
        for(const s of stars){
          const x=((s.x*w+pointer.x*26*s.z)%w+w)%w;
          const y=((s.y*h+pointer.y*18*s.z)%h+h)%h;
          const twinkle=.25+.75*(.5+.5*Math.sin(frame*.018+s.p));
          const c=s.tint<.72?'205,220,232':(s.tint<.9?'112,190,218':'227,174,126');
          ctx.beginPath();ctx.arc(x,y,s.r*s.z,0,Math.PI*2);
          ctx.fillStyle=`rgba(${c},${twinkle*.48*s.z})`;ctx.fill();
        }

        // Subtle colored nebula around the nucleus.
        const haze=ctx.createRadialGradient(cx,cy,0,cx,cy,scaleX*.95);
        haze.addColorStop(0,'rgba(255,132,46,.13)');
        haze.addColorStop(.16,'rgba(210,69,38,.10)');
        haze.addColorStop(.38,'rgba(105,107,117,.065)');
        haze.addColorStop(.68,'rgba(39,131,160,.045)');
        haze.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);

        const projected=[];
        for(const p of galaxy){
          const a=p.angle+rot+p.radius*.88+Math.sin(frame*.002+p.phase)*.012;
          const r=p.radius;
          const x0=Math.cos(a)*r*scaleX;
          const z0=Math.sin(a)*r*scaleX;
          const y0=p.y*scaleX*2.4;
          const perspective=1/(1+(z0/scaleX)*.12);
          const x=cx+(x0*Math.cos(.08)-z0*Math.sin(.08))*perspective+pointer.x*19;
          const y=cy+(x0*Math.sin(.08)*tilt+y0+z0*tilt*.28)*perspective+pointer.y*11;
          projected.push({x,y,z:z0,p,perspective});
        }
        projected.sort((a,b)=>a.z-b.z);

        for(const q of projected){
          const p=q.p;
          const pulse=.68+.32*Math.sin(frame*.022+p.phase);
          const size=p.size*(.55+q.perspective*.68)*pulse;
          const alpha=p.brightness*(.20+q.perspective*.47);
          let color;
          if(p.radius<.16){
            color=p.color<.28?'255,248,203':(p.color<.72?'255,174,65':'255,112,38');
          }else if(p.radius<.48){
            color=p.color<.16?'255,194,116':(p.color<.72?'255,119,55':'224,75,45');
          }else if(p.radius<.78){
            color=p.color<.10?'105,190,218':(p.color<.32?'255,164,103':(p.color<.82?'218,226,233':'244,237,222'));
          }else{
            color=p.color<.18?'95,181,207':(p.color<.32?'255,157,92':(p.color<.84?'207,218,228':'237,235,226'));
          }
          ctx.beginPath();ctx.arc(q.x,q.y,size,0,Math.PI*2);
          ctx.fillStyle=`rgba(${color},${alpha})`;
          if(p.size>1.02 && p.brightness>.72){
            ctx.shadowBlur=3;
            ctx.shadowColor=p.radius<.48?'rgba(255,135,68,.42)':'rgba(170,213,232,.28)';
          }else{ctx.shadowBlur=0;}
          ctx.fill();ctx.shadowBlur=0;
        }

        // Bright, warm galactic nucleus.
        const core=ctx.createRadialGradient(cx,cy,0,cx,cy,scaleX*.18);
        core.addColorStop(0,'rgba(255,235,173,.38)');
        core.addColorStop(.13,'rgba(255,156,62,.25)');
        core.addColorStop(.38,'rgba(230,81,43,.12)');
        core.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=core;ctx.beginPath();ctx.arc(cx,cy,scaleX*.18,0,Math.PI*2);ctx.fill();
        requestAnimationFrame(draw);
      };
      draw();
      intro.dataset.motion='multicolor-spiral-galaxy';
    }
    // Automatic finish is controlled by the 10-second progress timer above.
  }

  function observeReveal() {
    const cards = $$('.reveal-card:not(.in-view)');
    if (!('IntersectionObserver' in window)) { cards.forEach(card => card.classList.add('in-view')); return; }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) { entry.target.classList.add('in-view'); observer.unobserve(entry.target); }
      });
    }, { threshold: .08 });
    cards.forEach(card => observer.observe(card));
  }

  function setupSearch() {
    $('#repo-search')?.addEventListener('input', event => {
      const query = event.target.value.trim().toLowerCase();
      $$('.research-card').forEach(card => card.style.display = card.textContent.toLowerCase().includes(query) ? '' : 'none');
    });
    $$('.filter-pill').forEach(pill => pill.addEventListener('click', () => {
      $$('.filter-pill').forEach(item => item.classList.toggle('active', item === pill));
      const tag = pill.textContent.trim().toLowerCase();
      $$('.research-card').forEach(card => {
        const text = card.textContent.toLowerCase();
        const show = tag.startsWith('all') || text.includes(tag.replace('quantum ', '').replace(' disciplines', ''));
        card.style.display = show ? '' : 'none';
      });
    }));
  }

  function setupSettings() {
    const dialog = $('#settings-dialog');
    $('#api-url-input').value = state.apiBase;
    $('#rpc-url-input').value = state.rpcUrl;
    const openConnectionSettings = () => {
      $('#api-url-input').value = state.apiBase;
      $('#rpc-url-input').value = state.rpcUrl;
      if (!dialog.open) dialog.showModal();
    };
    $('#source-status')?.addEventListener('click', openConnectionSettings);
    $('#open-settings')?.addEventListener('click', openConnectionSettings);
    $('#save-settings').addEventListener('click', async () => {
      const api = $('#api-url-input').value.trim().replace(/\/+$/, '');
      const rpcUrl = $('#rpc-url-input').value.trim();
      if (!/^https?:\/\//i.test(api) || !/^https?:\/\//i.test(rpcUrl)) { toast('Enter valid HTTP or HTTPS URLs.'); return; }
      state.apiBase = api;
      state.rpcUrl = rpcUrl;
      try {
        localStorage.setItem('ares-api-base', api);
        localStorage.setItem('ares-robinhood-rpc', rpcUrl);
      } catch { /* reconnect still works when persistent storage is disabled */ }
      dialog.close();
      toast('Connection settings saved. Reconnecting…');
      await Promise.all([loadEntangle(), loadRobinhood(), loadResearchPapers()]);
    });
    $('#reset-settings').addEventListener('click', () => {
      state.apiBase = cfg.entangleApiBase;
      state.rpcUrl = cfg.robinhoodRpc;
      $('#api-url-input').value = state.apiBase;
      $('#rpc-url-input').value = state.rpcUrl;
      try {
        localStorage.removeItem('ares-api-base');
        localStorage.removeItem('ares-robinhood-rpc');
      } catch { /* ignore unavailable storage */ }
      toast('Default connection settings restored.');
      Promise.all([loadEntangle(), loadRobinhood(), loadResearchPapers()]);
    });
  }

  function bindEvents() {
    $$('.nav-item').forEach(button => button.addEventListener('click', () => switchView(button.dataset.view)));
    $$('[data-go]').forEach(button => button.addEventListener('click', () => switchView(button.dataset.go)));
    $('#refresh-all').addEventListener('click', async () => {
      toast('Refreshing Quantum and Robinhood Chain sources…');
      await Promise.all([loadEntangle(), loadRobinhood(), loadResearchPapers()]);
    });
    $('#research-refresh').addEventListener('click', async () => { await loadEntangle(); toast('Quantum research sources refreshed.'); });
    $('#refresh-chain').addEventListener('click', loadRobinhood);
    $('#add-chain-inline').addEventListener('click', addRobinhood);
    $('#add-chain-page').addEventListener('click', addRobinhood);
    $('#theme-toggle').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'silver-night' ? 'silver' : 'silver-night';
      document.documentElement.dataset.theme = next;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'silver' ? '#F4F5F6' : '#17191C');
      toast(`${next === 'silver' ? 'Monochrome Silver' : 'Graphite Silver'} theme enabled.`);
    });
    window.addEventListener('keydown', event => {
      if (event.target.matches('input,textarea')) return;
      if (/^[1-7]$/.test(event.key)) {
        const keys = ['overview', 'research', 'universe', 'organizations', 'developers', 'robinhood', 'registry'];
        switchView(keys[Number(event.key) - 1]);
      }
      if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey) Promise.all([loadEntangle(), loadRobinhood(), loadResearchPapers()]);
    });
    setupSearch();
    setupSettings();
  }

  async function init() {
    try {
      state.apiBase = localStorage.getItem('ares-api-base') || state.apiBase;
      state.rpcUrl = localStorage.getItem('ares-robinhood-rpc') || state.rpcUrl;
    } catch { /* private mode can disable storage */ }
    $('#api-url-input').value = state.apiBase;
    $('#rpc-url-input').value = state.rpcUrl;
    const requestedView = location.hash.replace('#', '');
    const hash = requestedView === 'home' ? 'overview' : requestedView;
    if (hash && $(`#view-${hash}`)) switchView(hash);
    else if (!$('#view-overview')?.classList.contains('active')) switchView('overview');
    setupIntro();
    setupOrb();
    setupQuantumVisuals();
    setupDisciplineGalaxy();
    setupOverviewParticleField();
    setupOverviewTitleMarquee();
    renderOverviewProjectNodes();
    bindEvents();
    observeReveal();
    const clock = () => { $('#local-clock').textContent = new Date().toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short' }).toUpperCase() + ' · LIVE'; };
    clock();
    setInterval(clock, 60000);
    // Start chain polling immediately. Research/GitHub APIs can be slow or
    // temporarily unavailable and must never delay the first Robinhood Chain read.
    loadRobinhood();
    setInterval(() => {
      if (!document.hidden) loadRobinhood();
    }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !state.lastBlock) loadRobinhood();
    });
    window.addEventListener('online', () => loadRobinhood());
    window.addEventListener('pageshow', event => {
      if (event.persisted) loadRobinhood();
    });

    await Promise.allSettled([loadEntangle(), loadResearchPapers()]);
    setInterval(loadEntangle, 300000);
    setInterval(loadResearchPapers, 1800000);
  }
  let appInitStarted = false;
  const startApp = () => {
    if (appInitStarted) return;
    appInitStarted = true;
    init().catch(error => {
      console.error('[ENCYCLO] Application initialization failed:', error);
      const foot = document.querySelector('#chain-foot');
      if (foot) foot.textContent = `Initialization error: ${error?.message || 'unknown error'}`;
      // Keep the chain connection recoverable even if a non-chain UI initializer fails.
      setTimeout(() => { if (!document.hidden) loadRobinhood(); }, 1500);
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startApp, { once: true });
  } else {
    startApp();
  }
})();
