import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import React from "react";
import { ActivityIndicator, Alert, ScrollView, Share, Text, View } from "react-native";
import { api } from "../../../src/api/client";
import type { Plan } from "../../../src/api/types";
import { usePlanIngredients } from "../../../src/components/PlanIngredients";
import { Button } from "../../../src/components/ui";
import { formatPlanDate } from "../../../src/lib/plans";
import { formatAmounts, groupByAisle, shoppingListText, toBuy } from "../../../src/lib/shopping";
import { colors } from "../../../src/theme";

/** Everything still to buy for a plan, with a button to send it to Notes, Messages, etc. */
export default function ShoppingList() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plan = useQuery({ queryKey: ["plan", id], queryFn: () => api.getPlan(id) });
  if (plan.isLoading) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  if (!plan.data) return <Text className="p-5 text-danger">{(plan.error as Error)?.message ?? "Plan not found"}</Text>;
  return <List plan={plan.data} />;
}

function List({ plan }: { plan: Plan }) {
  const q = usePlanIngredients(plan);
  if (q.isLoading) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  if (q.isError) return <Text className="p-5 text-danger">{(q.error as Error).message}</Text>;

  const items = toBuy(q.data ?? []);
  const groups = groupByAisle(items);
  const heading = plan.date ? `${plan.name} (${formatPlanDate(plan.date)})` : plan.name;

  async function share() {
    try {
      await Share.share({ message: shoppingListText(heading, q.data ?? []), title: `Shopping list: ${plan.name}` });
    } catch (e: any) {
      Alert.alert("Could not share the list", e.message);
    }
  }

  return (
    <ScrollView contentContainerClassName="p-4 pb-12">
      <Text className="text-[26px] font-extrabold text-ink">Shopping list</Text>
      <Text className="mb-4 mt-1 text-muted">{heading}</Text>
      {items.length === 0 ? (
        <View className="items-center p-8">
          <Text className="text-[40px]">✅</Text>
          <Text className="mt-3 text-center text-muted">
            Nothing to buy. Every ingredient is marked as already had.
          </Text>
        </View>
      ) : (
        <>
          {groups.map(({ aisle, items: group }) => (
            <View key={aisle} className="mb-3">
              <Text className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{aisle}</Text>
              {group.map((i) => (
                <View key={i.key} className="flex-row items-baseline justify-between border-b border-line py-2.5">
                  <Text className="flex-1 pr-3 text-base text-ink">{i.name}</Text>
                  <Text className="text-base font-semibold text-ink">{formatAmounts(i)}</Text>
                </View>
              ))}
            </View>
          ))}
          <View className="h-5" />
          <Button title="Share list" onPress={() => void share()} />
        </>
      )}
    </ScrollView>
  );
}
