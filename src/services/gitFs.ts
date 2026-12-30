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

export const createLocalGitFs = (files: File[], pathPrefix: string): VirtualFileSystem => {
  const fs: VirtualFileSystem = {
    promises: undefined as unknown as VirtualFileSystem,
    readFile: async (path, options) => {
      const targetPath = pathPrefix + path.replace(/^\//, '');
      const file = files.find((entry) => entry.webkitRelativePath === targetPath);
      if (!file) throw createNotFoundError();
      const data = new Uint8Array(await file.arrayBuffer());
      // isomorphic-git 은 refs 같은 텍스트 파일을 encoding 을 지정해 읽는다.
      const encoding = typeof options === 'string' ? options : options?.encoding;
      return encoding ? new TextDecoder(encoding).decode(data) : data;
    },
    stat: async (path) => {
      const targetPath = pathPrefix + path.replace(/^\//, '');
      const file = files.find((entry) => entry.webkitRelativePath === targetPath);
      if (file) return { mode: 0o100644, size: file.size, isDirectory: () => false, isFile: () => true };
      const prefix = targetPath.endsWith('/') ? targetPath : `${targetPath}/`;
      if (files.some((entry) => entry.webkitRelativePath.startsWith(prefix))) {
        return { mode: 0o40000, isDirectory: () => true, isFile: () => false };
      }
      throw createNotFoundError();
    },
    readdir: async (path) => {
      const targetPath = pathPrefix + path.replace(/^\//, '');
      const prefix = targetPath.endsWith('/') ? targetPath : `${targetPath}/`;
      const entries = new Set<string>();
      files.forEach((entry) => {
        if (entry.webkitRelativePath.startsWith(prefix)) {
          entries.add(entry.webkitRelativePath.substring(prefix.length).split('/')[0]);
        }
      });
      return Array.from(entries);
    },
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
