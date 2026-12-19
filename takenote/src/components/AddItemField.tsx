import { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { spacing } from '@/theme/tokens';

import { TextField } from './TextField';

type Props = { placeholder?: string; onAdd: (title: string) => Promise<boolean> };

/** Stays focused after each submit so several items can be typed in a row. */
export function AddItemField({ placeholder = '＋ Add an item', onAdd }: Props) {
  const [value, setValue] = useState('');
  // A ref, not state: a second Enter can arrive before a state update re-renders.
  const saving = useRef(false);

  const submit = async () => {
    if (!value.trim() || saving.current) return;
    saving.current = true;
    try {
      if (await onAdd(value)) setValue('');
    } finally {
      saving.current = false;
    }
  };

  return (
    <TextField
      value={value}
      onChangeText={setValue}
      placeholder={placeholder}
      accessibilityLabel={placeholder.replace('＋ ', '')}
      returnKeyType="done"
      submitBehavior="submit"
      onSubmitEditing={submit}
      style={styles.field}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    marginTop: spacing.xs,
  },
});
