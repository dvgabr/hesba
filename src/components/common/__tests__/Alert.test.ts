import { showAlert, type DialogHost } from '@/components/common/Alert';

function fakeHost(confirmAnswer: boolean) {
  const calls: string[] = [];
  const host: DialogHost = {
    alert: (message) => {
      calls.push(`alert:${message}`);
    },
    confirm: (message) => {
      calls.push(`confirm:${message}`);
      return confirmAnswer;
    },
  };
  return { host, calls };
}

describe('showAlert (web dialogs)', () => {
  it('acknowledges a one-button message and runs its handler', () => {
    const { host, calls } = fakeHost(true);
    const pressed = jest.fn();

    showAlert('Saved', 'Your list was saved.', [{ text: 'OK', onPress: pressed }], host);

    expect(calls).toEqual(['alert:Saved\n\nYour list was saved.']);
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('runs the action when the reader confirms', () => {
    const { host } = fakeHost(true);
    const remove = jest.fn();
    const cancel = jest.fn();

    showAlert('Delete list', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel', onPress: cancel },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ], host);

    expect(remove).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('runs the cancel handler when the reader dismisses', () => {
    const { host } = fakeHost(false);
    const remove = jest.fn();
    const cancel = jest.fn();

    showAlert('Delete list', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel', onPress: cancel },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ], host);

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });

  it('names the action and the cancel in the prompt', () => {
    const { host, calls } = fakeHost(true);

    showAlert('Restore backup', 'Everything on this device is replaced.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', onPress: jest.fn() },
    ], host);

    expect(calls[0]).toContain('Restore / Cancel');
    expect(calls[0]).toContain('Everything on this device is replaced.');
  });

  it('treats a message with no buttons as a plain acknowledgement', () => {
    const { host, calls } = fakeHost(true);

    showAlert('Heads up', undefined, undefined, host);

    expect(calls).toEqual(['alert:Heads up']);
  });
});
