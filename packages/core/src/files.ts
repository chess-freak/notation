// 어떤 파일을 분석할지 정하는 규칙

const IGNORED_FOLDERS = [
  'node_modules', 'dist', 'build', 'out', 'target', 'bin', 'obj',
  '.git', '.svn', '.vscode', '.idea', '__MACOSX', '.DS_Store',
];
const SUPPORTED_EXTENSIONS = ['js', 'jsx', 'ts', 'tsx', 'java', 'py', 'cpp', 'h', 'hpp', 'cs'];

export const MAX_FILE_SIZE = 512 * 1024;

export const getExtension = (path: string): string => path.split('.').pop()?.toLowerCase() ?? '';

export const isSupportedPath = (path: string): boolean => SUPPORTED_EXTENSIONS.includes(getExtension(path));

export const isIgnoredPath = (path: string): boolean =>
  path.split('/').some((part) => IGNORED_FOLDERS.includes(part) || (part.startsWith('.') && part.length > 1));
