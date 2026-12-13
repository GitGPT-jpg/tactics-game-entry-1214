// Lanternfall Tactics — make.fun entry point.
// Copies game/ and screenshots/ (beside this file) into $MAKEFUN_OUTPUT_DIR
// (default /output) and writes dossier.json there. Writes nowhere else.
import { cpSync, mkdirSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Fail early with a clear message if the entry is incomplete, rather than
// letting the dossier builder report a missing tree in its own terms.
for (const required of ['game/index.html', 'game/src/game.js', 'screenshots']) {
  if (!existsSync(join(here, required))) throw new Error(`entry is missing ${required}`);
}
const shotFiles = readdirSync(join(here, 'screenshots')).filter(f => /\.(jpe?g|png)$/i.test(f)).sort();
if (shotFiles.length < 3 || shotFiles.length > 4) {
  throw new Error(`screenshots/ must hold 3 or 4 images, found ${shotFiles.length}: ${shotFiles.join(', ')}`);
}
for (const f of shotFiles) {
  const size = statSync(join(here, 'screenshots', f)).size;
  if (size > 262144) throw new Error(`screenshots/${f} is ${size} bytes, over the 262144 cap`);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

function treeBytes(dir: string): { files: number; bytes: number } {
  let files = 0, bytes = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name), st = statSync(p);
    if (st.isDirectory()) { const sub = treeBytes(p); files += sub.files; bytes += sub.bytes; }
    else { files++; bytes += st.size; }
  }
  return { files, bytes };
}
const game = treeBytes(join(out, 'game'));
const kb = (n: number) => `${(n / 1024).toFixed(1)} KiB`;
const shotLines = shotFiles.map(f => `${f} (${kb(statSync(join(out, 'screenshots', f)).size)})`);
const parsed = JSON.parse(new TextDecoder().decode(dossier)) as { text?: string; images?: unknown[] };
console.log('🏮 Lanternfall Tactics — entry packaged');
console.log(`  output:      ${out}`);
console.log(`  game:        ${game.files} files, ${kb(game.bytes)} (cap 48 MiB)`);
console.log(`  screenshots: ${shotLines.join(', ')}`);
console.log(`  dossier:     ${kb(dossier.length)}, ${parsed.images?.length ?? 0} images, ` +
  `${parsed.text ? kb(new TextEncoder().encode(parsed.text).length) : '?'} of source text (cap 160 KiB)`);
console.log('  campaign:    3 missions · 5 lantern-bearers · terrain, abilities, boons, enemy AI');
