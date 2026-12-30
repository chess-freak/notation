/** 원격 저장소 URL 의 마지막 이름 */
export const nameFromUrl = (url) => url.replace(/\/+$/, '').replace(/\.git$/, '').split('/').pop() ?? '';

/** `.git` 을 담은 폴더의 이름. `prefix` 는 `.git/` 앞의 상대 경로다. */
export const nameFromFolder = (prefix) => prefix.split('/').filter(Boolean).pop() ?? '';

export const nameFromZip = (fileName) => fileName.replace(/\.zip$/i, '');
