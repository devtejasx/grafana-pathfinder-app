/** Marks a guide that is stored in the organization's own Grafana, as in `backend-guide:<id>`. */
export const BACKEND_GUIDE_SCHEME = 'backend-guide:';

export function isBackendGuideUrl(url: string): boolean {
  return url.startsWith(BACKEND_GUIDE_SCHEME);
}

export function toBackendGuideUrl(id: string): string {
  return `${BACKEND_GUIDE_SCHEME}${id}`;
}

/**
 * The id exactly as it is in the URL: not decoded or trimmed, and `''` when there is none.
 * `undefined` for a URL of any other kind.
 */
export function backendGuideId(url: string): string | undefined {
  return isBackendGuideUrl(url) ? url.slice(BACKEND_GUIDE_SCHEME.length) : undefined;
}
