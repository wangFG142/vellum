// token-radar-01 entry point (Node 22, standard library only).
//
// Reads the sealed snapshot, scores every pre-token protocol, and writes
// the harness output: board.json, data.js, dashboard/, screenshots/ and
// dossier.json, all under MAKEFUN_OUTPUT_DIR (default ./out).
//
// Run:  MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBoard } from './lib/model.ts';
import type { Snapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = here;

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function main(): void {
  const input = argValue('--input') ?? join(root, 'input', 'snapshot.json');
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? join(root, 'out');
  const snapshot = JSON.parse(readFileSync(input, 'utf8')) as Snapshot;
  const result = buildBoard(snapshot);

  mkdirSync(outDir, { recursive: true });
  mkdirSync(join(outDir, 'dashboard'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });

  const board = {
    schema: 'makefun/board/v1',
    as_of: result.as_of,
    rows: result.rows,
    validation: result.validation,
    watchlist_total: result.watchlist_total,
    early_total: result.early_total,
  };
  writeFileSync(join(outDir, 'board.json'), JSON.stringify(board, null, 2) + '\n');
  writeFileSync(
    join(outDir, 'data.js'),
    `window.BOARD = ${JSON.stringify(board)};\n`,
  );

  // Static dashboard files, copied from this repository as shipped.
  for (const f of readdirSync(join(root, 'dashboard'))) {
    cpSync(join(root, 'dashboard', f), join(outDir, 'dashboard', f));
  }
  // Screenshots, captured separately and shipped with the entry.
  for (const f of readdirSync(join(root, 'screenshots'))) {
    cpSync(join(root, 'screenshots', f), join(outDir, 'screenshots', f));
  }

  const dossier = buildDossier(outDir, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 4 * 1024 * 1024 },
    dashboard: { max_files: 400, max_bytes: 4 * 1024 * 1024 },
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  const top = result.rows.slice(0, 3).map((r) => `#${r.rank} ${r.slug} $${r.implied_value_usd}`).join(', ');
  console.log(
    `${snapshot.protocols.length} protocols, ${result.watchlist_total} on the watchlist, ` +
      `${result.rows.length} rows scored (${result.early_total} early, ${result.live_set_aside} live set aside)`,
  );
  console.log(`top: ${top}`);
  console.log(
    `validation: fitted ${result.validation.half_a_fitted} vs flat ${result.validation.half_a_flat} (half A), ` +
      `fitted ${result.validation.half_b_fitted} vs flat ${result.validation.half_b_flat} (half B)`,
  );
  console.log(`global multiple ${result.validation.global_multiple}, comparables ${result.validation.comparables}`);
  console.log(`wrote ${outDir}`);
}

main();
