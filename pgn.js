/**
 * Parser PGN "streaming-friendly".
 * Divide un blocco di testo PGN in singole partite e ne estrae
 * intestazioni (tag) + testo delle mosse, senza caricare tutto
 * in memoria in un'unica struttura pesante.
 */

const TAG_RE = /\[(\w+)\s+"([^"]*)"\]/g;

/**
 * Divide un testo PGN grezzo in un array di stringhe, una per partita.
 * Le partite standard iniziano sempre con il tag [Event ...].
 */
function splitGames(text) {
  // normalizza fine riga
  const norm = text.replace(/\r\n/g, "\n");
  const parts = norm.split(/\n(?=\[Event\s)/);
  return parts.map((p) => p.trim()).filter((p) => p.length > 0);
}

/**
 * Estrae { headers, moves } da una singola partita in testo PGN.
 */
function parseGameBlock(block) {
  const headers = {};
  let m;
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(block)) !== null) {
    headers[m[1]] = m[2];
  }
  // il movetext è tutto ciò che segue l'ultimo tag "]"
  const lastBracket = block.lastIndexOf("]");
  const moves = lastBracket >= 0 ? block.slice(lastBracket + 1).trim() : block.trim();
  return { headers, moves };
}

/**
 * Converte headers grezzi + moves in un record pronto per il DB.
 */
function toGameRecord(headers, moves) {
  const white = headers.White || "?";
  const black = headers.Black || "?";
  const dateStr = headers.Date || headers.UTCDate || "";
  const year = parseYear(dateStr);
  const whiteElo = parseInt(headers.WhiteElo, 10);
  const blackElo = parseInt(headers.BlackElo, 10);

  return {
    white,
    black,
    whiteLower: white.toLowerCase(),
    blackLower: black.toLowerCase(),
    date: dateStr,
    year: Number.isFinite(year) ? year : null,
    result: headers.Result || "*",
    event: headers.Event || "",
    site: headers.Site || "",
    eco: headers.ECO || "",
    whiteElo: Number.isFinite(whiteElo) ? whiteElo : null,
    blackElo: Number.isFinite(blackElo) ? blackElo : null,
    moves,
  };
}

function parseYear(dateStr) {
  const m = /^(\d{4})/.exec(dateStr);
  return m ? parseInt(m[1], 10) : NaN;
}

/**
 * Legge un File PGN a pezzi (chunk) per non bloccare il browser
 * e non tenere in memoria l'intero file da GB. Chiama onGames(records)
 * ogni volta che ha un lotto pronto da inserire nel DB.
 */
async function importPgnFile(file, { chunkSize = 8 * 1024 * 1024, onGames, onProgress } = {}) {
  const total = file.size;
  let offset = 0;
  let leftover = "";
  let importedCount = 0;

  while (offset < total) {
    const slice = file.slice(offset, offset + chunkSize);
    const text = await slice.text();
    offset += chunkSize;

    let chunkText = leftover + text;

    // Se non siamo alla fine del file, l'ultima partita nel chunk
    // potrebbe essere tagliata a metà: la rimandiamo al prossimo giro.
    if (offset < total) {
      const lastGameStart = chunkText.lastIndexOf("\n[Event ");
      if (lastGameStart > 0) {
        leftover = chunkText.slice(lastGameStart + 1); // riparte da "[Event"
        chunkText = chunkText.slice(0, lastGameStart);
      } else {
        leftover = "";
      }
    } else {
      leftover = "";
    }

    const blocks = splitGames(chunkText);
    const records = [];
    for (const block of blocks) {
      const { headers, moves } = parseGameBlock(block);
      if (!headers.Event && !moves) continue;
      records.push(toGameRecord(headers, moves));
    }
    if (records.length && onGames) {
      await onGames(records);
      importedCount += records.length;
    }
    if (onProgress) onProgress({ bytesDone: Math.min(offset, total), bytesTotal: total, importedCount });
  }

  return importedCount;
}

window.PGN = { splitGames, parseGameBlock, toGameRecord, importPgnFile };
