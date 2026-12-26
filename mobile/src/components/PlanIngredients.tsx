import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useRef } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";
import { api } from "../api/client";
import type { Plan, PlanIngredient } from "../api/types";
import { formatAmounts, groupByAisle, toBuy } from "../lib/shopping";
import { colors } from "../theme";
import { Button, cx } from "./ui";

/** Query for a plan's merged ingredients. Re-fetched when the plan's recipes change. */
export function usePlanIngredients(plan: Plan) {
  const sig = plan.items.map((i) => i.recipe.id).sort().join(",");
  const q = useQuery({ queryKey: ["planIngredients", plan.id, sig], queryFn: () => api.planIngredients(plan.id) });
  // A recipe can be edited on another screen, so refresh whenever this screen comes back into focus.
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    void q.refetch();
  }, [q.refetch])); // eslint-disable-line react-hooks/exhaustive-deps
  return q;
}

/** The full ingredient list with have/buy toggles and the shopping list button. */
export function IngredientList({ plan }: { plan: Plan }) {
  const router = useRouter();
  const qc = useQueryClient();
  const q = usePlanIngredients(plan);
  const keyOf = ["planIngredients", plan.id, plan.items.map((i) => i.recipe.id).sort().join(",")];

  const toggle = useMutation({
    mutationFn: ({ key, have }: { key: string; have: boolean }) => api.setIngredientHave(plan.id, key, have),
    // Flip the row straight away; the server answer replaces it, and a failure puts it back.
    onMutate: async ({ key, have }) => {
      await qc.cancelQueries({ queryKey: keyOf });
      const prev = qc.getQueryData<PlanIngredient[]>(keyOf);
      qc.setQueryData<PlanIngredient[]>(keyOf, (cur) => cur?.map((i) => (i.key === key ? { ...i, have } : i)));
      return { prev };
    },
    onSuccess: (list) => qc.setQueryData(keyOf, list),
    onError: (e: Error, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keyOf, ctx.prev);
      Alert.alert("Could not update the ingredient", e.message);
    },
  });

  const items = q.data ?? [];
  const needCount = toBuy(items).length;
  const groups = groupByAisle(items);

  return (
    <View>
      {q.isLoading ? <ActivityIndicator color={colors.primary} />
        : q.isError ? (
          <View>
            <Text className="mb-3 text-danger">{(q.error as Error).message}</Text>
            <Button variant="secondary" title="Retry" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <>
            <Button title={`Shopping list (${needCount})`}
              onPress={() => router.push({ pathname: "/plan/shopping/[id]", params: { id: plan.id } })} />
            <Text className="mb-3 mt-2 text-xs text-muted">
              Tap an ingredient you already have. {needCount} to buy · {items.length - needCount} have
            </Text>
            {items.length === 0 && <Text className="mb-3 text-muted">Add recipes to the plan to see their ingredients.</Text>}
            {groups.map(({ aisle, items: group }) => (
              <View key={aisle} className="mb-3">
                <Text className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">{aisle}</Text>
                {group.map((i) => (
                  <Pressable key={i.key} accessibilityRole="checkbox" accessibilityState={{ checked: i.have }}
                    accessibilityLabel={`${i.name}, ${i.have ? "have" : "need to buy"}`}
                    onPress={() => toggle.mutate({ key: i.key, have: !i.have })}
                    className={cx("mb-1.5 flex-row items-center gap-2.5 rounded-card border bg-card px-2.5 py-2", i.have ? "border-line opacity-60" : "border-line")}>
                    <Ionicons name={i.have ? "checkmark-circle" : "cart-outline"} size={22}
                      color={i.have ? colors.good : colors.primary} />
                    <View className="flex-1">
                      <View className="flex-row items-baseline justify-between gap-2">
                        <Text className={cx("flex-shrink text-[15px] font-semibold text-ink", i.have && "line-through")}>{i.name}</Text>
                        {i.amounts.length > 0 && <Text className="text-[13px] text-ink">{formatAmounts(i)}</Text>}
                      </View>
                      <Text className="text-[11px] text-muted" numberOfLines={1}>{i.recipes.join(", ")}</Text>
                    </View>
                    <Text className={cx("text-xs font-semibold", i.have ? "text-good" : "text-primary")}>
                      {i.have ? "Have" : "Buy"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ))}
          </>
        )}
    </View>
  );
}

/** Compact pill for the top of the plan screen, next to the date. Opens the ingredients screen. */
export function IngredientsPill({ plan }: { plan: Plan }) {
  const router = useRouter();
  const q = usePlanIngredients(plan);
  if (!plan.items.length) return null;
  const need = q.data ? toBuy(q.data).length : null;
  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={need === null ? "Ingredients and shopping list" : `Ingredients and shopping list, ${need} to buy`}
      onPress={() => router.push({ pathname: "/plan/ingredients/[id]", params: { id: plan.id } })}
      className="flex-row items-center gap-1 rounded-2xl bg-chip px-3 py-1.5">
      <Ionicons name="cart-outline" size={15} color={colors.primary} />
      <Text className="text-[13px] font-semibold text-primary">
        {need === null ? "Ingredients" : `${need} to buy`}
      </Text>
    </Pressable>
  );
}
