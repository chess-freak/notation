// 브라우저 안에서 isomorphic-git 에 넘기는 가상 파일 시스템

interface FileStat {
  mode: number;
  size?: number;
  mtimeMs?: number;
  isDirectory(): boolean;
  isFile(): boolean;
}

export interface VirtualFileSystem {
  promises: VirtualFileSystem;
  readFile(path: string, options?: string | { encoding?: string }): Promise<Uint8Array | string>;
  stat(path: string): Promise<FileStat>;
  lstat(path: string): Promise<FileStat>;
  readdir(path: string): Promise<string[]>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  mkdir(path: string): Promise<void>;
  rmdir(path: string): Promise<void>;
  unlink(path: string): Promise<void>;
  readlink(path: string): Promise<never>;
  symlink(path: string): Promise<never>;
}

export const createNotFoundError = (): Error & { code: string } => {
  const err = new Error('ENOENT') as Error & { code: string };
  err.code = 'ENOENT';
  return err;
};

/** 폴더 선택으로 받은 파일 목록을 경로로 바로 찾을 수 있게 정리한다. */
const indexFiles = (files: File[], pathPrefix: string) => {
  const byPath = new Map<string, File>();
  const folders = new Map<string, Set<string>>();
  files.forEach((file) => {
    if (!file.webkitRelativePath.startsWith(pathPrefix)) return;
    const relative = file.webkitRelativePath.substring(pathPrefix.length);
    byPath.set(relative, file);

    let folder = '';
    relative.split('/').forEach((name) => {
      if (!folders.has(folder)) folders.set(folder, new Set());
      folders.get(folder)!.add(name);
      folder = folder ? `${folder}/${name}` : name;
    });
  });
  return { byPath, folders };
};

export const createLocalGitFs = (files: File[], pathPrefix: string): VirtualFileSystem => {
  // Git 은 파일을 수없이 찾으므로 매번 목록 전체를 훑지 않는다.
  const { byPath, folders } = indexFiles(files, pathPrefix);
  const toKey = (path: string) => path.replace(/^\/+|\/+$/g, '');

  const fs: VirtualFileSystem = {
    promises: undefined as unknown as VirtualFileSystem,
    readFile: async (path, options) => {
      const file = byPath.get(toKey(path));
      if (!file) throw createNotFoundError();
      const data = new Uint8Array(await file.arrayBuffer());
      // isomorphic-git 은 refs 같은 텍스트 파일을 encoding 을 지정해 읽는다.
      const encoding = typeof options === 'string' ? options : options?.encoding;
      return encoding ? new TextDecoder(encoding).decode(data) : data;
    },
    stat: async (path) => {
      const key = toKey(path);
      const file = byPath.get(key);
      if (file) return { mode: 0o100644, size: file.size, isDirectory: () => false, isFile: () => true };
      if (folders.has(key)) return { mode: 0o40000, isDirectory: () => true, isFile: () => false };
      throw createNotFoundError();
    },
    readdir: async (path) => Array.from(folders.get(toKey(path)) ?? []),
    lstat: async (path) => fs.stat(path),
    writeFile: async () => {},
    mkdir: async () => {},
    rmdir: async () => {},
    unlink: async () => {},
    readlink: async () => { throw new Error('Not implemented'); },
    symlink: async () => { throw new Error('Not implemented'); },
  };
  fs.promises = fs;
  return fs;
};

/** 복제한 저장소를 담아 두는 메모리 파일 시스템 */
export const createMemoryFs = (): VirtualFileSystem => {
  const files = new Map<string, Uint8Array>();
  const folders = new Set<string>();
  const isFolder = (path: string) => {
    if (folders.has(path)) return true;
    const prefix = path.endsWith('/') ? path : `${path}/`;
    return [...files.keys()].some((key) => key.startsWith(prefix));
  };

  const fs: VirtualFileSystem = {
    promises: undefined as unknown as VirtualFileSystem,
    // isomorphic-git 은 refs 같은 텍스트를 문자열로 쓰기도 한다.
    writeFile: async (path, data: Uint8Array | string) => {
      files.set(path, typeof data === 'string' ? new TextEncoder().encode(data) : data);
    },
    readFile: async (path, options) => {
      const data = files.get(path);
      if (!data) throw createNotFoundError();
      const encoding = typeof options === 'string' ? options : options?.encoding;
      return encoding ? new TextDecoder(encoding).decode(data) : data;
    },
    mkdir: async (path) => { folders.add(path); },
    rmdir: async () => {},
    unlink: async (path) => { files.delete(path); },
    readdir: async (path) => {
      const prefix = path.endsWith('/') ? path : `${path}/`;
      const entries = new Set<string>();
      for (const key of [...files.keys(), ...folders]) {
        if (key !== path && key.startsWith(prefix)) entries.add(key.substring(prefix.length).split('/')[0]);
      }
      return [...entries];
    },
    stat: async (path) => {
      const data = files.get(path);
      if (data) return { mode: 0o100644, size: data.length, mtimeMs: Date.now(), isDirectory: () => false, isFile: () => true };
      if (isFolder(path)) return { mode: 0o40000, size: 0, mtimeMs: Date.now(), isDirectory: () => true, isFile: () => false };
      throw createNotFoundError();
    },
    lstat: async (path) => fs.stat(path),
    readlink: async () => { throw new Error('Not implemented'); },
    symlink: async () => { throw new Error('Not implemented'); },
  };
  fs.promises = fs;
  return fs;
};
