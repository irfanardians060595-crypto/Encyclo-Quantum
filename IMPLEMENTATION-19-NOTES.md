# Encyclo Quantum — Implementation 19
## Preserve-first repository recovery

### Preserved curated research catalogue
All 18 maintained repository entries are retained in their original order:
1. Qiskit/qiskit
2. quantumlib/Cirq
3. PennyLaneAI/pennylane
4. qutip/qutip
5. microsoft/qdk
6. amazon-braket/amazon-braket-sdk-python
7. NVIDIA/cuda-quantum
8. unitaryfund/mitiq
9. Qiskit/qiskit-aer
10. quantumlib/qsim
11. quantumlib/ReCirq
12. qosf/awesome-quantum-software
13. Qiskit/qiskit-machine-learning
14. Qiskit/qiskit-nature
15. GBisi/qsimbench
16. QSBench/QSBench-Core-v1.0.0-demo
17. quantumlib/Stim
18. open-quantum-safe/liboqs

### Server recovery
- GitHub curated endpoint no longer drops a project when an individual `/repos/{owner}/{repo}` request fails or is rate-limited.
- It returns all 18 tracked catalogue entries in stable order.
- Successful GitHub responses enrich live metadata; failed lookups use clearly marked catalogue metadata fallbacks.
- No fallback Stars, fork counts, update dates, or licence values are fabricated. Those fields remain unavailable until a live source supplies them.
- Response includes separate live metadata and fallback counts.

### Browser recovery
- Added a browser-side 18-project safety catalogue so project cards remain available even if the curated endpoint and GitHub Search endpoints fail.
- GitHub Search fallback requests now use `Promise.allSettled`; a failed repository, organization, or developer request no longer discards successful data or the maintained project catalogue.
- Repository merging preserves unique Entangle/GitHub projects and prefers real metadata over fallback fields.
- Nested Entangle repository records are normalized; live Stars, descriptions, language, timestamps, and URLs are not overwritten by catalogue placeholders.
- Research repository cards now render every unique merged record rather than truncating the display to 18; the original 18 curated entries are seeded first, followed by additional live projects.
- Existing filters, project links, repository table, watchlist, discipline metrics, EDA, Quantum Universe, organizations, developers, Elysium, registry, APIs, routes, and intro were preserved.

### Validation performed
- Simulated total GitHub API rate-limit failure: curated endpoint still returned HTTP 200 and all 18 projects.
- Simulated partial GitHub API availability: 3 live records enriched their matching entries while all 18 remained present; unavailable Stars remained null.
- Tested browser-side catalogue count and nested repository normalization.
- Tested merge behavior: 18 curated projects plus an additional live project remained present; live Qiskit Stars/description replaced placeholders without losing Stim.
- JavaScript syntax checks and ZIP integrity checks passed.
- No browser visual QA or live GitHub network regression test was performed in this environment.

Based on Implementation 18. No existing files, routes, assets, or features were intentionally removed.
