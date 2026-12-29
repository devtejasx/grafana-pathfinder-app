import { BACKEND_GUIDE_SCHEME, backendGuideId, isBackendGuideUrl, toBackendGuideUrl } from './backend-guide';

it('keeps the scheme that stored URLs use', () => {
  expect(BACKEND_GUIDE_SCHEME).toBe('backend-guide:');
  expect(toBackendGuideUrl('my-guide')).toBe('backend-guide:my-guide');
});

it.each([
  ['backend-guide:my-guide', 'my-guide'],
  ['backend-guide:', ''],
  ['backend-guide: my%20guide ', ' my%20guide '],
  ['backend-guide:backend-guide:x', 'backend-guide:x'],
])('reads the id of %j without changing it', (url, id) => {
  expect(isBackendGuideUrl(url)).toBe(true);
  expect(backendGuideId(url)).toBe(id);
  expect(toBackendGuideUrl(id)).toBe(url);
});

it.each(['', 'bundled:my-guide', 'api:my-guide', 'https://grafana.com/docs/?doc=backend-guide:my-guide'])(
  'does not treat %j as a backend guide',
  (url) => {
    expect(isBackendGuideUrl(url)).toBe(false);
    expect(backendGuideId(url)).toBeUndefined();
  }
);
