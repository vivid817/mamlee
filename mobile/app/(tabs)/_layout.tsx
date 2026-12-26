import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import React from "react";
import type { ColorValue } from "react-native";
import { colors } from "../../src/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

// Filled icon for the active tab, outline for the others. The tab bar supplies the tint color.
const icon = (name: string) => ({ focused, color, size }: { focused: boolean; color: ColorValue; size: number }) => (
  <Ionicons name={(focused ? name : `${name}-outline`) as IconName} size={size} color={color as string} />
);

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted, headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="recipes" options={{ title: "My Recipes", tabBarIcon: icon("book") }} />
      <Tabs.Screen name="new" options={{ title: "New Recipe", tabBarIcon: icon("add-circle") }} />
      <Tabs.Screen name="plans" options={{ title: "Plans", tabBarIcon: icon("calendar") }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("person-circle") }} />
    </Tabs>
  );
}
