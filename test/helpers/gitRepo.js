import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const createRepo = () => {
  const root = mkdtempSync(path.join(tmpdir(), 'notation-git-'));
  const git = (...args) => execFileSync(
    'git',
    ['-c', 'user.name=tester', '-c', 'user.email=tester@example.com', '-c', 'commit.gpgsign=false', ...args],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const write = (name, content) => {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), content);
  };
  const commit = (message) => {
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', message);
  };
  // 브라우저의 폴더 선택(webkitdirectory)이 넘겨주는 File 목록을 흉내 낸다.
  const pickFolder = (dir = root) => readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return pickFolder(full);
    return [{
      webkitRelativePath: `repo/${path.relative(root, full)}`,
      size: statSync(full).size,
      arrayBuffer: async () => new Uint8Array(readFileSync(full)).buffer,
    }];
  });

  git('init', '-q', '-b', 'main');
  return { root, git, write, commit, pickFolder, remove: () => rmSync(root, { recursive: true, force: true }) };
};
