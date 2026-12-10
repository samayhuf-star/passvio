import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { c } from './theme';
import { FieldError } from './ui';
import { formatDay, fromIsoDay, startOfDay, toIsoDay } from './validation';

/** Tap-to-select date using the system picker. Value is an ISO day ("2027-02-14") or null. */
export function DateField({ value, onChange, error, label }: { value: string | null; onChange: (iso: string) => void; error?: string | null; label: string }) {
  const [open, setOpen] = useState(false);
  const today = startOfDay(new Date());
  const current = (value && fromIsoDay(value)) || today;

  function press() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        minimumDate: today,
        onChange: (event, date) => { if (event.type === 'set' && date) onChange(toIsoDay(date)); },
      });
    } else {
      setOpen((o) => !o);
      if (!value) onChange(toIsoDay(current));
    }
  }

  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={press}
        style={{ height: 56, borderRadius: 16, backgroundColor: c.ground, paddingHorizontal: 16, justifyContent: 'center', borderWidth: 2, borderColor: error ? c.badDot : 'transparent' }}>
        <Text style={{ fontSize: 17, fontWeight: value ? '700' : '500', color: value ? c.ink : c.sub }}>{value ? formatDay(value) : 'Tap to choose a date'}</Text>
      </Pressable>
      {open && Platform.OS === 'ios' && (
        <DateTimePicker value={current} mode="date" display="inline" minimumDate={today} accentColor={c.primary}
          onChange={(_event, date) => { if (date) onChange(toIsoDay(date)); }} />
      )}
      <FieldError message={error} />
    </View>
  );
}
