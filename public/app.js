"use strict";

const app = document.querySelector("#app");
const toastElement = document.querySelector("#toast");

const state = {
  user: null,
  stats: null,
  results: [],
  preparedGame: null,
  game: null,
  timer: null,
  graph: null,
  sound: true,
};

const api = async (path, options = {}) => {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: options.body ? { "Content-Type": "application/json" } : {},
    ...options,
  });
  let data = {};
  try { data = await response.json(); } catch (_) { /* non-JSON network response */ }
  if (!response.ok) {
    const error = new Error(data.error || "Une erreur est survenue.");
    error.status = response.status;
    throw error;
  }
  return data;
};

const e = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

const formatDate = (date) => new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit", month: "short", year: "numeric",
}).format(new Date(date));

const formatTime = (seconds) => {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
};

let toastTimer;
const toast = (message) => {
  toastElement.textContent = message;
  toastElement.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.remove("show"), 2600);
};

class SoundDesign {
  constructor() { this.context = null; }
  ensure() {
    if (!state.sound) return null;
    if (!this.context) this.context = new (window.AudioContext || window.webkitAudioContext)();
    if (this.context.state === "suspended") this.context.resume();
    return this.context;
  }
  tone(frequency, duration = .08, type = "sine", volume = .035, delay = 0) {
    const context = this.ensure();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime + delay);
    gain.gain.setValueAtTime(0.0001, context.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + delay + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, context.currentTime + delay + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(context.currentTime + delay);
    oscillator.stop(context.currentTime + delay + duration + .02);
  }
  click() { this.tone(220, .055, "triangle", .022); }
  add() { this.tone(330, .09, "sine", .04); this.tone(494, .13, "sine", .025, .045); }
  start() { [196, 294, 392].forEach((note, index) => this.tone(note, .3, "sine", .035, index * .08)); }
  finish() { [523, 392, 262].forEach((note, index) => this.tone(note, .45, "triangle", .04, index * .11)); }
}

const sounds = new SoundDesign();

const logo = () => `<span class="brand-mark">S</span><span>Semantic Tree</span>`;

function showLoading() {
  app.innerHTML = `<main class="loading"><div class="loader" aria-label="Chargement"></div></main>`;
}

function cleanup() {
  clearInterval(state.timer);
  state.timer = null;
  if (state.graph) state.graph.destroy();
  state.graph = null;
}

async function bootstrap() {
  showLoading();
  try {
    const { user } = await api("/api/me");
    state.user = user;
    await showHome();
  } catch (error) {
    if (error.status !== 401) toast(error.message);
    showLogin();
  }
}

function showLogin() {
  cleanup();
  state.user = null;
  app.innerHTML = `
    <main class="screen login-screen">
      <div class="login-brand brand">${logo()}</div>
      <div class="login-shell">
        <form class="login-card" id="login-form">
          <div class="eyebrow">Entraînement associatif</div>
          <h1>Entrez dans vos idées.</h1>
          <p>Un mot. Trois branches. Cinq minutes pour laisser votre pensée prendre forme.</p>
          <div class="field"><label for="username">Identifiant</label><input id="username" name="username" autocomplete="username" required autofocus></div>
          <p class="form-error" id="login-error"></p>
          <button class="primary-btn red" type="submit">Se connecter <span class="arrow">→</span></button>
          <p class="login-help">Identifiant de démonstration : Augustin</p>
        </form>
      </div>
    </main>`;
  document.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    sounds.click();
    const button = event.currentTarget.querySelector("button");
    const errorElement = document.querySelector("#login-error");
    button.disabled = true;
    errorElement.textContent = "";
    try {
      const data = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          username: event.currentTarget.username.value,
        }),
      });
      state.user = data.user;
      sounds.add();
      await showHome();
    } catch (error) {
      errorElement.textContent = error.message;
      button.disabled = false;
    }
  });
}

async function loadDashboard() {
  const [stats, history] = await Promise.all([api("/api/stats"), api("/api/results")]);
  state.stats = stats;
  state.results = history.results;
}

function topbar() {
  return `<header class="topbar">
    <div class="nav-primary">
      <button class="brand" id="home-logo" aria-label="Accueil">${logo()}</button>
      <nav class="main-nav" aria-label="Navigation principale">
        <button id="nav-home">Accueil</button>
        <button id="nav-results">Mes arbres</button>
      </nav>
    </div>
    <div class="nav-side"><button class="ghost-btn" id="logout-btn">Déconnexion</button><div class="user-chip" title="${e(state.user.username)}">${e(state.user.username.slice(0, 1).toUpperCase())}</div></div>
  </header>`;
}

function bindTopbar() {
  document.querySelector("#home-logo")?.addEventListener("click", showHome);
  document.querySelector("#nav-home")?.addEventListener("click", showHome);
  document.querySelector("#nav-results")?.addEventListener("click", showResults);
  document.querySelector("#logout-btn")?.addEventListener("click", async () => {
    sounds.click();
    await api("/api/auth/logout", { method: "POST", body: "{}" });
    showLogin();
  });
}

function resultCards(results) {
  if (!results.length) return `<div class="empty-row">Vos arbres terminés apparaîtront ici. Le premier attend de pousser.</div>`;
  return results.slice(0, 12).map((result, index) => `
    <button class="tree-card accent-${index % 5}" data-result-id="${e(result.id)}" data-letter="${e(result.rootWord.slice(0, 1).toUpperCase())}">
      <span class="play-dot">▶</span>
      <span class="eyebrow">${e(formatDate(result.date))}</span>
      <h3>${e(result.rootWord)}</h3>
      <span class="tree-card-meta"><span>${result.nodesCreated} nœuds</span><span>Profondeur ${result.maxDepth}</span></span>
    </button>`).join("");
}

async function showHome() {
  cleanup();
  showLoading();
  try { await loadDashboard(); } catch (error) { toast(error.message); }
  const stats = state.stats || { bestScore: 0, lastScore: 0, averageScore: 0, numberOfGames: 0 };
  app.innerHTML = `
    <main class="screen home-screen">
      ${topbar()}
      <section class="hero">
        <div class="hero-art" aria-hidden="true">
          <svg viewBox="0 0 900 760" role="presentation">
            <defs>
              <radialGradient id="heroGlow"><stop offset="0" stop-color="#ff313c" stop-opacity=".95"/><stop offset="1" stop-color="#6d0008" stop-opacity="0"/></radialGradient>
              <filter id="heroBlur"><feGaussianBlur stdDeviation="18"/></filter>
            </defs>
            <circle cx="510" cy="335" r="280" fill="url(#heroGlow)" filter="url(#heroBlur)" opacity=".38"/>
            <g class="hero-branches">
              <path d="M448 368C361 284 320 237 230 199M448 368C526 266 591 230 693 181M448 368C467 462 512 519 608 584M230 199C168 245 133 296 107 365M230 199C227 128 258 88 304 43M693 181C747 236 774 295 789 357M693 181C657 114 607 77 551 50M608 584C526 643 448 671 357 688M608 584C686 559 744 525 795 477"/>
            </g>
            <g class="hero-nodes">
              <circle cx="448" cy="368" r="62" class="hero-node-core"/><circle cx="230" cy="199" r="28"/><circle cx="693" cy="181" r="28"/><circle cx="608" cy="584" r="28"/><circle cx="107" cy="365" r="11"/><circle cx="304" cy="43" r="11"/><circle cx="789" cy="357" r="11"/><circle cx="551" cy="50" r="11"/><circle cx="357" cy="688" r="11"/><circle cx="795" cy="477" r="11"/>
            </g>
          </svg>
        </div>
        <div class="hero-copy">
          <div class="series-lockup"><span class="n-badge">S</span><span>Une expérience Semantic Tree</span></div>
          <h1>Le fil <span>des idées</span></h1>
          <div class="hero-meta"><strong>98 % pour vous</strong><span>2026</span><span class="age-badge">TP</span><span>5 min</span><span class="hd-badge">HD</span></div>
          <p class="hero-rank"><span>Top</span> L'exercice mental du moment</p>
          <p class="hero-description">Un mot en appelle un autre. Construisez sans juger et découvrez jusqu'où votre pensée peut vous emmener en cinq minutes.</p>
          <div class="hero-actions">
            <button class="primary-btn hero-play" id="new-game-btn"><span>▶</span> Commencer</button>
            <button class="secondary-btn hero-info" id="results-btn"><span>ⓘ</span> Plus d'infos</button>
          </div>
        </div>
        <div class="hero-maturity">Exercice chronométré</div>
      </section>
      <section class="dashboard">
        <div class="stat-strip">
          <div class="stat-mini"><strong>${stats.bestScore}</strong><span>Meilleur score</span></div>
          <div class="stat-mini"><strong>${stats.lastScore}</strong><span>Dernière partie</span></div>
          <div class="stat-mini"><strong>${stats.averageScore}</strong><span>Moyenne</span></div>
          <div class="stat-mini"><strong>${stats.numberOfGames}</strong><span>Arbres</span></div>
        </div>
        <div class="section-head"><h2>Vos derniers arbres</h2><button class="ghost-btn" id="all-results-btn">Tout voir →</button></div>
        <div class="tree-row">${resultCards(state.results)}</div>
      </section>
    </main>`;
  bindTopbar();
  document.querySelector("#new-game-btn").addEventListener("click", prepareGame);
  document.querySelector("#results-btn").addEventListener("click", showResults);
  document.querySelector("#all-results-btn").addEventListener("click", showResults);
  document.querySelectorAll("[data-result-id]").forEach((card) => card.addEventListener("click", () => {
    const result = state.results.find((item) => item.id === card.dataset.resultId);
    if (result) showTreeViewer(result, "home");
  }));
}

async function prepareGame() {
  sounds.click();
  const button = document.querySelector("#new-game-btn");
  if (button) button.disabled = true;
  try {
    state.preparedGame = await api("/api/game/random-word");
    showWordReveal();
  } catch (error) {
    toast(error.message);
    if (button) button.disabled = false;
  }
}

function showWordReveal() {
  cleanup();
  app.innerHTML = `
    <main class="screen reveal-screen">
      <div class="reveal-orbit">
        <div class="reveal-content">
          <div class="eyebrow">Votre point de départ</div>
          <h1 class="reveal-word">${e(state.preparedGame.word)}</h1>
          <div class="reveal-actions">
            <button class="primary-btn red" id="start-game-btn">Commencer · 05:00</button>
            <button class="ghost-btn" id="cancel-game-btn">Retour</button>
          </div>
        </div>
      </div>
    </main>`;
  document.querySelector("#start-game-btn").addEventListener("click", startGame);
  document.querySelector("#cancel-game-btn").addEventListener("click", showHome);
}

async function startGame() {
  const button = document.querySelector("#start-game-btn");
  button.disabled = true;
  try {
    const started = await api("/api/game/start", {
      method: "POST", body: JSON.stringify({ gameId: state.preparedGame.gameId }),
    });
    state.game = {
      status: "playing",
      gameId: started.gameId,
      rootWord: started.word,
      startedAt: started.startedAt,
      durationSeconds: started.durationSeconds,
      nodes: [{ id: crypto.randomUUID(), word: started.word, parentId: null }],
      lastNodeId: null,
      saved: false,
    };
    sounds.start();
    showGame();
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
}

function showGame() {
  cleanup();
  app.innerHTML = `
    <main class="screen game-screen">
      <header class="game-hud">
        <div class="hud-block"><span class="hud-number timer" id="timer">05:00</span><span class="hud-label">Temps restant</span></div>
        <div class="root-tag">Racine · ${e(state.game.rootWord)}</div>
        <div class="hud-block"><span class="hud-number" id="score">0</span><span class="hud-label">Nœuds créés</span></div>
      </header>
      <div id="graph" class="graph-stage" aria-label="Arbre sémantique interactif"></div>
      <div class="game-controls">
        <button class="round-btn" id="zoom-out" aria-label="Dézoomer">−</button>
        <button class="round-btn" id="center-graph" aria-label="Recentrer">◎</button>
        <button class="round-btn" id="zoom-in" aria-label="Zoomer">+</button>
        <button class="round-btn" id="sound-toggle" aria-label="Activer ou couper les sons">${state.sound ? "♪" : "×"}</button>
      </div>
      <div class="game-hint">Glisser pour explorer · Molette pour zoomer · Cliquer un mot pour l'éditer</div>
    </main>`;
  const graphElement = document.querySelector("#graph");
  state.graph = new SemanticGraph(graphElement, state.game.nodes, {
    editable: true,
    onAdd: addNode,
    onEdit: editNode,
  });
  document.querySelector("#zoom-in").addEventListener("click", () => state.graph.zoomBy(1.2));
  document.querySelector("#zoom-out").addEventListener("click", () => state.graph.zoomBy(.82));
  document.querySelector("#center-graph").addEventListener("click", () => state.graph.fit());
  document.querySelector("#sound-toggle").addEventListener("click", (event) => {
    state.sound = !state.sound;
    event.currentTarget.textContent = state.sound ? "♪" : "×";
    if (state.sound) sounds.click();
  });
  updateHud();
  state.timer = setInterval(tick, 200);
}

function tick() {
  if (!state.game || state.game.status !== "playing") return;
  const elapsed = (Date.now() - state.game.startedAt) / 1000;
  const remaining = state.game.durationSeconds - elapsed;
  const timer = document.querySelector("#timer");
  if (timer) {
    timer.textContent = formatTime(remaining);
    timer.classList.toggle("danger", remaining <= 15);
  }
  if (remaining <= 0) finishGame();
}

function updateHud() {
  const score = document.querySelector("#score");
  if (score) score.textContent = Math.max(0, state.game.nodes.length - 1);
}

function addNode(parentId, word) {
  if (state.game.status !== "playing") return null;
  const siblings = state.game.nodes.filter((node) => node.parentId === parentId);
  if (siblings.length >= 3) return null;
  const clean = word.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!clean) return null;
  const node = { id: crypto.randomUUID(), word: clean, parentId };
  state.game.nodes.push(node);
  state.game.lastNodeId = node.id;
  sounds.add();
  updateHud();
  return node;
}

function editNode(nodeId, word) {
  if (state.game.status !== "playing") return false;
  const node = state.game.nodes.find((item) => item.id === nodeId);
  if (!node || node.parentId === null) return false;
  const clean = word.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!clean) return false;
  node.word = clean;
  sounds.click();
  return true;
}

async function finishGame() {
  if (!state.game || state.game.status !== "playing") return;
  state.game.status = "finished";
  clearInterval(state.timer);
  state.timer = null;
  state.graph?.setEditable(false);
  sounds.finish();
  showFinalResult(null, true);
  try {
    const data = await api("/api/game/result", {
      method: "POST",
      body: JSON.stringify({ gameId: state.game.gameId, nodes: state.game.nodes }),
    });
    state.game.saved = true;
    showFinalResult(data.result, false);
  } catch (error) {
    showFinalResult(null, false, error.message);
  }
}

function computeDepth(nodes) {
  const depths = new Map();
  const root = nodes.find((node) => node.parentId === null);
  if (!root) return 0;
  depths.set(root.id, 0);
  let changed = true;
  while (changed) {
    changed = false;
    nodes.forEach((node) => {
      if (!depths.has(node.id) && depths.has(node.parentId)) {
        depths.set(node.id, depths.get(node.parentId) + 1);
        changed = true;
      }
    });
  }
  return Math.max(...depths.values());
}

function showFinalResult(savedResult, saving = false, saveError = "") {
  cleanup();
  const score = state.game.nodes.length - 1;
  const depth = savedResult?.maxDepth ?? computeDepth(state.game.nodes);
  app.innerHTML = `
    <main class="screen result-screen">
      <div class="result-word-watermark" aria-hidden="true">${e(state.game.rootWord)}</div>
      <header class="result-brand brand">${logo()}</header>
      <section class="result-card">
        <div class="series-lockup"><span class="n-badge">S</span><span>Semantic Tree · Fin de l'épisode</span></div>
        <div class="result-heading">Partie terminée</div>
        <div class="result-score-wrap"><div class="result-score">${score}</div><div class="result-score-copy"><strong>Nœuds</strong><span>créés en 5 minutes</span></div></div>
        <p class="result-verdict">${score >= 40 ? "Une performance remarquable. Votre pensée n'a pas cessé de bifurquer." : score >= 20 ? "Un arbre dense et vivant. Chaque branche raconte votre cheminement." : "Un premier territoire exploré. Le prochain arbre ira encore plus loin."}</p>
        <div class="result-details">
          <div class="result-detail"><span>Profondeur maximale</span><strong>${depth}</strong></div>
          <div class="result-detail"><span>Mot de départ</span><strong>${e(state.game.rootWord)}</strong></div>
          <div class="result-detail"><span>Durée</span><strong>05:00</strong></div>
        </div>
        <div class="result-actions">
          <button class="primary-btn" id="replay-btn" ${saving ? "disabled" : ""}><span>▶</span> Rejouer</button>
          <button class="secondary-btn" id="history-btn" ${saving ? "disabled" : ""}><span>ⓘ</span> Tous mes résultats</button>
        </div>
        <div class="saving">${saving ? "Sauvegarde de votre arbre…" : saveError ? `Sauvegarde impossible : ${e(saveError)}` : "Arbre sauvegardé dans votre collection."}</div>
      </section>
    </main>`;
  document.querySelector("#replay-btn")?.addEventListener("click", async () => { await showHome(); prepareGame(); });
  document.querySelector("#history-btn")?.addEventListener("click", showResults);
}

async function showResults() {
  cleanup();
  showLoading();
  try { await loadDashboard(); } catch (error) { toast(error.message); }
  const s = state.stats || { bestScore: 0, lastScore: 0, averageScore: 0, numberOfGames: 0, averageDepth: 0, bestDepth: 0 };
  const rows = state.results.length ? state.results.map((result) => `
    <tr data-result-id="${e(result.id)}">
      <td class="muted-cell">${e(formatDate(result.date))}</td>
      <td><strong>${e(result.rootWord)}</strong></td>
      <td class="score-cell">${result.nodesCreated}</td>
      <td class="muted-cell">${result.maxDepth}</td>
      <td class="muted-cell">${Math.floor(result.durationSeconds / 60)} min</td>
    </tr>`).join("") : `<tr><td colspan="5" class="muted-cell">Aucune partie terminée pour le moment.</td></tr>`;
  app.innerHTML = `
    <main class="screen results-screen">
      ${topbar()}
      <section class="results-feature">
        <div class="results-feature-copy">
          <div class="series-lockup"><span class="n-badge">S</span><span>Votre rétrospective</span></div>
          <h1>Ma saison<br>mentale.</h1>
          <div class="hero-meta"><strong>${s.numberOfGames ? "Collection en cours" : "Nouvelle collection"}</strong><span>${s.numberOfGames} épisode${s.numberOfGames > 1 ? "s" : ""}</span><span class="hd-badge">HD</span></div>
          <p>Retrouvez chaque arbre, chaque détour et les idées qui ont marqué vos sessions.</p>
        </div>
        <div class="best-score-feature"><span>Meilleure performance</span><strong>${s.bestScore}</strong><small>NŒUDS</small></div>
      </section>
      <div class="section-head results-section-head"><h2>Le résumé de votre saison</h2><span class="eyebrow">Profondeur record ${s.bestDepth}</span></div>
      <section class="stats-grid">
        <div class="stat-card"><span>Meilleur score</span><strong>${s.bestScore}</strong></div>
        <div class="stat-card"><span>Dernier score</span><strong>${s.lastScore}</strong></div>
        <div class="stat-card"><span>Score moyen</span><strong>${s.averageScore}</strong></div>
        <div class="stat-card"><span>Nombre de parties</span><strong>${s.numberOfGames}</strong></div>
      </section>
      <div class="section-head"><h2>Tous les épisodes</h2><span class="eyebrow">Profondeur moyenne ${s.averageDepth}</span></div>
      <div class="history-wrap"><table class="history-table">
        <thead><tr><th>Date</th><th>Racine</th><th>Score</th><th>Profondeur</th><th>Durée</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </main>`;
  bindTopbar();
  document.querySelectorAll("[data-result-id]").forEach((row) => row.addEventListener("click", () => {
    const result = state.results.find((item) => item.id === row.dataset.resultId);
    if (result) showTreeViewer(result, "results");
  }));
}

function showTreeViewer(result, returnTo) {
  cleanup();
  if (!Array.isArray(result.tree) || !result.tree.length) {
    toast("Cet ancien résultat ne contient pas la visualisation de l'arbre.");
    return;
  }
  app.innerHTML = `
    <main class="screen viewer-screen">
      <div class="viewer-top">
        <button class="back-btn" id="viewer-back">← Retour</button>
        <div class="viewer-title"><h1>${e(result.rootWord)}</h1><span>${result.nodesCreated} nœuds · ${e(formatDate(result.date))}</span></div>
      </div>
      <div id="graph" class="graph-stage"></div>
      <div class="game-controls"><button class="round-btn" id="zoom-out">−</button><button class="round-btn" id="center-graph">◎</button><button class="round-btn" id="zoom-in">+</button></div>
    </main>`;
  state.graph = new SemanticGraph(document.querySelector("#graph"), result.tree, { editable: false });
  document.querySelector("#viewer-back").addEventListener("click", returnTo === "home" ? showHome : showResults);
  document.querySelector("#zoom-in").addEventListener("click", () => state.graph.zoomBy(1.2));
  document.querySelector("#zoom-out").addEventListener("click", () => state.graph.zoomBy(.82));
  document.querySelector("#center-graph").addEventListener("click", () => state.graph.fit());
}

class SemanticGraph {
  constructor(container, nodes, options = {}) {
    this.container = container;
    this.nodes = nodes;
    this.options = options;
    this.editable = Boolean(options.editable);
    this.transform = { x: container.clientWidth / 2, y: 150, scale: 1 };
    this.drag = null;
    this.editing = null;
    this.newNodeId = null;
    this.resizeObserver = new ResizeObserver(() => this.render(false));
    this.resizeObserver.observe(container);
    this.onPointerDown = this.pointerDown.bind(this);
    this.onPointerMove = this.pointerMove.bind(this);
    this.onPointerUp = this.pointerUp.bind(this);
    this.onWheel = this.wheel.bind(this);
    container.addEventListener("pointerdown", this.onPointerDown);
    container.addEventListener("pointermove", this.onPointerMove);
    container.addEventListener("pointerup", this.onPointerUp);
    container.addEventListener("pointercancel", this.onPointerUp);
    container.addEventListener("wheel", this.onWheel, { passive: false });
    this.render();
    requestAnimationFrame(() => this.fit());
  }

  destroy() {
    this.resizeObserver?.disconnect();
    this.container.removeEventListener("pointerdown", this.onPointerDown);
    this.container.removeEventListener("pointermove", this.onPointerMove);
    this.container.removeEventListener("pointerup", this.onPointerUp);
    this.container.removeEventListener("pointercancel", this.onPointerUp);
    this.container.removeEventListener("wheel", this.onWheel);
  }

  setEditable(editable) { this.editable = editable; this.editing = null; this.render(false); }

  layout() {
    const children = new Map(this.nodes.map((node) => [node.id, []]));
    this.nodes.forEach((node) => { if (node.parentId && children.has(node.parentId)) children.get(node.parentId).push(node); });
    const root = this.nodes.find((node) => node.parentId === null);
    const coords = new Map();
    const blanks = [];
    let cursor = 0;
    const gapX = 190;
    const gapY = 165;
    const visit = (node, depth) => {
      const slots = children.get(node.id) || [];
      const xs = [];
      slots.forEach((child) => xs.push(visit(child, depth + 1)));
      if (this.editable) {
        for (let index = slots.length; index < 3; index += 1) {
          const x = cursor++ * gapX;
          blanks.push({ parentId: node.id, index, x, y: (depth + 1) * gapY });
          xs.push(x);
        }
      }
      if (!xs.length) xs.push(cursor++ * gapX);
      const x = xs.reduce((sum, value) => sum + value, 0) / xs.length;
      coords.set(node.id, { x, y: depth * gapY, depth });
      return x;
    };
    if (root) visit(root, 0);
    const rootX = root ? coords.get(root.id).x : 0;
    coords.forEach((point) => { point.x -= rootX; });
    blanks.forEach((point) => { point.x -= rootX; });
    return { root, coords, blanks, children };
  }

  render(preserveInput = true) {
    if (!this.container.isConnected) return;
    const { root, coords, blanks } = this.layout();
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 600;
    this.container.innerHTML = "";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "100%"); svg.setAttribute("height", "100%"); svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const world = document.createElementNS(svg.namespaceURI, "g");
    world.setAttribute("transform", `translate(${this.transform.x} ${this.transform.y}) scale(${this.transform.scale})`);
    svg.append(world); this.container.append(svg); this.svg = svg; this.world = world;
    if (!root) return;

    this.nodes.forEach((node) => {
      if (!node.parentId) return;
      const from = coords.get(node.parentId); const to = coords.get(node.id);
      if (from && to) this.drawEdge(from, to);
    });
    blanks.forEach((blank) => {
      const from = coords.get(blank.parentId);
      if (from) this.drawEdge(from, blank);
    });
    this.nodes.forEach((node) => this.drawNode(node, coords.get(node.id), node.id === root.id));
    blanks.forEach((blank) => this.drawBlank(blank));
    if (this.editing && preserveInput) this.drawInput();
  }

  drawEdge(from, to) {
    const path = document.createElementNS(this.svg.namespaceURI, "path");
    const startY = from.y + 25; const endY = to.y - 22; const middle = (startY + endY) / 2;
    path.setAttribute("d", `M ${from.x} ${startY} C ${from.x} ${middle}, ${to.x} ${middle}, ${to.x} ${endY}`);
    path.setAttribute("class", "graph-edge");
    this.world.append(path);
  }

  drawNode(node, point, root) {
    if (!point || (this.editing?.mode === "edit" && this.editing.nodeId === node.id)) return;
    const group = document.createElementNS(this.svg.namespaceURI, "g");
    group.setAttribute("class", `semantic-node${root ? " root" : ""}${node.id === this.newNodeId ? " new" : ""}`);
    group.setAttribute("transform", `translate(${point.x} ${point.y})`);
    const rect = document.createElementNS(this.svg.namespaceURI, "rect");
    const display = node.word.length > 18 ? `${node.word.slice(0, 17)}…` : node.word;
    const nodeWidth = Math.min(180, Math.max(110, display.length * 8.3 + 34));
    rect.setAttribute("x", String(-nodeWidth / 2)); rect.setAttribute("y", "-24"); rect.setAttribute("width", String(nodeWidth)); rect.setAttribute("height", "48"); rect.setAttribute("rx", "5");
    const text = document.createElementNS(this.svg.namespaceURI, "text");
    text.textContent = display; text.setAttribute("y", "1");
    group.append(rect, text); this.world.append(group);
    if (this.editable && !root) group.addEventListener("click", (event) => {
      event.stopPropagation(); sounds.click(); this.openEdit(node.id, point);
    });
  }

  drawBlank(blank) {
    if (this.editing?.mode === "add" && this.editing.parentId === blank.parentId && this.editing.index === blank.index) return;
    const group = document.createElementNS(this.svg.namespaceURI, "g");
    group.setAttribute("class", "branch-add"); group.setAttribute("transform", `translate(${blank.x} ${blank.y})`);
    const circle = document.createElementNS(this.svg.namespaceURI, "circle"); circle.setAttribute("r", "20");
    const text = document.createElementNS(this.svg.namespaceURI, "text"); text.textContent = "+"; text.setAttribute("y", "-1");
    group.append(circle, text); this.world.append(group);
    if (this.editable) group.addEventListener("click", (event) => {
      event.stopPropagation(); sounds.click(); this.openAdd(blank);
    });
  }

  openAdd(blank) { this.editing = { mode: "add", ...blank }; this.render(); }
  openEdit(nodeId, point) { this.editing = { mode: "edit", nodeId, x: point.x, y: point.y }; this.render(); }

  drawInput() {
    const edit = this.editing;
    const foreign = document.createElementNS(this.svg.namespaceURI, "foreignObject");
    foreign.setAttribute("x", String(edit.x - 75)); foreign.setAttribute("y", String(edit.y - 23)); foreign.setAttribute("width", "150"); foreign.setAttribute("height", "46");
    const wrap = document.createElement("div"); wrap.className = "node-input-wrap";
    const input = document.createElement("input"); input.className = "node-input"; input.maxLength = 80; input.autocomplete = "off"; input.placeholder = "Une association…";
    if (edit.mode === "edit") input.value = this.nodes.find((node) => node.id === edit.nodeId)?.word || "";
    wrap.append(input); foreign.append(wrap); this.world.append(foreign);
    input.addEventListener("pointerdown", (event) => event.stopPropagation());
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { this.editing = null; this.render(); return; }
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (!input.value.trim()) return;
      if (edit.mode === "add") {
        const node = this.options.onAdd?.(edit.parentId, input.value);
        if (!node) return;
        this.newNodeId = node.id;
        this.editing = null;
        this.render();
        const layout = this.layout();
        const firstBlank = layout.blanks.find((blank) => blank.parentId === node.id);
        if (firstBlank) this.openAdd(firstBlank);
      } else {
        if (this.options.onEdit?.(edit.nodeId, input.value)) { this.editing = null; this.render(); }
      }
    });
    requestAnimationFrame(() => { input.focus(); input.select(); });
  }

  pointerDown(event) {
    if (event.button !== 0 || event.target.closest(".semantic-node, .branch-add, foreignObject")) return;
    this.drag = { x: event.clientX, y: event.clientY, originX: this.transform.x, originY: this.transform.y };
    this.container.classList.add("dragging"); this.container.setPointerCapture(event.pointerId);
  }
  pointerMove(event) {
    if (!this.drag) return;
    this.transform.x = this.drag.originX + event.clientX - this.drag.x;
    this.transform.y = this.drag.originY + event.clientY - this.drag.y;
    this.applyTransform();
  }
  pointerUp(event) {
    if (!this.drag) return;
    this.drag = null; this.container.classList.remove("dragging");
    try { this.container.releasePointerCapture(event.pointerId); } catch (_) { /* already released */ }
  }
  wheel(event) {
    event.preventDefault();
    const rect = this.container.getBoundingClientRect();
    const px = event.clientX - rect.left; const py = event.clientY - rect.top;
    const old = this.transform.scale;
    const next = Math.min(2.4, Math.max(.15, old * Math.exp(-event.deltaY * .0012)));
    this.transform.x = px - (px - this.transform.x) * (next / old);
    this.transform.y = py - (py - this.transform.y) * (next / old);
    this.transform.scale = next; this.applyTransform();
  }
  applyTransform() { this.world?.setAttribute("transform", `translate(${this.transform.x} ${this.transform.y}) scale(${this.transform.scale})`); }
  zoomBy(factor) {
    const width = this.container.clientWidth; const height = this.container.clientHeight;
    const old = this.transform.scale; const next = Math.min(2.4, Math.max(.15, old * factor));
    this.transform.x = width / 2 - (width / 2 - this.transform.x) * (next / old);
    this.transform.y = height / 2 - (height / 2 - this.transform.y) * (next / old);
    this.transform.scale = next; this.applyTransform(); sounds.click();
  }
  fit() {
    const { coords, blanks } = this.layout();
    const points = [...coords.values(), ...blanks];
    if (!points.length) return;
    const xs = points.map((point) => point.x); const ys = points.map((point) => point.y);
    const minX = Math.min(...xs) - 100; const maxX = Math.max(...xs) + 100;
    const minY = Math.min(...ys) - 70; const maxY = Math.max(...ys) + 70;
    const width = this.container.clientWidth; const height = this.container.clientHeight;
    const scale = Math.min(1.15, Math.max(.15, Math.min((width - 50) / (maxX - minX), (height - 150) / (maxY - minY))));
    this.transform.scale = scale;
    this.transform.x = width / 2 - ((minX + maxX) / 2) * scale;
    this.transform.y = height / 2 - ((minY + maxY) / 2) * scale + 35;
    this.applyTransform();
  }
}

bootstrap();
