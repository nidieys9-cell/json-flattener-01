// Tests for main.ts: kit examples byte-for-byte, hand-written edge cases,
// and randomized fuzzing against a naive reference implementation.
// Run: node test.mjs   (kit examples are read from $KIT_EXAMPLES if set,
// otherwise from the sibling kit directory used during development;
// the edge/fuzz tests always run.)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'flattener-test-'));
const inDir = join(work, 'in');
const outDir = join(work, 'out');
execFileSync('mkdir', ['-p', inDir, outDir]);

let passed = 0;
let failed = 0;
function check(name, inputText, expectedText) {
  writeFileSync(join(inDir, 'case.in'), inputText);
  execFileSync(process.execPath, [join(here, 'main.ts')], {
    env: { ...process.env, MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir },
  });
  const got = readFileSync(join(outDir, 'case.out'));
  const want = Buffer.from(expectedText, 'utf8');
  if (got.equals(want)) {
    passed++;
  } else {
    failed++;
    console.log('FAIL', name);
    console.log('  input   ', JSON.stringify(inputText.slice(0, 200)));
    console.log('  expected', JSON.stringify(expectedText.slice(0, 200)));
    console.log('  got     ', JSON.stringify(got.toString('utf8').slice(0, 200)));
  }
}

// Naive reference: deliberately simple, written straight from the spec.
function reference(rows) {
  const cols = new Set();
  const flat = rows.map((row) => {
    const cells = new Map();
    const walk = (obj, prefix) => {
      for (const k of Object.keys(obj)) {
        const name = prefix ? prefix + '.' + k : k;
        const v = obj[k];
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) walk(v, name);
        else {
          cols.add(name);
          cells.set(name, v === null ? '' : Array.isArray(v) ? JSON.stringify(v) : String(v));
        }
      }
    };
    walk(row, '');
    return cells;
  });
  const names = [...cols].sort();
  const esc = (s) => (/[,"\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s);
  const lines = [names.map(esc).join(',')];
  for (const cells of flat) lines.push(names.map((n) => esc(cells.get(n) ?? '')).join(','));
  return lines.join('\n') + '\n';
}

// --- kit examples, byte for byte ---
const kitExamples = process.env.KIT_EXAMPLES ||
  join(here, '..', 'json-flattener-01-kit',
    'u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce-kit', 'examples');
if (existsSync(join(kitExamples, 'input'))) {
  for (const id of ['ex1-brief', 'ex2-edges', 'ex3-empty', 'ex4-no-columns', 'p1-practice']) {
    const input = readFileSync(join(kitExamples, 'input', id + '.in'), 'utf8');
    const expected = readFileSync(join(kitExamples, 'reference', id + '.out'), 'utf8');
    check('kit:' + id, input, expected);
  }
} else {
  console.log('kit examples not found, skipping (set KIT_EXAMPLES)');
}

// --- hand-written edge cases ---
const edges = [
  ['empty array', '[]', '\n'],
  ['no columns', '[{},{"a":{},"b":{"c":{}}}]', '\n\n\n'],
  ['brief example',
    '[{"id":1,"user":{"name":"Ada","age":30}},{"id":2,"user":{"name":"Bob, Jr."},"active":true}]',
    'active,id,user.age,user.name\n,1,30,Ada\ntrue,2,,"Bob, Jr."\n'],
  ['proto keys', '[{"__proto__":1,"constructor":2,"toString":3},{"a":{"__proto__":4}}]',
    '__proto__,a.__proto__,constructor,toString\n1,,2,3\n,4,,\n'],
  ['dotted key merges', '[{"a.b":1},{"a":{"b":2}}]', 'a.b\n1\n2\n'],
  ['null names column, empty obj does not', '[{"a":null,"b":{}},{"a":1}]', 'a\n\n1\n'],
  ['quoting', '[{"x":"a,b","y":"say \\"hi\\"","z":"l1\\nl2","w":"c\\rd","v":"  pad  ","u":"t\\tt"}]',
    'u,v,w,x,y,z\nt\tt,  pad  ,"c\rd","a,b","say ""hi""","l1\nl2"\n'],
  ['header quoting', '[{"a,b":1,"c\\"d":2,"e\\nf":3}]', '"a,b","c""d","e\nf"\n1,2,3\n'],
  ['unicode escapes and surrogate pair',
    '[{"a":"\\u00e9\\ud83d\\ude00\\u0041\\/\\\\","\\u00e9":1,"\\ud83d\\ude00":2,"\\ue000":3}]',
    'a,é,😀,\né😀A/\\,1,2,3\n'],
  ['numbers', '[{"a":1e+21,"b":1e-7,"c":0.000001,"d":-2.5,"e":9007199254740991,"f":-0,"g":0}]',
    'a,b,c,d,e,f,g\n1e+21,1e-7,0.000001,-2.5,9007199254740991,0,0\n'],
  ['arrays as cells', '[{"a":[],"b":[1,"x,y",{"k":null},[true]],"c":[7]}]',
    'a,b,c\n[],"[1,""x,y"",{""k"":null},[true]]",[7]\n'],
  ['array whitespace dropped', '[{"a":[ 1 , { "k" : 2 } ]}]', 'a\n"[1,{""k"":2}]"\n'],
  ['mixed shapes same key', '[{"a":"s"},{"a":{"b":1}},{"a":[1]},{"a":null},{"a":{}},{"a":""}]',
    'a,a.b\ns,\n,1\n[1],\n,\n,\n,\n'],
  ['booleans', '[{"a":true,"b":false}]', 'a,b\ntrue,false\n'],
  ['sort order', '[{"alpha":1,"Zeta":2,"10":3,"2":4,"a-b":5,"a.b":6,"a0":7}]',
    '10,2,Zeta,a-b,a.b,a0,alpha\n3,4,2,5,6,7,1\n'],
  ['empty string cell vs missing', '[{"a":""},{"b":1}]', 'a,b\n,\n,1\n'],
  ['whitespace everywhere', ' [ { "a" : 1 } ,\r\n\t{ "a" : 2 } ] ', 'a\n1\n2\n'],
  ['deep nesting 30', (() => {
    let inner = '{"leaf":1}';
    for (let i = 0; i < 29; i++) inner = '{"n":' + inner + '}';
    return '[' + inner + ']';
  })(), Array(29).fill('n').join('.') + '.leaf\n1\n'],
  ['control char not quoted', '[{"a":"\\u0001\\u001f"}]', 'a\n\u0001\u001f\n'],
  ['lone quote and comma cells', '[{"a":"\\"","b":","}]', 'a,b\n"""",","\n'],
];
for (const [name, input, expected] of edges) check('edge:' + name, input, expected);

// --- randomized fuzz vs naive reference ---
let seed = 0x12345678;
function rnd() { // mulberry32
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const KEY_POOL = ['a', 'b', 'user', 'name', 'x.y', 'a,b', 'q"q', '__proto__', 'constructor',
  '10', '2', 'Zeta', 'alpha', 'é', '😀', '', 'a-b', 'a0', 'sp ace', 'tab\tk', 'nl\nk', 'id'];
const STR_POOL = ['', 'plain', 'a,b', 'say "hi"', 'l1\nl2', 'c\rd', '  pad', 'é😀', '"', ',',
  'tab\there', 'back\\slash', 'x'.repeat(50)];
function randValue(depth) {
  const r = rnd();
  if (depth < 4 && r < 0.25) return randObject(depth + 1);
  if (r < 0.4) return pick(STR_POOL);
  if (r < 0.55) return pick([0, 1, -2.5, 1e21, 1e-7, 0.000001, 123456789, 3.14]);
  if (r < 0.65) return pick([true, false, null]);
  if (r < 0.8) {
    const arr = [];
    const n = Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++) arr.push(randValue(depth + 2));
    return arr;
  }
  return pick(STR_POOL);
}
function randObject(depth) {
  const obj = Object.create(null);
  const n = Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) obj[pick(KEY_POOL)] = randValue(depth);
  return obj;
}
// A row must not yield two values for one column name; regenerate rows
// whose flattened names collide (dotted key beside nested path).
function rowOk(row) {
  const seen = new Set();
  let ok = true;
  const walk = (obj, prefix) => {
    for (const k of Object.keys(obj)) {
      const name = prefix ? prefix + '.' + k : k;
      const v = obj[k];
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) walk(v, name);
      else { if (seen.has(name)) ok = false; seen.add(name); }
    }
  };
  walk(row, '');
  return ok;
}
let fuzzCases = 0;
for (let iter = 0; iter < 300; iter++) {
  const rows = [];
  const nRows = Math.floor(rnd() * 12);
  for (let i = 0; i < nRows; i++) {
    let row = randObject(0);
    let tries = 0;
    while (!rowOk(row) && tries++ < 20) row = randObject(0);
    if (rowOk(row)) rows.push(row);
  }
  // Stringify with random indentation to vary whitespace; also re-escape
  // some characters as \uXXXX outside arrays by post-processing is unsafe,
  // so instead sometimes build the text via JSON.stringify of a wrapper.
  const indent = pick([undefined, 0, 2, '\t']);
  const text = JSON.stringify(rows, null, indent);
  check('fuzz:' + iter, text, reference(rows));
  fuzzCases++;
}

console.log(`\n${passed} passed, ${failed} failed (${fuzzCases} fuzz cases)`);
process.exit(failed ? 1 : 0);
