// PR 에 댓글 하나를 만들고, 이후에는 그 댓글을 고친다.

/** 마크다운에서 보이지 않는 표식. 다음 실행에서 이 Action 의 댓글을 찾는 데 쓴다. */
export const MARKER = '<!-- notation-structure -->';
export const MAX_COMMENT_LENGTH = 65536;

export interface CommentTarget {
  apiUrl: string;
  repository: string;
  pullNumber: number;
  token: string;
}

interface Comment {
  id: number;
  body?: string;
  user?: { type?: string };
}

export class GitHubError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(`GitHub API ${status}: ${message}`);
    this.status = status;
  }
}

const request = async <T>(target: CommentTarget, method: string, path: string, body?: string): Promise<T> => {
  const response = await fetch(`${target.apiUrl}/repos/${target.repository}${path}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${target.token}`,
      'user-agent': 'notation-action',
    },
    body: body === undefined ? undefined : JSON.stringify({ body }),
  });
  if (!response.ok) throw new GitHubError(response.status, (await response.text()).slice(0, 300));
  return response.json() as Promise<T>;
};

/**
 * 누구나 표식을 적은 댓글을 쓸 수 있고 토큰은 남의 댓글도 고칠 수 있으므로,
 * 봇이 쓴 댓글만 이 Action 의 것으로 본다.
 */
const findComment = async (target: CommentTarget): Promise<Comment | undefined> => {
  for (let page = 1; ; page += 1) {
    const comments = await request<Comment[]>(
      target, 'GET', `/issues/${target.pullNumber}/comments?per_page=100&page=${page}`);
    const found = comments.find((c) => c.user?.type === 'Bot' && c.body?.startsWith(MARKER));
    if (found || comments.length < 100) return found;
  }
};

/** 구조 변화가 없으면 새로 달지 않고, 이미 단 댓글만 고친다. */
export const upsertComment = async (
  target: CommentTarget,
  body: string,
  { hasChanges }: { hasChanges: boolean },
): Promise<'created' | 'updated' | 'skipped'> => {
  const existing = await findComment(target);
  if (existing) {
    await request(target, 'PATCH', `/issues/comments/${existing.id}`, body);
    return 'updated';
  }
  if (!hasChanges) return 'skipped';
  await request(target, 'POST', `/issues/${target.pullNumber}/comments`, body);
  return 'created';
};
