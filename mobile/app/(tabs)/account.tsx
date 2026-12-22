import React from "react";
import { Text, View } from "react-native";
import { useAuth } from "../../src/auth/AuthContext";
import { Button } from "../../src/components/ui";
import { colors } from "../../src/theme";

export default function Account() {
  const { user, signOut } = useAuth();
  return (
    <View style={{ padding: 20 }}>
      <Text style={{ fontSize: 22, fontWeight: "700", color: colors.text }}>{user?.displayName}</Text>
      <Text style={{ color: colors.muted, marginBottom: 24 }}>{user?.email}</Text>
      <Button variant="secondary" title="Sign out" onPress={() => void signOut()} />
    </View>
  );
}
