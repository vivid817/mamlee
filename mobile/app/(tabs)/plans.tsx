import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Link, useRouter } from "expo-router";
import React from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { api, photoSrc } from "../../src/api/client";
import type { Plan } from "../../src/api/types";
import { Button, cx } from "../../src/components/ui";
import { countdownLabel, daysUntil, formatPlanDate } from "../../src/lib/plans";
import { colors } from "../../src/theme";

function PlanCard({ plan }: { plan: Plan }) {
  const covers = plan.items.map((i) => photoSrc(i.recipe.coverPhotoUrl)).filter(Boolean).slice(0, 3) as string[];
  const past = plan.date != null && daysUntil(plan.date) < 0;
  const countdown = countdownLabel(plan.date);
  return (
    <Link href={{ pathname: "/plan/[id]", params: { id: plan.id } }} asChild>
      <Pressable accessibilityRole="button" accessibilityLabel={plan.name}
        className={cx("mb-3 rounded-card border border-line bg-card p-3.5", past && "opacity-65")}>
        <View className="flex-row items-start justify-between">
          <View className="flex-1">
            <Text className="text-lg font-bold text-ink">{plan.name}</Text>
            <Text className="mt-0.5 text-muted">
              {formatPlanDate(plan.date)} · {plan.items.length} {plan.items.length === 1 ? "recipe" : "recipes"}
            </Text>
          </View>
          {countdown && (
            <Text className={cx("font-semibold", past ? "text-muted" : "text-primary")}>{countdown}</Text>
          )}
        </View>
        {covers.length > 0 && (
          <View className="mt-2.5 flex-row gap-1.5">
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

  if (q.isLoading) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  if (q.isError) {
    return (
      <View className="p-6">
        <Text className="mb-3 text-danger">{(q.error as Error).message}</Text>
        <Button title="Retry" onPress={() => void q.refetch()} />
      </View>
    );
  }
  return (
    <FlatList
      data={q.data}
      keyExtractor={(p) => p.id}
      contentContainerClassName="grow p-3.5"
      ListHeaderComponent={<View className="mb-3"><Button title="+ New plan" onPress={() => router.push("/plan/new")} /></View>}
      renderItem={({ item }) => <PlanCard plan={item} />}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
      ListEmptyComponent={
        <View className="items-center p-8">
          <Text className="text-[40px]">🎄</Text>
          <Text className="mt-3 text-center text-muted">
            Plan an occasion like Christmas dinner, then pick recipes from your book for each course.
          </Text>
        </View>
      }
    />
  );
}
