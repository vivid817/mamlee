import { useRouter } from "expo-router";
import React from "react";
import { Text, View } from "react-native";
import { useAuth } from "../../src/auth/AuthContext";
import { Button } from "../../src/components/ui";

export default function Account() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  return (
    <View className="p-5">
      <Text className="text-[22px] font-bold text-ink">{user?.displayName}</Text>
      <Text className="mb-6 text-muted">{user?.email}</Text>
      {user && (
        <View className="mb-2.5">
          <Button variant="secondary" title="View my profile" onPress={() => router.push({ pathname: "/user/[id]", params: { id: user.id } })} />
        </View>
      )}
      <Button variant="secondary" title="Sign out" onPress={() => void signOut()} />
    </View>
  );
}
