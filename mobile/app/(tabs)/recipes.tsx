import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from "react-native";
import { api } from "../../src/api/client";
import { FeedCard } from "../../src/components/FeedCard";
import { RecipeCard } from "../../src/components/RecipeCard";
import { Button, Chip, Field } from "../../src/components/ui";
import { colors } from "../../src/theme";

type Filter = "all" | "favorites" | "paid";

export default function Book() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const mine = useQuery({
    queryKey: ["recipes", q.trim(), filter === "favorites"],
    queryFn: () => api.listRecipes({ q: q.trim() || undefined, favorite: filter === "favorites" }),
    placeholderData: (prev) => prev,
    enabled: filter !== "paid",
  });
  const purchases = useQuery({ queryKey: ["purchases"], queryFn: () => api.getPurchases(), enabled: filter === "paid" });

  const query = filter === "paid" ? purchases : mine;

  return (
    <View className="flex-1">
      <View className="px-3.5 pt-2.5">
        {filter !== "paid" && (
          <Field placeholder="Search recipes, ingredients, tags" value={q} onChangeText={setQ} autoCapitalize="none" returnKeyType="search" />
        )}
        <View className="flex-row">
          <Chip label="All" selected={filter === "all"} onPress={() => setFilter("all")} />
          <Chip label="♥ Favorites" selected={filter === "favorites"} onPress={() => setFilter("favorites")} />
          <Chip label="💰 Paid" selected={filter === "paid"} onPress={() => setFilter("paid")} />
        </View>
      </View>
      {query.isLoading ? (
        <ActivityIndicator className="mt-10" color={colors.primary} />
      ) : query.isError ? (
        <View className="p-6">
          <Text className="mb-3 text-danger">{(query.error as Error).message}</Text>
          <Button title="Retry" onPress={() => void query.refetch()} />
        </View>
      ) : filter === "paid" ? (
        <FlatList
          data={purchases.data}
          keyExtractor={(r) => r.id}
          numColumns={2}
          contentContainerClassName="grow p-2"
          renderItem={({ item }) => <FeedCard recipe={item} />}
          refreshControl={<RefreshControl refreshing={purchases.isRefetching} onRefresh={() => void purchases.refetch()} />}
          ListEmptyComponent={
            <View className="items-center p-8">
              <Text className="text-[40px]">💰</Text>
              <Text className="my-3 text-center text-muted">You haven't purchased any recipes yet.</Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={mine.data}
          keyExtractor={(r) => r.id}
          numColumns={2}
          contentContainerClassName="grow p-2"
          renderItem={({ item }) => <RecipeCard recipe={item} />}
          refreshControl={<RefreshControl refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()} />}
          ListEmptyComponent={
            <View className="items-center p-8">
              <Text className="text-[40px]">🍳</Text>
              <Text className="my-3 text-center text-muted">
                {q || filter === "favorites" ? "No recipes match." : "Your recipe book is empty. Take a photo of a dish to get started."}
              </Text>
              {!q && filter === "all" && <Button title="Create a recipe" onPress={() => router.push("/new")} />}
            </View>
          }
        />
      )}
    </View>
  );
}
