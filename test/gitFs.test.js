import { describe, expect, it } from 'vitest';
import { createLocalGitFs } from '../src/services/gitFs';

const file = (webkitRelativePath, content = '') => ({
  webkitRelativePath,
  size: content.length,
  arrayBuffer: async () => new TextEncoder().encode(content).buffer,
});

describe.each(['repo/', ''])('가상 파일 시스템 (접두사 "%s")', (prefix) => {
  const fs = createLocalGitFs(
    [file(`${prefix}.git/HEAD`, 'ref'), file(`${prefix}.git/refs/heads/main`), file(`${prefix}.git/refs/tags/v1`)],
    prefix,
  );

  it('파일과 폴더를 찾는다', async () => {
    expect(await fs.readFile('/.git/HEAD', 'utf8')).toBe('ref');
    expect((await fs.stat('/.git/HEAD')).isFile()).toBe(true);
    expect((await fs.stat('/.git/refs')).isDirectory()).toBe(true);
    expect((await fs.stat('/.git/refs/')).isDirectory()).toBe(true);
    expect((await fs.stat('/')).isDirectory()).toBe(true);
    expect((await fs.readdir('/.git/refs')).sort()).toEqual(['heads', 'tags']);
    expect(await fs.readdir('/')).toEqual(['.git']);
    expect(await fs.readdir('/none')).toEqual([]);
  });

  it('없는 경로는 ENOENT 다', async () => {
    await expect(fs.stat('/.git/ref')).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(fs.readFile('/.git/refs')).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
