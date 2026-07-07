#!/usr/bin/env node
// Bundles the already-compiled dev build (dist/cli.js + all dependencies)
// into ONE standalone, double-clickable file for macOS: `release/Tagger.command`.
//
// Why this is more than a plain esbuild call: macOS Finder only opens a
// double-clicked file in Terminal.app when it has a `.command` extension —
// but Node's ESM loader (required because Ink's layout engine loads its
// WASM module with a top-level `await`, which only ESM supports) refuses to
// parse a file with any extension it doesn't recognize (`.command` isn't
// one of them), regardless of the shebang line.
//
// So `Tagger.command` is actually a small POSIX shell script (which is what
// Terminal executes on double-click) that extracts the real ESM bundle —
// embedded in the same file, after a marker line — to a temp `.mjs` file
// and runs that with Node. End users still only ever see/copy one file.
//
// Still requires Node.js to be installed on the machine that runs it — this
// bundles the app's own code and npm dependencies into one file, not a full
// Node runtime.

import { build } from "esbuild";
import { mkdirSync, writeFileSync, chmodSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "release");
const outfile = path.join(outDir, "Tagger.command");

mkdirSync(outDir, { recursive: true });

const result = await build({
  entryPoints: [path.join(projectRoot, "dist", "cli.js")],
  write: false,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: {
    js: `import { createRequire } from "node:module";
const require = createRequire(import.meta.url);`,
  },
  define: {
    "process.env.TAGGER_RELEASE_BUILD": '"1"',
  },
  alias: {
    // Ink's devtools module statically imports this optional peer, but it's
    // only used when DEV=true. Stub it so the release bundle is self-contained.
    "react-devtools-core": path.join(
      projectRoot,
      "scripts/stubs/react-devtools-core.mjs",
    ),
  },
  logLevel: "info",
});

const bundledJs = result.outputFiles[0].text;
const marker = "__TAGGER_BUNDLE_PAYLOAD__";

const shellHeader = `#!/bin/bash
# Self-extracting launcher: this file is a shell script with a JS bundle
# appended after the marker line below. Regenerate via \`npm run build:release\`
# — do not edit by hand.
set -e
# Scan the folder this file lives in (not $HOME — Finder double-click often
# starts .command files with pwd set to ~, which would scan the wrong place).
APP_DIR="$(cd "$(dirname "$0")" && pwd)"
TMP_JS="$(mktemp "\${TMPDIR:-/tmp}/tagger-bundle.XXXXXX.mjs")"
trap 'rm -f "$TMP_JS"' EXIT
sed -n '/^${marker}$/,$p' "$0" | tail -n +2 > "$TMP_JS"
TAGGER_RELEASE_CWD="$APP_DIR" exec node "$TMP_JS"
${marker}
`;

writeFileSync(outfile, shellHeader + bundledJs);
chmodSync(outfile, 0o755);

console.log(`\nBuilt standalone app: ${path.relative(projectRoot, outfile)}`);
console.log("Copy that one file into any folder of songs and double-click it to run.");
