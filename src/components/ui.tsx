import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, font } from '@/lib/theme';
import { Icon, type IconName } from './icon';

type Size = 'huge' | 'big' | 'title' | 'lead' | 'body' | 'small';
const sizes: Record<Size, TextStyle> = {
  huge: { fontSize: 46, lineHeight: 54, letterSpacing: -1.2, ...font.black },
  big: { fontSize: 32, lineHeight: 39, letterSpacing: -0.6, ...font.black },
  title: { fontSize: 22, lineHeight: 28, letterSpacing: -0.2, ...font.black },
  lead: { fontSize: 18, lineHeight: 24, ...font.bold },
  body: { fontSize: 16, lineHeight: 23, ...font.medium },
  small: { fontSize: 14, lineHeight: 20, ...font.medium },
};

export function T({ size = 'body', tint = color.ink, bold, style, children, ...rest }: { size?: Size; tint?: string; bold?: boolean; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; adjustsFontSizeToFit?: boolean; accessibilityRole?: 'header' | 'alert'; accessibilityLabel?: string }) {
  return <Text {...rest} style={[sizes[size], { color: tint, fontVariant: ['tabular-nums'] }, bold && font.bold, style]}>{children}</Text>;
}

export const Heading = ({ children, tint, action }: { children: ReactNode; tint?: string; action?: ReactNode }) => (
  <View style={s.heading}><T size="title" tint={tint} accessibilityRole="header" style={s.fill}>{children}</T>{action}</View>
);

export function Back({ tint = color.ink }: { tint?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={({ pressed }) => [s.round, pressed && s.pressed]}>
      <Icon name="arrow-left" color={tint} />
    </Pressable>
  );
}

/** An inner page: a back arrow, a title, and content that stays clear of the keyboard. */
export function Page({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={s.page}>
      <View style={[s.bar, { paddingTop: top + 6 }]}><Back /><T size="lead" numberOfLines={1} accessibilityRole="header" style={s.fill}>{title}</T></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { paddingBottom: footer ? 24 : bottom + 32 }]}>{children}</ScrollView>
      {footer && <View style={[s.footer, { paddingBottom: bottom + 14 }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

type Kind = 'main' | 'maize' | 'quiet' | 'plain' | 'danger';
const kinds: Record<Kind, { back: string; text: string }> = {
  main: { back: color.cobalt, text: color.onBlue }, maize: { back: color.maize, text: color.onMaize }, quiet: { back: color.mist, text: color.ink },
  plain: { back: 'transparent', text: color.cobalt }, danger: { back: color.badWash, text: color.bad },
};

export function Button({ title, onPress, kind = 'main', icon, disabled, style }: { title: string; onPress: () => unknown; kind?: Kind; icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const [busy, setBusy] = useState(false);
  const off = disabled || busy;
  const press = async () => { setBusy(true); try { await onPress(); } finally { setBusy(false); } };
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off} onPress={press}
      style={({ pressed }) => [s.button, { backgroundColor: kinds[kind].back }, pressed && s.pressed, disabled && s.off, style]}>
      {busy ? <ActivityIndicator color={kinds[kind].text} /> : icon && <Icon name={icon} size={20} color={kinds[kind].text} weight={2.4} />}
      <T bold tint={kinds[kind].text} style={s.centre}>{title}</T>
    </Pressable>
  );
}

export function Chip({ title, icon, on, onPress, onBlue }: { title: string; icon?: IconName; on?: boolean; onPress: () => unknown; onBlue?: boolean }) {
  const tint = on ? color.onBlue : color.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [s.chip, { backgroundColor: on ? color.cobalt : onBlue ? color.card : color.mist }, pressed && s.pressed]}>
      {icon && <Icon name={icon} size={18} color={tint} />}
      <T size="small" bold tint={tint}>{title}</T>
    </Pressable>
  );
}

export const Chips = ({ children }: { children: ReactNode }) => <View style={s.chips}>{children}</View>;

export function Card({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  if (!onPress) return <View style={[s.card, style]}>{children}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.card, pressed && s.pressed, style]}>{children}</Pressable>;
}

export function Field({ label, help, error, big, ...rest }: TextInputProps & { label: string; help?: string; error?: string; big?: boolean }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={s.field}>
      <T bold>{label}</T>
      {help && <T size="small" tint={color.soft}>{help}</T>}
      <TextInput accessibilityLabel={label} placeholderTextColor={color.soft} selectionColor={color.cobalt} cursorColor={color.cobalt} {...rest}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={[s.input, big && s.inputBig, { borderColor: error ? color.bad : focus ? color.cobalt : color.edge }, rest.multiline && s.multi]} />
      {error ? <T size="small" bold tint={color.bad} accessibilityRole="alert">{error}</T> : null}
    </View>
  );
}

export const AmountField = (p: Omit<TextInputProps, 'keyboardType'> & { label: string; help?: string; error?: string; big?: boolean }) =>
  <Field placeholder="K0" inputMode="decimal" {...p} />;

export function Bar({ part, tint = color.maize, back = color.mist, height = 10 }: { part: number; tint?: string; back?: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: back, overflow: 'hidden' }}>
      <View style={{ height, borderRadius: height / 2, backgroundColor: tint, width: `${Math.max(0, Math.min(1, part)) * 100}%` }} />
    </View>
  );
}

export function Row({ icon, title, sub, right, onPress, tint = color.cobalt, wash = color.mist }: { icon?: IconName; title: string; sub?: string; right?: ReactNode; onPress?: () => void; tint?: string; wash?: string }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => [s.row, pressed && s.pressed]}>
      {icon && <View style={[s.disc, { backgroundColor: wash }]}><Icon name={icon} size={21} color={tint} /></View>}
      <View style={s.fill}><T bold numberOfLines={2}>{title}</T>{sub ? <T size="small" tint={color.soft}>{sub}</T> : null}</View>
      {right ?? (onPress ? <Icon name="chevron-right" size={20} color={color.soft} /> : null)}
    </Pressable>
  );
}

export const Line = () => <View style={s.line} />;

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return <View style={s.empty}><T size="lead">{title}</T><T tint={color.soft}>{body}</T>{action}</View>;
}

const s = StyleSheet.create({
  fill: { flex: 1 }, centre: { textAlign: 'center' }, pressed: { opacity: 0.72 }, off: { opacity: 0.45 },
  page: { flex: 1, backgroundColor: color.page },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingBottom: 6 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, paddingTop: 10, gap: 18 },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 8, backgroundColor: color.page, borderTopWidth: 1, borderTopColor: color.line },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  button: { minHeight: 54, borderRadius: 27, paddingHorizontal: 22, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, borderRadius: 20, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
  card: { backgroundColor: color.card, borderRadius: 22, padding: 18, gap: 12 },
  field: { gap: 6 },
  input: { minHeight: 54, borderWidth: 2, borderRadius: 16, backgroundColor: color.card, paddingHorizontal: 16, paddingVertical: 10, color: color.ink, fontSize: 18, ...font.bold },
  inputBig: { fontSize: 34, minHeight: 72, ...font.black },
  multi: { minHeight: 110, textAlignVertical: 'top', fontSize: 16, ...font.medium },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 6 },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  line: { height: 1, backgroundColor: color.line },
  empty: { gap: 8, paddingVertical: 12 },
});
