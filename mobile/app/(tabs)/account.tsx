import React from "react";
import { Text, View } from "react-native";
import { useAuth } from "../../src/auth/AuthContext";
import { Button } from "../../src/components/ui";

export default function Account() {
  const { user, signOut } = useAuth();
  return (
    <View className="p-5">
      <Text className="text-[22px] font-bold text-ink">{user?.displayName}</Text>
      <Text className="mb-6 text-muted">{user?.email}</Text>
      <Button variant="secondary" title="Sign out" onPress={() => void signOut()} />
    </View>
  );
}
