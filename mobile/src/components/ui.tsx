import React from "react";
import { ActivityIndicator, Pressable, Text, TextInput, type TextInputProps, View } from "react-native";
import { colors } from "../theme";

// Merge class lists, skipping falsy entries.
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

const buttonVariants = {
  primary: { box: "bg-primary", text: "text-primary-ink", spinner: colors.primaryText },
  secondary: { box: "bg-card border border-line", text: "text-ink", spinner: colors.text },
  danger: { box: "bg-danger", text: "text-primary-ink", spinner: colors.primaryText },
} as const;

export function Button({ title, onPress, variant = "primary", disabled, loading }: {
  title: string; onPress: () => void; variant?: keyof typeof buttonVariants; disabled?: boolean; loading?: boolean;
}) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      className={cx("items-center justify-center rounded-card px-[18px] py-[13px] active:opacity-80", v.box, disabled && "opacity-50")}
    >
      {loading ? <ActivityIndicator color={v.spinner} /> : <Text className={cx("text-base font-semibold", v.text)}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, className, ...props }: TextInputProps & { label?: string; className?: string }) {
  return (
    <View className="mb-3">
      {label ? <Text className="mb-1 text-[13px] text-muted">{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        {...props}
        className={cx(
          "rounded-[10px] border border-line bg-card p-[11px] text-base text-ink",
          props.multiline && "min-h-[80px]",
          className,
        )}
        // textAlignVertical is Android-only and has no Tailwind class.
        style={[props.multiline ? { textAlignVertical: "top" } : null, props.style]}
      />
    </View>
  );
}

export const Heading = ({ children }: { children: React.ReactNode }) => (
  <Text className="mb-2 mt-[18px] text-lg font-bold text-ink">{children}</Text>
);

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress}
      className={cx("mb-2 mr-2 rounded-[20px] px-3 py-[7px]", selected ? "bg-primary" : "bg-chip")}>
      <Text className={cx("text-[13px]", selected ? "text-primary-ink" : "text-ink")}>{label}</Text>
    </Pressable>
  );
}

export const Center = ({ children }: { children: React.ReactNode }) => (
  <View className="flex-1 items-center justify-center bg-bg p-6">{children}</View>
);
