import { useQuery } from "@tanstack/react-query";
import React from "react";
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from "react-native";
import { api } from "../../src/api/client";
import { FeedCard } from "../../src/components/FeedCard";
import { Button } from "../../src/components/ui";
import { colors } from "../../src/theme";

export default function Home() {
  const query = useQuery({ queryKey: ["feed"], queryFn: () => api.getFeed() });

  return (
    <View className="flex-1">
      {query.isLoading ? (
        <ActivityIndicator className="mt-10" color={colors.primary} />
      ) : query.isError ? (
        <View className="p-6">
          <Text className="mb-3 text-danger">{(query.error as Error).message}</Text>
          <Button title="Retry" onPress={() => void query.refetch()} />
        </View>
      ) : (
        <FlatList
          data={query.data}
          keyExtractor={(r) => r.id}
          numColumns={2}
          contentContainerClassName="grow p-2"
          renderItem={({ item }) => <FeedCard recipe={item} />}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
          ListEmptyComponent={
            <View className="items-center p-8">
              <Text className="text-[40px]">🍽</Text>
              <Text className="my-3 text-center text-muted">No public recipes yet.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}
