import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const workflow = readFileSync(new URL('../.github/workflows/backup.yml', import.meta.url), 'utf8');
const scriptBlock = workflow.match(/- name: Commit backup to the backups branch\s+run: \|\n([\s\S]+)$/)?.[1];
assert(scriptBlock, 'backup commit script should exist');
const script = scriptBlock.split('\n').map(line => line.startsWith('          ') ? line.slice(10) : line).join('\n');

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

test('consecutive backup runs preserve existing branch history', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'buildtrack-backup-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const remote = join(root, 'remote.git');
  const seed = join(root, 'seed');
  git(root, ['init', '--bare', remote]);
  git(root, ['init', seed]);
  git(seed, ['config', 'user.name', 'Backup Test']);
  git(seed, ['config', 'user.email', 'backup-test@example.invalid']);
  writeFileSync(join(seed, 'README.md'), 'seed\n');
  git(seed, ['add', 'README.md']);
  git(seed, ['commit', '-m', 'Seed main']);
  git(seed, ['branch', '-M', 'main']);
  git(seed, ['remote', 'add', 'origin', remote]);
  git(seed, ['push', 'origin', 'main']);
  git(root, ['--git-dir', remote, 'symbolic-ref', 'HEAD', 'refs/heads/main']);

  function runBackup(contents: string, name: string) {
    const workspace = join(root, name);
    git(root, ['clone', remote, workspace]);
    writeFileSync(join(workspace, 'backup.xlsx'), contents);
    execFileSync('/bin/bash', ['-euo', 'pipefail', '-c', script], {
      cwd: workspace,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return git(root, ['--git-dir', remote, 'rev-parse', 'backups']);
  }

  const first = runBackup('first backup', 'first');
  const second = runBackup('second backup', 'second');
  assert.equal(git(root, ['--git-dir', remote, 'rev-list', '--count', second]), '2');
  assert.equal(git(root, ['--git-dir', remote, 'rev-parse', `${second}^`]), first);
});

test('backup workflow does not force-push over existing backups', () => {
  assert.doesNotMatch(workflow, /git push[^\n]*--force/);
});
