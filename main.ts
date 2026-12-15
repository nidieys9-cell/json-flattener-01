// Flatten a JSON array of objects into a dotted-column CSV table.
//
// Reads the only .in file in $MAKEFUN_INPUT_DIR (default /input) and writes
// the same-named .out file into $MAKEFUN_OUTPUT_DIR (default /output).
// Plain JavaScript with ESM imports; Node.js 22 runs it as `node main.ts`.
//
// Approach: JSON.parse once, walk each row a single time collecting leaf
// cells as (column record, raw value) pairs, then sort the column names in
// JS default order and emit rows through a reused scratch array. Column
// records are cached per parent record + key and shared by full dotted
// name, so a repeated path costs one dictionary hit and a dotted key merges
// with the same nested path. Raw values are converted and CSV-escaped only
// when their row is emitted, so no escaped copies of every cell are held.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const inName = readdirSync(inDir).find((n) => n.endsWith('.in'));
const rows = JSON.parse(readFileSync(join(inDir, inName), 'utf8'));

const NEEDS_QUOTE = /[,"\n\r]/;

// A column record is [fullName, headerPosition, childCache]. headerPosition
// is -2 while the path has only been seen holding a nested object, -1 once
// it has been seen as a leaf (so it names a column), and its final header
// position after sorting. childCache maps a child key to its record.
const colByName = Object.create(null);
const colRecords = [];
const rootCache = Object.create(null);
const cellRec = [];
const cellVal = [];
const rowStart = [];

function walk(obj, cache, parentName) {
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const v = obj[key];
    let rec = cache[key];
    if (rec === undefined) {
      const name = parentName === '' ? key : parentName + '.' + key;
      rec = colByName[name];
      if (rec === undefined) {
        rec = [name, -2, null];
        colByName[name] = rec;
      }
      cache[key] = rec;
    }
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      // Nested plain object: flatten. An empty object adds no column.
      if (rec[2] === null) rec[2] = Object.create(null);
      walk(v, rec[2], rec[0]);
      continue;
    }
    if (rec[1] === -2) {
      rec[1] = -1;
      colRecords.push(rec);
    }
    cellRec.push(rec);
    cellVal.push(v);
  }
}

for (let r = 0; r < rows.length; r++) {
  rowStart.push(cellRec.length);
  walk(rows[r], rootCache, '');
}
rowStart.push(cellRec.length);

// Header: every column name once, in JS default (UTF-16 code unit) order.
const names = colRecords.map((rec) => rec[0]).sort();
const nCols = names.length;
const header = new Array(nCols);
for (let i = 0; i < nCols; i++) {
  colByName[names[i]][1] = i;
  const name = names[i];
  header[i] = NEEDS_QUOTE.test(name) ? '"' + name.replaceAll('"', '""') + '"' : name;
}

const scratch = new Array(nCols).fill('');
const lines = [header.join(',')];
for (let r = 0; r < rows.length; r++) {
  const start = rowStart[r];
  const end = rowStart[r + 1];
  for (let i = start; i < end; i++) {
    const v = cellVal[i];
    const p = cellRec[i][1];
    if (v === null) scratch[p] = '';
    else if (typeof v === 'string') {
      scratch[p] = NEEDS_QUOTE.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v;
    } else if (typeof v === 'number') scratch[p] = String(v);
    else if (typeof v === 'boolean') scratch[p] = v ? 'true' : 'false';
    else {
      const s = JSON.stringify(v); // array cell, kept whole
      scratch[p] = NEEDS_QUOTE.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
    }
  }
  lines.push(scratch.join(','));
  for (let i = start; i < end; i++) scratch[cellRec[i][1]] = '';
}

const outPath = join(outDir, inName.slice(0, -3) + '.out');
try {
  writeFileSync(outPath, lines.join('\n') + '\n');
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outPath, lines.join('\n') + '\n');
}
