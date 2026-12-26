import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import React from "react";
import { ActivityIndicator, ScrollView, Text } from "react-native";
import { api } from "../../../src/api/client";
import { IngredientList } from "../../../src/components/PlanIngredients";
import { colors } from "../../../src/theme";

/** Every ingredient the plan's recipes need, merged, with have/buy toggles. */
export default function PlanIngredientsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plan = useQuery({ queryKey: ["plan", id], queryFn: () => api.getPlan(id) });
  if (plan.isLoading) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  if (!plan.data) return <Text className="p-5 text-danger">{(plan.error as Error)?.message ?? "Plan not found"}</Text>;
  return (
    <ScrollView contentContainerClassName="p-4 pb-12">
      <Text className="text-[26px] font-extrabold text-ink">Ingredients</Text>
      <Text className="mb-3 mt-1 text-muted">{plan.data.name}</Text>
      <IngredientList plan={plan.data} />
    </ScrollView>
  );
}
