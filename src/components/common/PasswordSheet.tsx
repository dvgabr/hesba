import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { PrimaryButton } from './PrimaryButton';
import { TextField } from './TextField';
import { useAppTheme } from '@/hooks/useAppTheme';
import { MIN_BACKUP_PASSWORD_LENGTH } from '@/utils/backupRules';

interface Props {
  visible: boolean;
  title: string;
  hint: string;
  confirmLabel: string;
  /** What the sheet is for, so the copy and the rule can differ. */
  mode: 'create' | 'unlock';
  busy?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (password: string) => void;
}

/**
 * Asks for the backup password.
 *
 * The password never leaves the device: it only stretches into a key for the
 * file being written or read, so there is nothing to store and nothing to
 * recover. Creating one enforces a minimum length; unlocking one does not, so a
 * short password written by an older build can still be typed.
 */
export function PasswordSheet({
  visible,
  title,
  hint,
  confirmLabel,
  mode,
  busy = false,
  error = null,
  onCancel,
  onConfirm,
}: Props) {
  const { palette } = useAppTheme();
  // The sheet is remounted for each opening (the parent keys it), so the field
  // always starts empty and no effect has to reset it.
  const [value, setValue] = useState('');

  const tooShort = mode === 'create' && value.length > 0 && value.length < MIN_BACKUP_PASSWORD_LENGTH;
  const disabled = busy || value.length === 0 || (mode === 'create' && value.length < MIN_BACKUP_PASSWORD_LENGTH);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable
        className="flex-1 items-center justify-center px-6"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
        onPress={onCancel}
      >
        <Pressable
          className="w-full max-w-md gap-3 rounded-3xl p-5"
          style={{ backgroundColor: palette.surface }}
          onPress={() => undefined}
        >
          <AppText variant="heading">{title}</AppText>
          <AppText variant="caption" muted>
            {hint}
          </AppText>
          <TextField
            label={title}
            value={value}
            onChangeText={setValue}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={mode === 'create' ? 'At least 8 characters' : 'Backup password'}
            hint={tooShort ? `Use at least ${MIN_BACKUP_PASSWORD_LENGTH} characters.` : undefined}
            testID="backup-password-field"
          />
          {error ? (
            <AppText variant="caption" style={{ color: palette.danger }}>
              {error}
            </AppText>
          ) : null}
          <View className="flex-row gap-2">
            <View className="flex-1">
              <PrimaryButton
                label="Cancel"
                variant="secondary"
                onPress={onCancel}
                disabled={busy}
                testID="backup-password-cancel"
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label={confirmLabel}
                loading={busy}
                disabled={disabled}
                onPress={() => onConfirm(value)}
                testID="backup-password-confirm"
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
