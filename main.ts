// Briarlight — the hand-in program (Node 22, standard library only). It copies this
// directory's game/ and screenshots/ to /output and writes /output/dossier.json with
// the vendored make.fun library, so the gate can check the entry exactly as graded.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program is deliberately small: copy, then dossier, then report. If the dossier
// is refused, it says why, in plain words, and exits 1 instead of handing in a
// broken entry.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces: the dossier text cap, at most 4 screenshots of at
// most 256 KiB each, and game/ within 993 files and 48 MiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function countGameFiles(dir: string): { entries: number; bytes: number } {
  let entries = 0;
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      entries += 1;
      const path = join(current, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) bytes += lstatSync(path).size;
    }
  }
  return { entries, bytes };
}

/** A short, plain report of what the entry holds, so a refused dossier says why. */
function describeProblem(outDir: string, err: Error): string {
  const lines = [`main.ts: no dossier.json written: ${err.message}`];
  const shotsDir = join(outDir, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir).sort()) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > caps.screenshots.max_bytes) lines.push(`  screenshots/${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
    }
  }
  const game = countGameFiles(join(outDir, 'game'));
  if (game.entries > caps.game_max_files) lines.push(`  game/ has ${game.entries} files and directories (max ${caps.game_max_files})`);
  if (game.bytes > caps.game_max_bytes) lines.push(`  game/ is ${game.bytes} bytes (max ${caps.game_max_bytes})`);
  return lines.join('\n');
}

copyTree(join(here, 'game'), join(out, 'game'));
copyTree(join(here, 'screenshots'), join(out, 'screenshots'));

// Fail loudly, before the dossier, when the entry is missing its page.
if (!existsSync(join(out, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html is missing — the entry has no page to play');
  process.exitCode = 1;
  process.exit(1);
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(describeProblem(out, err));
  process.exitCode = 1;
}
