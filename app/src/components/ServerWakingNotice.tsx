import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, type ColorSet } from '@/theme';
import { useT, useTheme } from '@/state/preferences';
import { subscribeSlow } from '@/lib/slowRequests';

// Global pill shown while an API request has been pending for a while (Render
// free tier cold start). Never intercepts touches.
export function ServerWakingNotice() {
  const colors = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [slow, setSlow] = useState(false);

  useEffect(() => subscribeSlow(setSlow), []);

  if (!slow) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.wrap, { bottom: insets.bottom + spacing.lg + 56 + spacing.sm }]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.pill}>
        <ActivityIndicator size="small" color={colors.textSecondary} />
        <Text style={styles.text}>{t('common.serverWaking')}</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors: ColorSet) =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: spacing.lg,
      right: spacing.lg,
      alignItems: 'center',
      zIndex: 10,
      elevation: 10,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
      backgroundColor: colors.cardElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.borderStrong,
    },
    text: { color: colors.textPrimary, fontSize: 13, flexShrink: 1, textAlign: 'center' },
  });
