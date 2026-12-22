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
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
        <Field placeholder="Search recipes, ingredients, tags" value={q} onChangeText={setQ} autoCapitalize="none" returnKeyType="search" />
        <View style={{ flexDirection: "row" }}>
          <Chip label="All" selected={!favOnly} onPress={() => setFavOnly(false)} />
          <Chip label="♥ Favorites" selected={favOnly} onPress={() => setFavOnly(true)} />
        </View>
      </View>
      {query.isLoading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : query.isError ? (
        <View style={{ padding: 24 }}>
          <Text style={{ color: colors.danger, marginBottom: 12 }}>{(query.error as Error).message}</Text>
          <Button title="Retry" onPress={() => void query.refetch()} />
        </View>
      ) : (
        <FlatList
          data={query.data}
          keyExtractor={(r) => r.id}
          numColumns={2}
          contentContainerStyle={{ padding: 8, flexGrow: 1 }}
          renderItem={({ item }) => <RecipeCard recipe={item} />}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
          ListEmptyComponent={
            <View style={{ alignItems: "center", padding: 32 }}>
              <Text style={{ fontSize: 40 }}>🍳</Text>
              <Text style={{ color: colors.muted, textAlign: "center", marginVertical: 12 }}>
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
