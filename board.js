/**
 * Gestione della scacchiera interattiva: replay delle mosse di una
 * partita PGN e rendering visuale con glifi unicode (nessuna immagine
 * esterna necessaria).
 */

const PIECE_GLYPH = {
  p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚",
  P: "♙", N: "♘", B: "♗", R: "♖", Q: "♕", K: "♔",
};

class GameViewer {
  constructor(boardEl, moveListEl) {
    this.boardEl = boardEl;
    this.moveListEl = moveListEl;
    this.chess = new Chess();
    this.sanMoves = [];
    this.currentPly = 0; // 0 = posizione iniziale
    this.buildSquares();
  }

  buildSquares() {
    this.boardEl.innerHTML = "";
    this.squares = {};
    const files = "abcdefgh";
    for (let rank = 8; rank >= 1; rank--) {
      for (let f = 0; f < 8; f++) {
        const file = files[f];
        const sq = document.createElement("div");
        const isLight = (f + rank) % 2 === 0;
        sq.className = "square " + (isLight ? "light" : "dark");
        sq.dataset.square = file + rank;
        this.boardEl.appendChild(sq);
        this.squares[file + rank] = sq;
      }
    }
  }

  loadGame(movesText) {
    this.chess.reset();
    // chess.js accetta il movetext puro; ripuliamo commenti/NAG non supportati alla bell'e meglio
    const cleaned = movesText
      .replace(/\{[^}]*\}/g, " ")
      .replace(/\$\d+/g, " ")
      .replace(/\([^()]*\)/g, " ");
    const tmp = new Chess();
    const tokens = cleaned
      .replace(/\d+\.(\.\.)?/g, " ")
      .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, " ")
      .split(/\s+/)
      .filter(Boolean);

    this.sanMoves = [];
    for (const tok of tokens) {
      const move = tmp.move(tok, { sloppy: true });
      if (move) this.sanMoves.push(move.san);
    }
    this.currentPly = this.sanMoves.length;
    this.renderMoveList();
    this.renderPosition();
  }

  renderMoveList() {
    this.moveListEl.innerHTML = "";
    for (let i = 0; i < this.sanMoves.length; i += 2) {
      const moveNum = i / 2 + 1;
      const white = this.sanMoves[i];
      const black = this.sanMoves[i + 1];

      const row = document.createElement("div");
      row.className = "move-row";
      row.innerHTML = `<span class="move-num">${moveNum}.</span>`;

      const wSpan = document.createElement("span");
      wSpan.className = "move";
      wSpan.textContent = white;
      wSpan.dataset.ply = i + 1;
      row.appendChild(wSpan);

      if (black) {
        const bSpan = document.createElement("span");
        bSpan.className = "move";
        bSpan.textContent = black;
        bSpan.dataset.ply = i + 2;
        row.appendChild(bSpan);
      }
      this.moveListEl.appendChild(row);
    }
    this.moveListEl.querySelectorAll(".move").forEach((el) => {
      el.addEventListener("click", () => this.goToPly(parseInt(el.dataset.ply, 10)));
    });
  }

  goToPly(ply) {
    this.currentPly = Math.max(0, Math.min(ply, this.sanMoves.length));
    this.renderPosition();
  }

  first() { this.goToPly(0); }
  last() { this.goToPly(this.sanMoves.length); }
  next() { this.goToPly(this.currentPly + 1); }
  prev() { this.goToPly(this.currentPly - 1); }

  renderPosition() {
    const tmp = new Chess();
    for (let i = 0; i < this.currentPly; i++) {
      tmp.move(this.sanMoves[i], { sloppy: true });
    }
    const board = tmp.board(); // array 8x8, rank8 -> rank1
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const file = "abcdefgh"[f];
        const rank = 8 - r;
        const piece = board[r][f];
        const el = this.squares[file + rank];
        el.textContent = piece ? PIECE_GLYPH[piece.color === "w" ? piece.type.toUpperCase() : piece.type] : "";
      }
    }

    this.moveListEl.querySelectorAll(".move").forEach((el) => {
      el.classList.toggle("active", parseInt(el.dataset.ply, 10) === this.currentPly);
    });

    document.getElementById("turnIndicator").textContent =
      this.currentPly === 0 ? "Posizione iniziale" : `Dopo ${Math.ceil(this.currentPly / 2)}${this.currentPly % 2 ? "." : "..."} (${this.sanMoves[this.currentPly - 1]})`;
  }
}

window.GameViewer = GameViewer;
