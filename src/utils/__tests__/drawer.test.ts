import { isDrawerPathActive, pathSegments } from '@/utils/drawer';

describe('drawer link matching', () => {
  it('ignores route groups so tab paths match with or without them', () => {
    expect(pathSegments('/(tabs)/list')).toEqual(['list']);
    expect(isDrawerPathActive('/list', '/(tabs)/list')).toBe(true);
    expect(isDrawerPathActive('/(tabs)/home', '/(tabs)/home')).toBe(true);
  });

  it('keeps a tab root highlighted on its nested screens', () => {
    expect(isDrawerPathActive('/list/create', '/list', { tabRoot: true })).toBe(true);
    expect(isDrawerPathActive('/settings/categories', '/settings', { tabRoot: true })).toBe(true);
    expect(isDrawerPathActive('/list', '/home', { tabRoot: true })).toBe(false);
  });

  it('highlights shortcuts only on their exact screen', () => {
    expect(isDrawerPathActive('/list/create', '/list/create', { exact: true })).toBe(true);
    expect(
      isDrawerPathActive('/settings/categories', '/(tabs)/settings/categories', { exact: true }),
    ).toBe(true);
    expect(isDrawerPathActive('/list/create/item', '/list/create', { exact: true })).toBe(false);
    expect(isDrawerPathActive('/settings', '/(tabs)/settings/categories', { exact: true })).toBe(
      false,
    );
  });

  it('supports href objects and a root pathname', () => {
    expect(isDrawerPathActive('/', '/', { exact: true })).toBe(true);
    expect(
      isDrawerPathActive('/dues', { pathname: '/(tabs)/dues', params: {} }, { tabRoot: true }),
    ).toBe(true);
    expect(isDrawerPathActive('/privacy', '/privacy', { exact: true })).toBe(true);
    expect(isDrawerPathActive('/about', '/about', { exact: true })).toBe(true);
    expect(isDrawerPathActive('/contact', '/contact', { exact: true })).toBe(true);
  });
});
