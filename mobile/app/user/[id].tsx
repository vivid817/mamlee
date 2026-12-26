import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import React from "react";
import { ActivityIndicator, Alert, FlatList, Text, View } from "react-native";
import { api } from "../../src/api/client";
import type { UserProfile } from "../../src/api/types";
import { FeedCard } from "../../src/components/FeedCard";
import { Button } from "../../src/components/ui";
import { colors } from "../../src/theme";

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["user", id], queryFn: () => api.getUserProfile(id) });
  const profile = query.data;

  const onError = (e: Error) => Alert.alert("Something went wrong", e.message);
  const setFollowing = (isFollowing: boolean) =>
    qc.setQueryData<UserProfile>(["user", id], (p) => (p ? {
      ...p, isFollowing,
      followerCount: p.followerCount + (isFollowing ? 1 : -1),
    } : p));

  const follow = useMutation({
    mutationFn: () => api.followUser(id),
    onSuccess: () => {
      setFollowing(true);
      // The Following feed's result set changes as soon as a follow happens;
      // without this it can show stale data for up to the query's staleTime.
      void qc.invalidateQueries({ queryKey: ["feed", "following"] });
    },
    onError,
  });
  const unfollow = useMutation({
    mutationFn: () => api.unfollowUser(id),
    onSuccess: () => {
      setFollowing(false);
      void qc.invalidateQueries({ queryKey: ["feed", "following"] });
    },
    onError,
  });

  if (query.isLoading) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  if (!profile) return <Text className="p-5 text-danger">{(query.error as Error)?.message ?? "User not found"}</Text>;

  return (
    <View className="flex-1">
      <Stack.Screen options={{ title: profile.displayName }} />
      <FlatList
        data={profile.recipes}
        keyExtractor={(r) => r.id}
        numColumns={2}
        contentContainerClassName="grow p-2"
        ListHeaderComponent={
          <View className="items-center p-4">
            <Text className="text-[22px] font-extrabold text-ink">{profile.displayName}</Text>
            <View className="mt-1.5 flex-row gap-4">
              <Text className="text-muted"><Text className="font-semibold text-ink">{profile.followerCount}</Text> followers</Text>
              <Text className="text-muted"><Text className="font-semibold text-ink">{profile.followingCount}</Text> following</Text>
            </View>
            {!profile.isSelf && (
              <View className="mt-3 w-40">
                {profile.isFollowing ? (
                  <Button variant="secondary" title="Following" loading={unfollow.isPending} onPress={() => unfollow.mutate()} />
                ) : (
                  <Button title="Follow" loading={follow.isPending} onPress={() => follow.mutate()} />
                )}
              </View>
            )}
          </View>
        }
        renderItem={({ item }) => <FeedCard recipe={item} />}
        ListEmptyComponent={
          <View className="items-center p-8">
            <Text className="text-[40px]">🍽</Text>
            <Text className="my-3 text-center text-muted">No public recipes yet.</Text>
          </View>
        }
      />
    </View>
  );
}
