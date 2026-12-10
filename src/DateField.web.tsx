import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { c } from './theme';
import { FieldError, Tile } from './ui';
import { formatDay, fromIsoDay, MONTH_SHORT, toIsoDay } from './validation';

/** Web preview: the system date picker is native only, so pick a month, then a day. */
export function DateField({ value, onChange, error, label }: { value: string | null; onChange: (iso: string) => void; error?: string | null; label: string }) {
  const now = new Date();
  const selected = value ? fromIsoDay(value) : null;
  const [month, setMonth] = useState<{ y: number; m: number }>(selected ? { y: selected.getFullYear(), m: selected.getMonth() } : { y: now.getFullYear(), m: now.getMonth() });
  const months = Array.from({ length: 18 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() + i, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const daysIn = new Date(month.y, month.m + 1, 0).getDate();
  const firstDay = month.y === now.getFullYear() && month.m === now.getMonth() ? now.getDate() : 1;
  return (
    <View accessibilityLabel={label}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {months.map((x) => (
          <Tile key={`${x.y}-${x.m}`} width={92} label={`${MONTH_SHORT[x.m]} ${String(x.y).slice(2)}`} selected={x.y === month.y && x.m === month.m} onPress={() => setMonth(x)} />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, borderRadius: 16, borderWidth: 2, borderColor: error ? c.badDot : 'transparent' }}>
        {Array.from({ length: daysIn - firstDay + 1 }, (_, i) => firstDay + i).map((d) => {
          const iso = toIsoDay(new Date(month.y, month.m, d));
          return <Tile key={iso} width={44} label={String(d)} selected={iso === value} onPress={() => onChange(iso)} />;
        })}
      </View>
      {!!value && <Text style={{ marginTop: 8, color: c.sub2, fontWeight: '600' }}>Chosen: {formatDay(value)}</Text>}
      <FieldError message={error} />
    </View>
  );
}
