import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { usePrefs, useT, useTheme } from '@/state/preferences';
import { convert, formatPrice } from '@/lib/money';
import {
  imminentRenewals,
  parseDismissal,
  shouldShowBanner,
  utcDay,
  type BannerDismissal,
} from '@/lib/renewals';
import { radius, spacing, type ColorSet } from '@/theme';
import type { Subscription } from '@/types';

const STORAGE_KEY = 'unsub.renewalBanner.v1';

export function RenewalBanner({
  subs,
  onOpen,
}: {
  subs: Subscription[];
  onOpen: (id: string) => void;
}) {
  const colors = useTheme();
  const { t } = useT();
  const { prefs } = usePrefs();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  // undefined = still reading storage; null = nothing (valid) stored.
  const [dismissed, setDismissed] = useState<BannerDismissal | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!cancelled) setDismissed(parseDismissal(raw));
      })
      .catch(() => {
        if (!cancelled) setDismissed(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const now = new Date();
  const items = imminentRenewals(subs, now);
  const ids = items.map((i) => i.sub.id);
  const today = utcDay(now);

  if (dismissed === undefined || !shouldShowBanner(dismissed, today, ids)) return null;

  const dismiss = () => {
    const value: BannerDismissal = { date: today, ids };
    setDismissed(value);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(value)).catch(() => {});
  };

  return (
    <View style={styles.banner}>
      <View style={styles.lines}>
        {items.map(({ sub, day }) => (
          <Pressable
            key={sub.id}
            style={styles.line}
            onPress={() => onOpen(sub.id)}
            accessibilityRole="button"
          >
            <Ionicons name="notifications-outline" size={16} color={colors.warning} />
            <Text style={styles.lineText} numberOfLines={1}>
              {t(day === 'today' ? 'banner.today' : 'banner.tomorrow', {
                name: sub.provider,
                amount: formatPrice(
                  convert(sub.amount, sub.currency, prefs.displayCurrency),
                  prefs.displayCurrency,
                ),
              })}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={dismiss}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('banner.dismiss')}
        style={styles.close}
      >
        <Ionicons name="close" size={18} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

function makeStyles(colors: ColorSet) {
  return StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: colors.card,
      borderColor: colors.warning,
      borderWidth: 1,
      borderRadius: radius.lg,
      paddingVertical: spacing.sm,
      paddingLeft: spacing.md,
      paddingRight: spacing.sm,
      marginTop: spacing.lg,
      gap: spacing.sm,
    },
    lines: { flex: 1, gap: spacing.xs },
    line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
    lineText: { flex: 1, color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
    close: { padding: 4 },
  });
}
