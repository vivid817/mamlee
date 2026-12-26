import { useQuery } from "@tanstack/react-query";
import { useNavigation } from "expo-router";
import React, { useLayoutEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { api } from "../../src/api/client";
import type { FeedScope } from "../../src/api/types";
import { FeedCard } from "../../src/components/FeedCard";
import { Button, cx } from "../../src/components/ui";
import { colors } from "../../src/theme";

const SECTIONS = [
  { key: "following", label: "Following" },
  { key: "explore", label: "Explore" },
  { key: "nearby", label: "Nearby" },
] as const;
type Section = (typeof SECTIONS)[number]["key"];

// Tab-styled (not pill-styled): selected label is bold with an underline, like a
// segmented tab bar, rather than a filled chip.
function HeaderTab({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }}
      className="mx-2.5 items-center py-1">
      <Text className={cx("text-[14px]", selected ? "font-bold text-primary" : "font-medium text-muted")}>{label}</Text>
      <View className={cx("mt-1 h-[2px] w-full rounded-full", selected ? "bg-primary" : "bg-transparent")} />
    </Pressable>
  );
}

export default function Home() {
  // Explore (all public recipes) stays the default landing view, since a brand-new
  // user following nobody yet would otherwise land on an empty Following tab.
  const [section, setSection] = useState<Section>("explore");
  const navigation = useNavigation();

  // Replace the native header title with the three section buttons themselves,
  // so there's no separate "Home" label plus a second row of buttons below it.
  // headerTitleAlign centers it; width: "100%" lets the row's own centering work
  // instead of the header's default left-aligned title box.
  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitleAlign: "center",
      // React Navigation otherwise constrains the title container's width to leave
      // room for headerLeft/headerRight; this screen has neither, so let it fill
      // the bar so the row below can actually center within it.
      headerTitleContainerStyle: { flex: 1, maxWidth: undefined },
      headerTitle: () => (
        <View className="w-full flex-row justify-center">
          {SECTIONS.map((s) => (
            <HeaderTab key={s.key} label={s.label} selected={section === s.key} onPress={() => setSection(s.key)} />
          ))}
        </View>
      ),
    });
  }, [navigation, section]);

  return (
    <View className="flex-1">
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
