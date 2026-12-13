import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const full = process.argv.includes('--full');
const executable = process.platform === 'win32' ? 'graphify.exe' : 'graphify';

function run(args) {
  const result = spawnSync(executable, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PYTHONUTF8: '1' },
  });
  if (result.error) {
    console.error(`Cannot run Graphify: ${result.error.message}`);
    console.error('Install the CLI with: uv tool install graphifyy');
  }
  if (result.error || result.status !== 0) process.exit(result.status || 1);
}

// Deterministic local extraction. Never dispatch docs/media to an LLM backend.
// Graphify 0.9.50 can keep the manifest gate even with --force --code-only.
// Dropping only its generated manifest ensures --full actually rechecks all inputs.
if (full) rmSync(new URL('../graphify-out/manifest.json', import.meta.url), { force: true });
run(['extract', '.', '--code-only', '--no-cluster', '--max-workers', '4', ...(full ? ['--force'] : [])]);
// Disable automatic LLM community naming as well as semantic extraction.
run(['cluster-only', '.', '--no-label']);
console.log('Graph ready: graphify-out/graph.html');
console.log('Query example: graphify query "submitLead" --budget 800');
