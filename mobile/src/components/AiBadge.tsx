import React from "react";
import { Text, View, type ViewStyle } from "react-native";

/** Marks a picture as AI-generated so it isn't mistaken for a real photo of the dish. */
export function AiBadge({ style }: { style?: ViewStyle }) {
  return (
    <View accessibilityLabel="AI-generated image"
      style={[{ backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }, style]}>
      <Text style={{ color: "#fff", fontSize: 11, fontWeight: "600" }}>✨ AI image</Text>
    </View>
  );
}
