import { router } from 'expo-router';

import { goBackTo, hrefStack } from '../navigation';

jest.mock('expo-router', () => ({
  router: { dismissTo: jest.fn(), navigate: jest.fn() },
}));

const dismissTo = router.dismissTo as jest.Mock;
const navigate = router.navigate as jest.Mock;

beforeEach(() => {
  dismissTo.mockClear();
  navigate.mockClear();
});

describe('hrefStack', () => {
  it('ignores group segments so a tab and its detail screens share a stack', () => {
    expect(hrefStack('/dues/form')).toBe('dues');
    expect(hrefStack('/(tabs)/dues')).toBe('dues');
    expect(hrefStack('/list/abc')).toBe('list');
    expect(hrefStack({ pathname: '/list/[id]', params: { id: 'abc' } })).toBe('list');
  });

  it('returns null when there is no route segment', () => {
    expect(hrefStack('/')).toBeNull();
    expect(hrefStack('/(tabs)')).toBeNull();
  });
});

describe('goBackTo', () => {
  it('pops the stack when the target belongs to the current stack', () => {
    goBackTo('/(tabs)/dues', { from: '/dues/form' });
    expect(dismissTo).toHaveBeenCalledWith('/(tabs)/dues');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('switches navigators from the root drawer screens, which cannot pop', () => {
    goBackTo('/(tabs)/settings', { from: '/about' });
    expect(navigate).toHaveBeenCalledWith('/(tabs)/settings');
    expect(dismissTo).not.toHaveBeenCalled();
  });

  it('switches navigators when the target lives in another tab stack', () => {
    goBackTo({ pathname: '/list/add-item', params: { listId: 'abc' } }, { from: '/product/create' });
    expect(navigate).toHaveBeenCalledWith({ pathname: '/list/add-item', params: { listId: 'abc' } });
    expect(dismissTo).not.toHaveBeenCalled();
  });

  it('keeps the previous pop behaviour when the caller does not pass the current route', () => {
    goBackTo('/(tabs)/savings');
    expect(dismissTo).toHaveBeenCalledWith('/(tabs)/savings');
    expect(navigate).not.toHaveBeenCalled();
  });
});
