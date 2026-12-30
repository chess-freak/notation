import ELK from 'elkjs/lib/elk-api.js';
import workerUrl from 'elkjs/lib/elk-worker.min.js?url';

let elk;

/** 큰 다이어그램을 배치하는 동안 화면이 멈추지 않도록 웹 워커에서 실행한다. */
export const getElk = () => {
  elk ??= new ELK({ workerUrl });
  return elk;
};
