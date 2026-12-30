// Action 의 `paths`·`exclude` 입력. 웹의 비교 화면도 같은 규칙으로 골라야 결과가 같다.
import picomatch from 'picomatch/posix.js';

export interface PathPatterns {
  /** 비어 있으면 전체 */
  paths: string[];
  exclude: string[];
}

export const createPathFilter = ({ paths, exclude }: PathPatterns) => {
  const compile = (patterns: string[]) => patterns.map((pattern) => picomatch(pattern));
  const included = compile(paths);
  const excluded = compile(exclude);
  return (path: string): boolean =>
    (included.length === 0 || included.some((matches) => matches(path))) && !excluded.some((matches) => matches(path));
};
