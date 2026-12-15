import { Alert as NativeAlert, Platform } from 'react-native';

export interface AlertButton {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

/** The two browser calls this module needs, so the web path is testable. */
export interface DialogHost {
  alert: (message: string) => void;
  confirm: (message: string) => boolean;
}

const browserHost: DialogHost = {
  alert: (message) => {
    if (typeof window !== 'undefined') window.alert(message);
  },
  confirm: (message) => (typeof window !== 'undefined' ? window.confirm(message) : false),
};

function compose(title: string, message?: string): string {
  return message ? `${title}\n\n${message}` : title;
}

/**
 * The web build's stand-in for `Alert.alert`.
 *
 * `react-native-web` does not implement `Alert`, so on the web every
 * confirmation — deleting a list, restoring a backup, undoing a purchase —
 * opened nothing and the action never ran. This keeps the React Native call
 * shape and routes the browser to its own dialogs: an acknowledgement shows
 * `window.alert`, a choice asks `window.confirm` and names the action and the
 * cancel, so the two buttons are never confused.
 */
export function showAlert(
  title: string,
  message?: string,
  buttons?: readonly AlertButton[],
  host: DialogHost = browserHost,
): void {
  const list = buttons ?? [];
  if (list.length <= 1) {
    host.alert(compose(title, message));
    list[0]?.onPress?.();
    return;
  }
  const cancel = list.find((button) => button.style === 'cancel');
  const action = list.find((button) => button.style !== 'cancel');
  const labels = action?.text && cancel?.text ? `\n\n${action.text} / ${cancel.text}` : '';
  if (host.confirm(`${compose(title, message)}${labels}`)) {
    action?.onPress?.();
  } else {
    cancel?.onPress?.();
  }
}

/**
 * Drop-in replacement for React Native's `Alert`, used everywhere a screen
 * confirms something. Native keeps the platform dialog; the web build gets the
 * browser one instead of silence.
 */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]): void {
    if (Platform.OS !== 'web') {
      NativeAlert.alert(title, message, buttons);
      return;
    }
    showAlert(title, message, buttons);
  },
};
