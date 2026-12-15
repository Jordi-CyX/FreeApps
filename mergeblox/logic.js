/* MergeBlox – pure spellogica (geen DOM), ook testbaar in Node.
   Een bord is een array van n*n cellen: null of {id, v}. Richtingen: 0 omhoog, 1 rechts, 2 omlaag, 3 links. */
(function (root) {
  'use strict';
  var nextId = 1;
  function makeTile(v) { return { id: nextId++, v: v }; }

  // Indices van lijn k, geordend vanaf de muur waar de blokjes naartoe schuiven.
  function lineIndices(n, dir, k) {
    var a = [], i, r, c;
    for (i = 0; i < n; i++) {
      if (dir === 3) { r = k; c = i; }
      else if (dir === 1) { r = k; c = n - 1 - i; }
      else if (dir === 0) { c = k; r = i; }
      else { c = k; r = n - 1 - i; }
      a.push(r * n + c);
    }
    return a;
  }

  function emptyBoard(n) { var a = new Array(n * n), i; for (i = 0; i < a.length; i++) a[i] = null; return a; }

  // Schuif en voeg samen. Geeft {cells, moves, merges, score, moved}.
  // moves: {id, from, to, removed?}  merges: {id, removedId, to, v}
  function move(cells, n, dir) {
    var out = emptyBoard(n), moves = [], merges = [], score = 0, moved = false, k, i;
    for (k = 0; k < n; k++) {
      var idx = lineIndices(n, dir, k), tiles = [];
      for (i = 0; i < n; i++) if (cells[idx[i]]) tiles.push({ t: cells[idx[i]], from: idx[i] });
      var pos = 0, j = 0;
      while (j < tiles.length) {
        var a = tiles[j], target = idx[pos];
        if (j + 1 < tiles.length && tiles[j + 1].t.v === a.t.v) {
          var b = tiles[j + 1], nv = a.t.v * 2;
          out[target] = { id: a.t.id, v: nv };
          moves.push({ id: a.t.id, from: a.from, to: target });
          moves.push({ id: b.t.id, from: b.from, to: target, removed: true });
          merges.push({ id: a.t.id, removedId: b.t.id, to: target, v: nv });
          score += nv; moved = true; j += 2;
        } else {
          out[target] = a.t;
          moves.push({ id: a.t.id, from: a.from, to: target });
          if (a.from !== target) moved = true;
          j++;
        }
        pos++;
      }
    }
    return { cells: out, moves: moves, merges: merges, score: score, moved: moved };
  }

  function canMove(cells, n) {
    var i, r, c;
    for (i = 0; i < n * n; i++) {
      if (!cells[i]) return true;
      r = (i / n) | 0; c = i % n;
      if (c + 1 < n && cells[i + 1] && cells[i + 1].v === cells[i].v) return true;
      if (r + 1 < n && cells[i + n] && cells[i + n].v === cells[i].v) return true;
    }
    return false;
  }

  function emptyIndices(cells) { var a = [], i; for (i = 0; i < cells.length; i++) if (!cells[i]) a.push(i); return a; }

  // Zet een nieuw blokje (90% 2, 10% 4) op een willekeurige lege plek. rnd = () => [0,1)
  function spawn(cells, rnd) {
    var e = emptyIndices(cells); if (!e.length) return null;
    rnd = rnd || Math.random;
    var idx = e[Math.floor(rnd() * e.length)], t = makeTile(rnd() < 0.9 ? 2 : 4);
    cells[idx] = t; return { index: idx, tile: t };
  }

  function toValues(cells) { return cells.map(function (t) { return t ? t.v : 0; }); }
  function fromValues(vals) { return vals.map(function (v) { return v ? makeTile(v) : null; }); }
  function maxTile(cells) { var m = 0; cells.forEach(function (t) { if (t && t.v > m) m = t.v; }); return m; }
  function validValues(vals, n) {
    if (!Array.isArray(vals) || vals.length !== n * n) return false;
    return vals.every(function (v) { return v === 0 || (typeof v === 'number' && v >= 2 && v <= 1073741824 && (v & (v - 1)) === 0); });
  }

  var API = { move: move, canMove: canMove, spawn: spawn, emptyBoard: emptyBoard, toValues: toValues, fromValues: fromValues, maxTile: maxTile, validValues: validValues, makeTile: makeTile, lineIndices: lineIndices };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MBLogic = API;
})(typeof window !== 'undefined' ? window : globalThis);
