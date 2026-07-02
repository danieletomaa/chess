let viewer;

document.addEventListener("DOMContentLoaded", async () => {
  viewer = new GameViewer(document.getElementById("board"), document.getElementById("moveList"));

  document.getElementById("fileInput").addEventListener("change", handleFileImport);
  document.getElementById("searchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    runSearch();
  });
  document.getElementById("clearFilters").addEventListener("click", () => {
    document.getElementById("searchForm").reset();
    runSearch();
  });
  document.getElementById("closeViewer").addEventListener("click", () => {
    document.getElementById("viewerPanel").classList.add("hidden");
  });
  document.getElementById("btnFirst").addEventListener("click", () => viewer.first());
  document.getElementById("btnPrev").addEventListener("click", () => viewer.prev());
  document.getElementById("btnNext").addEventListener("click", () => viewer.next());
  document.getElementById("btnLast").addEventListener("click", () => viewer.last());
  document.getElementById("wipeDb").addEventListener("click", async () => {
    if (confirm("Cancellare TUTTE le partite salvate su questo dispositivo? L'operazione non è reversibile.")) {
      await ChessDB.clearAll();
      await refreshCount();
      runSearch();
    }
  });

  await refreshCount();
  runSearch();
});

async function refreshCount() {
  const n = await ChessDB.countGames();
  document.getElementById("gameCount").textContent = n.toLocaleString("it-IT");
}

async function handleFileImport(e) {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;

  const progressEl = document.getElementById("importProgress");
  const barEl = document.getElementById("importBar");
  progressEl.classList.remove("hidden");

  for (const file of files) {
    progressEl.querySelector(".import-label").textContent = `Importazione di ${file.name}...`;
    let batch = [];
    const BATCH_SIZE = 500;

    await PGN.importPgnFile(file, {
      onGames: async (records) => {
        batch.push(...records);
        while (batch.length >= BATCH_SIZE) {
          const toInsert = batch.splice(0, BATCH_SIZE);
          await ChessDB.addGames(toInsert);
        }
      },
      onProgress: ({ bytesDone, bytesTotal, importedCount }) => {
        const pct = bytesTotal ? Math.round((bytesDone / bytesTotal) * 100) : 0;
        barEl.style.width = pct + "%";
        progressEl.querySelector(".import-count").textContent = `${importedCount.toLocaleString("it-IT")} partite`;
      },
    });

    if (batch.length) {
      await ChessDB.addGames(batch);
      batch = [];
    }
  }

  progressEl.classList.add("hidden");
  e.target.value = "";
  await refreshCount();
  runSearch();
}

function readFilters() {
  const f = {};
  const white = document.getElementById("fWhite").value.trim().toLowerCase();
  const black = document.getElementById("fBlack").value.trim().toLowerCase();
  const yearFrom = document.getElementById("fYearFrom").value;
  const yearTo = document.getElementById("fYearTo").value;
  const result = document.getElementById("fResult").value;
  const eloMin = document.getElementById("fEloMin").value;
  const eloMax = document.getElementById("fEloMax").value;
  const eco = document.getElementById("fEco").value.trim().toUpperCase();

  if (white) f.white = white;
  if (black) f.black = black;
  if (yearFrom) f.yearFrom = parseInt(yearFrom, 10);
  if (yearTo) f.yearTo = parseInt(yearTo, 10);
  if (result) f.result = result;
  if (eloMin) f.eloMin = parseInt(eloMin, 10);
  if (eloMax) f.eloMax = parseInt(eloMax, 10);
  if (eco) f.eco = eco;
  return f;
}

async function runSearch() {
  const filters = readFilters();
  const results = await ChessDB.searchGames(filters, 300);
  renderResults(results);
}

function renderResults(games) {
  const tbody = document.getElementById("resultsBody");
  tbody.innerHTML = "";
  document.getElementById("resultsInfo").textContent =
    games.length >= 300 ? "Primi 300 risultati (affina i filtri per restringere)" : `${games.length} risultati`;

  for (const g of games) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${g.date || "?"}</td>
      <td>${escapeHtml(g.white)} <span class="elo">${g.whiteElo || ""}</span></td>
      <td>${escapeHtml(g.black)} <span class="elo">${g.blackElo || ""}</span></td>
      <td class="result">${g.result}</td>
      <td>${g.eco || ""}</td>
      <td class="event">${escapeHtml(g.event || "")}</td>
    `;
    tr.addEventListener("click", () => openGame(g));
    tbody.appendChild(tr);
  }
}

function openGame(g) {
  document.getElementById("viewerPanel").classList.remove("hidden");
  document.getElementById("viewerTitle").textContent = `${g.white} — ${g.black}`;
  document.getElementById("viewerMeta").textContent = `${g.event || ""} · ${g.date || ""} · ${g.result}`;
  viewer.loadGame(g.moves);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
