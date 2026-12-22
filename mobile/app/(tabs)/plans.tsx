import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Link, useRouter } from "expo-router";
import React from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { api, photoSrc } from "../../src/api/client";
import type { Plan } from "../../src/api/types";
import { Button } from "../../src/components/ui";
import { countdownLabel, daysUntil, formatPlanDate } from "../../src/lib/plans";
import { colors, radius } from "../../src/theme";

function PlanCard({ plan }: { plan: Plan }) {
  const covers = plan.items.map((i) => photoSrc(i.recipe.coverPhotoUrl)).filter(Boolean).slice(0, 3) as string[];
  const past = plan.date != null && daysUntil(plan.date) < 0;
  const countdown = countdownLabel(plan.date);
  return (
    <Link href={{ pathname: "/plan/[id]", params: { id: plan.id } }} asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={plan.name}
        style={{ backgroundColor: colors.card, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 12, opacity: past ? 0.65 : 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text }}>{plan.name}</Text>
            <Text style={{ color: colors.muted, marginTop: 2 }}>
              {formatPlanDate(plan.date)} · {plan.items.length} {plan.items.length === 1 ? "recipe" : "recipes"}
            </Text>
          </View>
          {countdown && (
            <Text style={{ color: past ? colors.muted : colors.primary, fontWeight: "600" }}>{countdown}</Text>
          )}
        </View>
        {covers.length > 0 && (
          <View style={{ flexDirection: "row", gap: 6, marginTop: 10 }}>
            {covers.map((u, i) => <Image key={i} source={{ uri: u }} style={{ width: 56, height: 56, borderRadius: 8 }} />)}
          </View>
        )}
      </Pressable>
    </Link>
  );
}

export default function Plans() {
  const router = useRouter();
  const q = useQuery({ queryKey: ["plans"], queryFn: api.listPlans });

  if (q.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;
  if (q.isError) {
    return (
      <View style={{ padding: 24 }}>
        <Text style={{ color: colors.danger, marginBottom: 12 }}>{(q.error as Error).message}</Text>
        <Button title="Retry" onPress={() => void q.refetch()} />
      </View>
    );
  }
  return (
    <FlatList
      data={q.data}
      keyExtractor={(p) => p.id}
      contentContainerStyle={{ padding: 14, flexGrow: 1 }}
      ListHeaderComponent={<View style={{ marginBottom: 12 }}><Button title="+ New plan" onPress={() => router.push("/plan/new")} /></View>}
      renderItem={({ item }) => <PlanCard plan={item} />}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
      ListEmptyComponent={
        <View style={{ alignItems: "center", padding: 32 }}>
          <Text style={{ fontSize: 40 }}>🎄</Text>
          <Text style={{ color: colors.muted, textAlign: "center", marginTop: 12 }}>
            Plan an occasion like Christmas dinner, then pick recipes from your book for each course.
          </Text>
        </View>
      }
    />
  );
}
