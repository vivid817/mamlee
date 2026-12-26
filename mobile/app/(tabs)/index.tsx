import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from "react-native";
import { api } from "../../src/api/client";
import type { FeedScope } from "../../src/api/types";
import { FeedCard } from "../../src/components/FeedCard";
import { Button, Chip } from "../../src/components/ui";
import { colors } from "../../src/theme";

const SECTIONS = [
  { key: "following", label: "Following" },
  { key: "explore", label: "Explore" },
  { key: "nearby", label: "Nearby" },
] as const;
type Section = (typeof SECTIONS)[number]["key"];

export default function Home() {
  // Explore (all public recipes) stays the default landing view, since a brand-new
  // user following nobody yet would otherwise land on an empty Following tab.
  const [section, setSection] = useState<Section>("explore");

  return (
    <View className="flex-1">
      <View className="flex-row px-3.5 pt-2.5">
        {SECTIONS.map((s) => (
          <Chip key={s.key} label={s.label} selected={section === s.key} onPress={() => setSection(s.key)} />
        ))}
      </View>
      {section === "nearby" ? <Nearby /> : <Feed scope={section} />}
    </View>
  );
}

function Nearby() {
  return (
    <View className="flex-1 items-center justify-center p-8">
      <Text className="text-[40px]">📍</Text>
      <Text className="my-3 text-center text-muted">Nearby is coming soon.</Text>
    </View>
  );
}

function Feed({ scope }: { scope: FeedScope }) {
  const query = useQuery({ queryKey: ["feed", scope], queryFn: () => api.getFeed(scope) });

  if (query.isLoading) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  if (query.isError) {
    return (
      <View className="p-6">
        <Text className="mb-3 text-danger">{(query.error as Error).message}</Text>
        <Button title="Retry" onPress={() => void query.refetch()} />
      </View>
    );
  }
  return (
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
          <Text className="my-3 text-center text-muted">
            {scope === "following"
              ? "No recipes here yet. Follow a cook from their profile, or check back once they share something public."
              : "No public recipes yet."}
          </Text>
        </View>
      }
    />
  );
}
