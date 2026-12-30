import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyzeSnapshot, CodeAnalyzer } from '@notation/core';
import { buildComparisonView, filterByDirectory, listDirectories } from '../src/features/view/buildView';
import { COLLAPSE_AT, MAX_WIDTH, MIN_WIDTH, resizeSidebar } from '../src/features/sidebar/sidebarSize';
import { nameFromFolder, nameFromUrl, nameFromZip } from '../src/services/projectName';
import { pickSelection } from '../src/features/repository/pickSelection';
import { readViewParams, writeViewParams } from '../src/services/viewParams';
import { getContentWidth, getIndexAt, getVisibleRange, getX, MIN_STEP } from '../src/features/timeline/timelineScale';

let analyzer;

beforeAll(async () => {
  analyzer = new CodeAnalyzer({
    locateWasm: (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url)),
  });
  await analyzer.init();
});

const snapshot = (files) =>
  analyzeSnapshot(analyzer, Object.entries(files).map(([path, content]) => ({ path, content })));

describe('비교 화면', () => {
  const files = {
    'src/Order.java': 'class Order { private String id; }',
    'src/Service.java': 'class Service { private Order order; }',
    'src/Other.java': 'class Other { private String name; }',
  };
  const changed = { ...files, 'src/Order.java': 'class Order { private long id; }', 'lib/Extra.java': 'class Extra {}' };

  it('바뀐 것과 연결된 것만 그리고, 상세에는 멤버를 모두 보여 준다', async () => {
    const view = buildComparisonView(await snapshot(files), await snapshot(changed));
    expect(view.diagram.map((c) => c.name).sort()).toEqual(['Extra', 'Order', 'Service']);
    expect(view.marks.get('Order')).toBe('changed');
    expect(view.changes.get('Order')).toHaveLength(1);
    expect(view.diagram.find((c) => c.name === 'Service').fields).toEqual([]);
    expect(view.classes.find((c) => c.name === 'Service').fields).toHaveLength(1);
  });

  it('전체 보기는 바뀌지 않은 클래스도 담는다', async () => {
    const view = buildComparisonView(await snapshot(files), await snapshot(changed), { showAll: true });
    expect(view.diagram.map((c) => c.name).sort()).toEqual(['Extra', 'Order', 'Other', 'Service']);
  });

  it('폴더 필터는 개수와 그림에 함께 적용한다', async () => {
    const view = buildComparisonView(await snapshot(files), await snapshot(changed), { directory: 'lib' });
    expect(view.comparison.added.map((c) => c.name)).toEqual(['Extra']);
    expect(view.comparison.changed).toEqual([]);
    expect(view.diagram.map((c) => c.name)).toEqual(['Extra']);
  });

  it('폴더 밖의 클래스를 가리키는 관계는 뺀다', async () => {
    const { classes } = await snapshot({
      'a/User.java': 'class User { private Item item; }',
      'b/Item.java': 'class Item {}',
    });
    expect(listDirectories(classes)).toEqual(['a', 'b']);
    const [user] = filterByDirectory(classes, 'a');
    expect(user.associations).toEqual([]);
    expect(filterByDirectory(classes, '')).toBe(classes);
  });
});

describe('볼 커밋', () => {
  const commits = [{ oid: 'ccc333' }, { oid: 'bbb222' }, { oid: 'aaa111' }];

  it('주소에 없거나 잘못된 커밋이면 최신 커밋을 본다', () => {
    expect(pickSelection(commits, 'ccc333')).toEqual(['ccc333']);
    expect(pickSelection(commits, 'ccc333', { commit: '', compare: '' })).toEqual(['ccc333']);
    expect(pickSelection(commits, 'ccc333', { commit: 'zzz' })).toEqual(['ccc333']);
  });

  it('짧은 ID 를 받고, 비교 대상은 앞에 둔다', () => {
    expect(pickSelection(commits, 'ccc333', { commit: 'bbb', compare: 'aaa' })).toEqual(['aaa111', 'bbb222']);
    expect(pickSelection(commits, 'ccc333', { commit: 'bbb', compare: 'bbb' })).toEqual(['bbb222']);
  });
});

describe('공유 주소', () => {
  const view = {
    repoUrl: 'https://github.com/o/r', branch: 'HEAD', directory: 'src', executors: ['a', 'b'],
    startCommit: '', endCommit: '', showCommitIds: true, commit: 'abc', compare: 'def',
  };

  it('쓴 값을 그대로 읽는다', () => {
    const written = writeViewParams('https://x.test/notation/?gitUrl=old&analysisType=gitHistory', view);
    expect(written).not.toContain('gitUrl');
    expect(written).not.toContain('analysisType');
    expect(readViewParams(written.slice(written.indexOf('?')))).toMatchObject({ ...view, largeTimeline: false });
  });

  it('예전 링크의 이름도 읽는다', () => {
    const read = readViewParams('?analysisType=gitHistory&gitUrl=https://github.com/o/r&authors=a&startCommit=1');
    expect(read).toMatchObject({ repoUrl: 'https://github.com/o/r', executors: ['a'], startCommit: '1', largeTimeline: true });
  });

  it('토큰이 든 URL 은 남기지 않는다', () => {
    expect(writeViewParams('https://x.test/', { ...view, repoUrl: 'https://user:pw@github.com/o/r' })).toBe('/');
  });
});

describe('타임라인 간격', () => {
  it('커밋이 적으면 너비를 채우고, 많으면 최소 간격으로 늘린다', () => {
    expect(getContentWidth(3, 500)).toBe(500);
    expect(getX(2, 3, 500)).toBe(500 - 16);
    expect(getContentWidth(1000, 500)).toBe(32 + 999 * MIN_STEP);
    expect(getIndexAt(getX(700, 1000, 500), 1000, 500)).toBe(700);
  });

  it('보이는 커밋만 그린다', () => {
    const [first, last] = getVisibleRange(6000, 1000, 500);
    expect(last - first).toBeLessThan(60);
    expect(getX(first, 1000, 500)).toBeLessThan(6000);
    expect(getX(last, 1000, 500)).toBeGreaterThan(6500);
    expect(getVisibleRange(0, 1, 500)).toEqual([0, 0]);
  });
});

describe('사이드바 너비', () => {
  it('정해진 범위 안에서 조절한다', () => {
    expect(resizeSidebar(300, 264)).toEqual({ expanded: true, width: 300 });
    expect(resizeSidebar(COLLAPSE_AT + 1, 264)).toEqual({ expanded: true, width: MIN_WIDTH });
    expect(resizeSidebar(900, 264)).toEqual({ expanded: true, width: MAX_WIDTH });
  });

  it('더 좁히면 접고, 펼쳤던 너비를 남긴다', () => {
    expect(resizeSidebar(COLLAPSE_AT - 1, 320)).toEqual({ expanded: false, width: 320 });
  });
});

describe('projectName', () => {
  it('URL, 폴더, ZIP 에서 프로젝트 이름을 뽑는다', () => {
    expect(nameFromUrl('https://github.com/owner/repo.git/')).toBe('repo');
    expect(nameFromFolder('parent/repo/')).toBe('repo');
    expect(nameFromFolder('')).toBe('');
    expect(nameFromZip('My.Project.ZIP')).toBe('My.Project');
  });
});
