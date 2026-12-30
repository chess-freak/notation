import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyzeSnapshot, CodeAnalyzer, createPathFilter } from '@notation/core';
import { buildComparisonView, filterByDirectory, listDirectories } from '../src/features/view/buildView';
import { COLLAPSE_AT, MAX_WIDTH, MIN_WIDTH, resizeSidebar } from '../src/features/sidebar/sidebarSize';
import { nameFromFiles, nameFromFolder, nameFromUrl, nameFromZip } from '../src/services/projectName';
import { findMatches, splitByQuery } from '../src/features/analysis-result/source/findMatches';
import { highlightLines, markSegments } from '../src/features/analysis-result/source/highlight';
import { pickSlots, toSelection } from '../src/features/repository/pickSelection';
import { readViewParams, writeViewParams } from '../src/services/viewParams';
import { EDGE, getIndexAt, getLabelEvery, getStep, getX, LABEL_STEP } from '../src/features/timeline/timelineScale';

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

  it('전체 보기는 바뀌지 않은 클래스도 멤버까지 담는다', async () => {
    const view = buildComparisonView(await snapshot(files), await snapshot(changed), { showAll: true });
    expect(view.diagram.map((c) => c.name).sort()).toEqual(['Extra', 'Order', 'Other', 'Service']);
    expect(view.diagram.find((c) => c.name === 'Service').fields).toHaveLength(1);
  });

  it('예측 클래스는 새로 쓴 것, 뺀 것, 구현된 것을 구별한다', async () => {
    const view = buildComparisonView(
      await snapshot({ 'a/A.java': 'class A extends Base {}', 'a/B.java': 'class B extends Old {}', 'a/C.java': 'class C extends Later {}' }),
      await snapshot({ 'a/A.java': 'class A extends Base {}', 'a/B.java': 'class B extends Fresh {}', 'a/C.java': 'class C extends Later {}', 'a/Later.java': 'class Later {}' }),
    );
    expect(view.marks.get('Fresh')).toBe('added');
    expect(view.marks.get('Old')).toBe('removed');
    expect(view.marks.has('Base')).toBe(false);
    expect(view.marks.has('Later')).toBe(true);
    expect(view.diagram.find((c) => c.name === 'Later').note).toBe('예측→구현');
    expect(view.diagram.find((c) => c.name === 'B').parents.sort()).toEqual(['Fresh', 'Old']);
  });

  it('구현을 지우고도 계속 쓰면 상자 하나에 구현→예측으로 표시한다', async () => {
    const user = 'class A extends X {}';
    const view = buildComparisonView(
      await snapshot({ 'a/A.java': user, 'a/X.java': 'class X { private int n; }' }),
      await snapshot({ 'a/A.java': user }),
    );
    expect(view.diagram.map((c) => c.name).sort()).toEqual(['A', 'X']);
    expect(view.marks.get('X')).toBe('lost');
    expect(view.diagram.find((c) => c.name === 'X').note).toBe('구현→예측');
    expect(view.diagram.find((c) => c.name === 'A').parents).toEqual(['X']);
  });

  it('파일만 옮긴 클래스는 상자 하나로 그린다', async () => {
    const view = buildComparisonView(
      await snapshot({ 'a/Item.java': 'class Item {}' }),
      await snapshot({ 'b/Item.java': 'class Item {}' }),
    );
    expect(view.diagram.map((c) => c.name)).toEqual(['Item']);
    expect(view.marks.get('Item')).toBe('previous');
    expect(view.comparison.moved).toHaveLength(1);
    expect(view.comparison.added).toEqual([]);
  });

  it('옮기면서 고친 클래스도 옛 멤버가 절반 이상이면 묶고, 아니면 따로 둔다', async () => {
    const before = await snapshot({ 'a/Item.java': 'class Item { int id; int size; }' });
    const edited = buildComparisonView(before, await snapshot({ 'b/Item.java': 'class Item { int id; int a; int b; int c; }' }));
    expect(edited.diagram.map((c) => c.name)).toEqual(['Item']);
    expect(edited.marks.get('Item')).toBe('previous');
    expect(edited.diagram[0].note).toBe('수정');
    expect(edited.changes.get('Item').length).toBeGreaterThan(0);

    const other = buildComparisonView(before, await snapshot({ 'b/Item.java': 'class Item { String label; }' }));
    expect(other.comparison.moved).toEqual([]);
    expect(other.diagram).toHaveLength(2);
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

describe('커밋 검색 칸', () => {
  const commits = [{ oid: 'ccc3' }, { oid: 'bbb2' }, { oid: 'aaa1' }];

  it('주소의 값으로 칸을 채운다', () => {
    expect(pickSlots(commits, 'ccc3', {})).toEqual(['', '']);
    expect(pickSlots(commits, 'ccc3', { commit: 'ccc3' })).toEqual(['', '']);
    expect(pickSlots(commits, 'ccc3', { commit: 'bbb' })).toEqual(['bbb2', '']);
    expect(pickSlots(commits, 'ccc3', { compare: 'aaa' })).toEqual(['', 'aaa1']);
    expect(pickSlots(commits, 'ccc3', { commit: 'bbb', compare: 'aaa' })).toEqual(['aaa1', 'bbb2']);
    expect(pickSlots(commits, 'ccc3', { commit: 'zzz', compare: 'zzz' })).toEqual(['', '']);
  });

  it('첫째 칸은 비면 최신이고, 둘째를 채우면 오래된 쪽을 기준으로 비교한다', () => {
    expect(toSelection(['', ''], commits, 'ccc3')).toEqual(['ccc3']);
    expect(toSelection(['', 'bbb2'], commits, 'ccc3')).toEqual(['bbb2', 'ccc3']);
    expect(toSelection(['bbb2', ''], commits, 'ccc3')).toEqual(['bbb2']);
    expect(toSelection(['ccc3', 'aaa1'], commits, 'ccc3')).toEqual(['aaa1', 'ccc3']);
    expect(toSelection(['bbb2', 'bbb2'], commits, 'ccc3')).toEqual(['bbb2']);
    expect(toSelection(['', ''], [], undefined)).toEqual([]);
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

describe('소스에서 찾기', () => {
  it('대소문자 없이 줄을 찾고, 일치한 부분을 나눈다', () => {
    expect(findMatches(['class A {', '  a(): void', '}'], 'A')).toEqual([0, 1]);
    expect(findMatches(['x'], '')).toEqual([]);
    expect(splitByQuery('a(b) A(B)', 'a(')).toEqual(['', 'a(', 'b) ', 'A(', 'B)']);
  });
});

describe('구문 강조', () => {
  const text = (line) => line.map((s) => s.text).join('');

  it('여러 줄에 걸친 조각도 줄마다 색을 유지한다', () => {
    const lines = highlightLines('/* a\r\n b */\nconst x = 1;', 'js');
    expect(lines.map(text)).toEqual(['/* a', ' b */', 'const x = 1;']);
    expect(lines[1][0].className).toContain('hljs-comment');
    expect(lines[2][0]).toMatchObject({ text: 'const', className: 'hljs-keyword' });
  });

  it('모르는 확장자는 그대로 보여 주고, 찾은 글자는 조각을 넘어 표시한다', () => {
    expect(highlightLines('a b', 'txt')).toEqual([[{ text: 'a b', className: '' }]]);
    const marked = markSegments([{ text: 'con', className: 'k' }, { text: 'st x', className: '' }], 'nst');
    expect(marked.filter((s) => s.marked).map((s) => s.text)).toEqual(['n', 'st']);
    expect(text(marked)).toBe('const x');
  });
});

describe('경로 필터', () => {
  it('Action 과 같은 glob 으로 고른다', () => {
    const selected = createPathFilter({ paths: ['src/**'], exclude: ['**/*.test.js'] });
    expect(['src/a.js', 'src/b/c.js', 'src/a.test.js', 'lib/a.js'].filter(selected)).toEqual(['src/a.js', 'src/b/c.js']);
    expect(createPathFilter({ paths: [], exclude: [] })('lib/a.js')).toBe(true);
  });

  it('주소에 남겨 다시 연다', () => {
    const written = writeViewParams('https://x.test/', {
      repoUrl: 'https://github.com/o/r', branch: 'HEAD', directory: '', executors: [], startCommit: '', endCommit: '',
      showCommitIds: true, commit: '', compare: '', paths: [], exclude: ['test/**', 'docs/**'],
    });
    expect(readViewParams(written.slice(written.indexOf('?'))).exclude).toEqual(['test/**', 'docs/**']);
  });
});

describe('타임라인 간격', () => {
  it('커밋이 많아도 폭 안에 모두 놓는다', () => {
    expect(getX(2, 3, 500)).toBe(500 - EDGE);
    expect(getX(999, 1000, 500)).toBeCloseTo(500 - EDGE);
    expect(getIndexAt(getX(700, 1000, 500), 1000, 500)).toBe(700);
  });

  it('커밋 Id 는 겹치지 않는 간격으로만 적는다', () => {
    expect(getLabelEvery(10, 500)).toBe(1);
    expect(getLabelEvery(1000, 500) * getStep(1000, 500)).toBeGreaterThanOrEqual(LABEL_STEP);
    expect(getLabelEvery(1, 500)).toBe(1);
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
    expect(nameFromFiles([{ webkitRelativePath: 'work/repo/a.js' }, { webkitRelativePath: 'work/repo/.git/HEAD' }])).toBe('repo');
  });
});
