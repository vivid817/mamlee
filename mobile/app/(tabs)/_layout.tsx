import { Tabs } from "expo-router";
import React from "react";
import { Text } from "react-native";
import { colors } from "../../src/theme";

const icon = (e: string) => () => <Text style={{ fontSize: 20 }}>{e}</Text>;

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.primary, headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: "My Recipes", tabBarIcon: icon("📖") }} />
      <Tabs.Screen name="new" options={{ title: "New", tabBarIcon: icon("📷") }} />
      <Tabs.Screen name="plans" options={{ title: "Plans", tabBarIcon: icon("🗓️") }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("👤") }} />
    </Tabs>
  );
}
