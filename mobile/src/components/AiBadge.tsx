import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { View } from "react-native";
import { cx } from "./ui";

/** Marks a picture as AI-generated so it isn't mistaken for a real photo of the dish. Icon only; the label is for screen readers. */
export function AiBadge({ className }: { className?: string }) {
  return (
    <View accessible accessibilityLabel="AI-generated image"
      className={cx("h-7 w-7 items-center justify-center rounded-full bg-black/60", className)}>
      <Ionicons name="sparkles" size={15} color="#fff" />
    </View>
  );
}
