import { describe, expect, it } from 'vitest';
import { findRenames } from '../src/services/renames';

const file = (path, text, oid = path + text) => ({ path, text, oid });
const body = 'a\nb\nc\nd\n';

describe('findRenames', () => {
  it('내용이 절반 이상 같은 삭제와 추가를 짝짓고, 닮은 것이 같으면 파일 이름을 따른다', () => {
    const renames = findRenames(
      [file('src/a.js', body, 'x'), file('src/b.js', 'one\ntwo\n')],
      [file('lib/c.js', body, 'x'), file('lib/a.js', body, 'x'), file('lib/b.js', 'one\nthree\nfour\n')],
    );
    expect(renames.map(({ from, to }) => [from.path, to.path])).toEqual([['src/a.js', 'lib/a.js']]);
  });
});
