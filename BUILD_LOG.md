# Build log

Competition: Fastest Nested JSON Flattener to Dotted CSV
(`u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce`).

## Method

Synthetic benchmark inputs were generated to match the ten hidden-test
shapes described in the kit rules (log, wide sparse, arrays, deep nesting,
key order, long values, mixed shapes, numbers, API-like users, nasty text),
0.14–0.81 MiB each, plus the kit's 0.79 MiB practice example. Variants were
timed as whole processes: median of 9 interleaved runs per input, CPU time
(user + sys) net of an empty Node program, on a slow shared-CPU box, so
absolute numbers are inflated and only same-run comparisons are meaningful.
Every variant's output was checked byte-identical on the benchmark inputs
before timing. Correctness: `node test.mjs` — 325 passed, 0 failed (5 kit
examples byte-for-byte, 20 hand-written edge cases, 300 randomized fuzz
cases against a naive reference implementation).

A hand-written JSON scanner was not built: the kit's own timings put text
and byte scanners (0.35 s / 0.34 s) well behind `JSON.parse` designs
(0.20–0.24 s), and input numbers are already in `JSON.stringify` form, so
the parse-based route was optimized instead.

## Iterations

1. **Correct first version.** `JSON.parse`, recursive walk, `Map` of column
   names, per-row arrays of `[index, escapedCell]` pairs, comparator sort
   of column names, scratch-array row emission, lines joined once.
   Net CPU total over the 11 benchmark inputs: **1214 ms** in its comparison
   run (1062 ms in the final head-to-head run; the box's speed drifts
   between runs).

2. **Flat storage + null-prototype dictionary.** Column index in an
   `Object.create(null)` dictionary instead of a `Map`; cells in flat
   parallel arrays with per-row start offsets instead of per-row pair
   arrays; default `sort()` on the names instead of a comparator.
   Total **1036 ms** vs v1's 1214 ms in the same run (−15%).

3. **Single-variable A/Bs on top of v2** (same run, totals):
   - column-name interning cache (prefix → key → full name): **976 ms** —
     kept; biggest wins on deep nesting (131 → 92 ms) and key order.
   - `for..in` instead of `Object.keys`: slower, dropped.
   - manual char-code scan instead of the quoting regex: slower, dropped.
   - output by string concatenation instead of lines + join: slower,
     dropped.
   - two-pass walk (collect columns, then place cells): **1013 ms** —
     better on long values and practice (no cell storage), worse on deep
     nesting and key order (the tree is walked twice). Dropped as the main
     design, but it pointed at cell-storage retention as a cost.

4. **Column records.** One record object per column
   (`[fullName, headerPosition, childCache]`), cached per parent record +
   key and shared by full dotted name, so repeat paths cost one dictionary
   hit and a dotted key merges with the same nested path for free.
   Record + flat storage: **977 ms**, tied with interning (976 ms).
   Record + two-pass: 1010 ms.

5. **Deferred cell conversion.** Store raw leaf values during the walk and
   convert/escape only when emitting each row, so escaped copies of every
   cell are never held at once (the retention cost seen in step 3).
   Total **805 ms** against 811 ms (record + flat, eager escaping) and
   813 ms (interning) in the same run; clearly better on long values
   (59 → 44 ms) and practice (177 → 154 ms). Streaming the output in
   64 KiB chunks instead of lines + join was neutral (815 ms) and
   two-pass + streaming was worse (845 ms), so lines + join stayed.

6. **Micro-optimizations, all within noise and dropped:** skipping
   `replaceAll` when a quoted field contains no quote, one alternating
   record/value array instead of two parallel arrays, `'' + v` instead of
   `String(v)` for numbers (817–826 ms vs 805 ms for step 5 in that run).
   Gains had reached diminishing returns, so the simpler step-5 design is
   the final `main.ts`.

## Final head-to-head

Same run, net CPU ms per input, v1 vs final:

| input | size | v1 | final |
|---|---|---:|---:|
| arrays | 401 KiB | 46 | 58 |
| deep | 703 KiB | 124 | 97 |
| keyorder | 218 KiB | 97 | 82 |
| log | 805 KiB | 113 | 75 |
| long | 667 KiB | 44 | 53 |
| mixed | 238 KiB | 83 | 71 |
| numbers | 459 KiB | 107 | 69 |
| practice | 793 KiB | 178 | 167 |
| text | 650 KiB | 90 | 77 |
| users | 380 KiB | 92 | 67 |
| wide | 139 KiB | 88 | 76 |
| **total** | | **1062** | **892** |

About 16% less CPU than the first correct version overall, with the
remaining losses on the arrays/long shapes inside this box's run-to-run
noise (each cell is a median of 9, CPU accounting granularity ~10 ms).
