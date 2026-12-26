import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from "react-native";
import { api } from "../../src/api/client";
import { RecipeCard } from "../../src/components/RecipeCard";
import { Button, Chip, Field } from "../../src/components/ui";
import { colors } from "../../src/theme";

export default function Book() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const query = useQuery({
    queryKey: ["recipes", q.trim(), favOnly],
    queryFn: () => api.listRecipes({ q: q.trim() || undefined, favorite: favOnly }),
    placeholderData: (prev) => prev,
  });

  return (
    <View className="flex-1">
      <View className="px-3.5 pt-2.5">
        <Field placeholder="Search recipes, ingredients, tags" value={q} onChangeText={setQ} autoCapitalize="none" returnKeyType="search" />
        <View className="flex-row">
          <Chip label="All" selected={!favOnly} onPress={() => setFavOnly(false)} />
          <Chip label="♥ Favorites" selected={favOnly} onPress={() => setFavOnly(true)} />
        </View>
      </View>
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
          renderItem={({ item }) => <RecipeCard recipe={item} />}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
          ListEmptyComponent={
            <View className="items-center p-8">
              <Text className="text-[40px]">🍳</Text>
              <Text className="my-3 text-center text-muted">
                {q || favOnly ? "No recipes match." : "Your recipe book is empty. Take a photo of a dish to get started."}
              </Text>
              {!q && !favOnly && <Button title="Create a recipe" onPress={() => router.push("/new")} />}
            </View>
          }
        />
      )}
    </View>
  );
}
