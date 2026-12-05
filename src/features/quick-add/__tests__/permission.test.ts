import { permissionStateFromResponse, webPermissionState } from '../permission';

describe('permissionStateFromResponse', () => {
  it('treats a granted response as granted regardless of canAskAgain', () => {
    expect(permissionStateFromResponse({ granted: true, canAskAgain: true })).toBe('granted');
    expect(permissionStateFromResponse({ granted: true, canAskAgain: false })).toBe('granted');
  });

  it('keeps a denial requestable while the OS still allows prompts', () => {
    expect(permissionStateFromResponse({ granted: false, canAskAgain: true })).toBe('denied');
  });

  it('reports a permanent denial as blocked', () => {
    expect(permissionStateFromResponse({ granted: false, canAskAgain: false })).toBe('blocked');
  });

  it('falls back to unknown when no response is available', () => {
    expect(permissionStateFromResponse(null)).toBe('unknown');
    expect(permissionStateFromResponse(undefined)).toBe('unknown');
  });
});

describe('webPermissionState', () => {
  it('maps browser permission states to the UI states', () => {
    expect(webPermissionState('granted')).toBe('granted');
    expect(webPermissionState('denied')).toBe('blocked');
    expect(webPermissionState('prompt')).toBe('unknown');
    expect(webPermissionState('unknown')).toBe('unknown');
  });
});
