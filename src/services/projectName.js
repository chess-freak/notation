/** 원격 저장소 URL 의 마지막 이름 */
export const nameFromUrl = (url) => url.replace(/\/+$/, '').replace(/\.git$/, '').split('/').pop() ?? '';

/** `.git` 을 담은 폴더의 이름. `prefix` 는 `.git/` 앞의 상대 경로다. */
export const nameFromFolder = (prefix) => prefix.split('/').filter(Boolean).pop() ?? '';

/** 고른 폴더에서 `.git` 을 담은 폴더의 이름. 저장소를 다 읽기 전에도 알 수 있다. */
export const nameFromFiles = (files) => {
  const path = [...files].find((file) => file.webkitRelativePath.includes('.git/'))?.webkitRelativePath ?? '';
  return nameFromFolder(path.split('.git/')[0]);
};

export const nameFromZip = (fileName) => fileName.replace(/\.zip$/i, '');
