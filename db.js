/**
 * Livello di accesso al database locale (IndexedDB).
 * Ogni utente ha il proprio database privato, salvato sul dispositivo.
 */

const DB_NAME = "chesspgn";
const DB_VERSION = 1;
const STORE = "games";

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      const store = db.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      store.createIndex("whiteLower", "whiteLower", { unique: false });
      store.createIndex("blackLower", "blackLower", { unique: false });
      store.createIndex("year", "year", { unique: false });
      store.createIndex("result", "result", { unique: false });
      store.createIndex("whiteElo", "whiteElo", { unique: false });
      store.createIndex("blackElo", "blackElo", { unique: false });
      store.createIndex("eco", "eco", { unique: false });
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = (e) => reject(e.target.error);
  });
  return dbPromise;
}

async function addGames(records) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const r of records) store.add(r);
    tx.oncomplete = () => resolve(records.length);
    tx.onerror = () => reject(tx.error);
  });
}

async function countGames() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function clearAll() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getGame(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Ricerca con filtri. Strategia semplice ma efficace:
 * usa l'indice più selettivo disponibile come cursore principale,
 * poi applica gli altri filtri in memoria sui risultati che passano.
 * limit: numero massimo di risultati da restituire.
 */
async function searchGames(filters, limit = 200) {
  const db = await openDb();
  const tx = db.transaction(STORE, "readonly");
  const store = tx.objectStore(STORE);

  const { white, black, yearFrom, yearTo, result, eloMin, eloMax, eco } = filters;

  let source = store; // default: scansione indice year se c'è, altrimenti store intero
  let range = null;
  let indexName = null;

  if (yearFrom || yearTo) {
    indexName = "year";
    range = IDBKeyRange.bound(yearFrom || 0, yearTo || 9999);
  } else if (white) {
    indexName = "whiteLower";
    range = IDBKeyRange.bound(white, white + "\uffff");
  } else if (black) {
    indexName = "blackLower";
    range = IDBKeyRange.bound(black, black + "\uffff");
  } else if (eco) {
    indexName = "eco";
    range = IDBKeyRange.only(eco);
  }

  source = indexName ? store.index(indexName) : store;

  const results = [];
  return new Promise((resolve, reject) => {
    const req = range ? source.openCursor(range) : source.openCursor();
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor || results.length >= limit) {
        resolve(results);
        return;
      }
      const g = cursor.value;
      if (matches(g, filters)) results.push(g);
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

function matches(g, f) {
  if (f.white && !g.whiteLower.startsWith(f.white)) return false;
  if (f.black && !g.blackLower.startsWith(f.black)) return false;
  if (f.yearFrom && (!g.year || g.year < f.yearFrom)) return false;
  if (f.yearTo && (!g.year || g.year > f.yearTo)) return false;
  if (f.result && g.result !== f.result) return false;
  if (f.eco && g.eco !== f.eco) return false;
  if (f.eloMin) {
    const maxElo = Math.max(g.whiteElo || 0, g.blackElo || 0);
    if (maxElo < f.eloMin) return false;
  }
  if (f.eloMax) {
    const minElo = Math.min(g.whiteElo || 9999, g.blackElo || 9999);
    if (minElo > f.eloMax) return false;
  }
  return true;
}

window.ChessDB = { openDb, addGames, countGames, clearAll, getGame, searchGames };
