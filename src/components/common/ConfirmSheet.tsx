import { AppText } from './AppText';
import { BottomSheet } from './ActionSheet';
import { PrimaryButton } from './PrimaryButton';

interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  message: string;
  /** Words on the button that does the thing; it is drawn as the danger button. */
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  testID?: string;
}

/**
 * The app's own confirmation, for an action that cannot be undone.
 *
 * It replaces the system dialog, which on a phone reads as a different app
 * talking: the sheet matches the cards and buttons used everywhere else, the
 * destructive choice is a full-width danger button, and the safe way out is the
 * sheet's own Cancel underneath it. Nothing fires on a single stray tap.
 */
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
  testID,
}: ConfirmSheetProps) {
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose} testID={testID}>
      <AppText variant="caption" muted className="mb-4 px-1">
        {message}
      </AppText>
      <PrimaryButton
        label={confirmLabel}
        icon="trash-outline"
        variant="danger"
        onPress={() => {
          onClose();
          onConfirm();
        }}
        testID="confirm-sheet-action"
      />
    </BottomSheet>
  );
}
