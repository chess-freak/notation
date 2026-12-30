import { describe, expect, it, vi } from 'vitest';
import git from 'isomorphic-git';
import { GitHistoryAnalyzer } from '../src/services/GitHistoryAnalyzer';
import { ProjectExtractor } from '../src/services/ProjectExtractor';
import { hasCredentials, isQueryableRepoUrl, scrubStoredCredentials } from '../src/services/repoUrl';

const secrets = [
  'https://ghp_abcdefghij1234567890@github.com/o/r.git',
  'https://user:password@github.com/o/r.git',
  'https://oauth2:glpat-abcdefghij1234@gitlab.com/o/r.git',
  'user:password@github.com/o/r.git',
  'https://github.com/o/r.git?access_token=abc',
  // 입력 중이라 아직 @ 가 없는 토큰
  'https://ghp_abcdefghij1234567890',
];
const safe = [
  '', 'https://github.com/o/r.git', 'https://github.com/o/@scope', 'git@github.com:o/r.git',
];

describe('저장소 URL 의 인증 정보', () => {
  it.each(secrets)('찾아낸다: %s', (url) => expect(hasCredentials(url)).toBe(true));
  it.each(safe)('일반 URL 은 통과시킨다: %s', (url) => expect(hasCredentials(url)).toBe(false));

  it('브랜치 조회는 완성된 URL 에만 한다', () => {
    expect(isQueryableRepoUrl('https://github.com/o/r')).toBe(true);
    for (const partial of ['h', 'https://git', 'https://user:passw', 'https://github.com/', ...secrets]) {
      expect(isQueryableRepoUrl(partial), partial).toBe(false);
    }
  });

  it('토큰이 든 URL 로는 네트워크 요청을 보내지 않는다', async () => {
    const clone = vi.spyOn(git, 'clone');
    const list = vi.spyOn(git, 'listServerRefs');
    const url = secrets[0];
    await expect(new ProjectExtractor().fromRemoteGit(url, {})).rejects.toThrow('인증 정보');
    await expect(GitHistoryAnalyzer.analyzeRemoteRepo(url, {})).rejects.toThrow('인증 정보');
    await expect(GitHistoryAnalyzer.listRemoteBranches(url)).rejects.toThrow('인증 정보');
    expect(clone).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
  });

  it('주소창과 저장소에 남은 토큰을 지운다', () => {
    const stored = new Map([
      [`git-history-v2|${secrets[0]}|HEAD`, '{}'], ['git-history-v2|https://github.com/o/r|HEAD', '{}'], ['notation-theme', 'dark'],
    ]);
    const replaceState = vi.fn();
    scrubStoredCredentials({
      location: { href: `https://x.test/notation/?gitUrl=${encodeURIComponent(secrets[1])}&analysisType=gitHistory` },
      history: { replaceState },
      localStorage: {
        get length() { return stored.size; },
        key: (i) => [...stored.keys()][i],
        removeItem: (k) => stored.delete(k),
      },
    });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/notation/?analysisType=gitHistory');
    expect([...stored.keys()]).toEqual(['git-history-v2|https://github.com/o/r|HEAD', 'notation-theme']);
  });
});
