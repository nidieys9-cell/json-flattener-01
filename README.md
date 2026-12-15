[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![make.fun rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/nidieys9-cell/json-flattener-01/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![make.fun reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/nidieys9-cell/json-flattener-01/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

# Fastest Nested JSON Flattener to Dotted CSV

Entry for the make.fun bounty
[Fastest Nested JSON Flattener to Dotted CSV](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce):
flatten a JSON array of objects into one CSV table whose columns are the
dotted paths of every leaf field, sorted in JavaScript's default string
order. Nested plain objects are flattened; arrays stay whole as compact
JSON cells; `null` and missing fields are empty cells (a `null` still
names its column); an empty object names no column. Fields are quoted
only when they contain a comma, a double quote, LF or CR, with inner
quotes doubled; every line ends with LF.

## How it runs

The entrypoint is `main.ts` (plain JavaScript with ESM imports, run by
Node.js 22 as `node main.ts`, standard library only). Each run reads the
only `.in` file in the input directory and writes the same-named `.out`
file to the output directory:

- input directory: `$MAKEFUN_INPUT_DIR`, default `/input`
- output directory: `$MAKEFUN_OUTPUT_DIR`, default `/output`

## Approach

`JSON.parse` the input, walk each row once collecting leaf cells as
(column record, raw value) pairs in flat parallel arrays. Column records
are cached per parent record + key and shared by full dotted name, so a
repeated path costs one dictionary hit and a dotted key merges with the
same nested path. Then the column names are sorted with the default
`sort()` and each row is emitted through a reused scratch array joined
with commas, converting and CSV-escaping cell values only at emit time.
See `BUILD_LOG.md` for the iteration history and local benchmarks.

## Local test

```sh
node test.mjs
```

This runs the kit's public examples byte-for-byte (when the kit is in the
sibling directory used during development, or `$KIT_EXAMPLES` points at
its `examples/` folder), hand-written edge cases, and randomized fuzzing
against a naive reference implementation. To run the entry itself on a
single case:

```sh
mkdir -p /tmp/in /tmp/out
cp case.in /tmp/in/
MAKEFUN_INPUT_DIR=/tmp/in MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts
cat /tmp/out/case.out
```

## License

MIT, see `LICENSE`.
