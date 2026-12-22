import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text } from "react-native";
import { api } from "../../../src/api/client";
import type { Course } from "../../../src/api/types";
import { CoursePicker } from "../../../src/components/CoursePicker";
import { Button } from "../../../src/components/ui";
import { formatPlanDate } from "../../../src/lib/plans";
import { colors, radius } from "../../../src/theme";

/** "Add to plan" sheet opened from a recipe. */
export default function RecipePlans() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [course, setCourse] = useState<Course>("main");
  const plans = useQuery({ queryKey: ["plans"], queryFn: api.listPlans });
  const membership = useQuery({ queryKey: ["recipePlans", id], queryFn: () => api.plansForRecipe(id) });

  const toggle = useMutation({
    mutationFn: async (planId: string) => {
      const m = membership.data?.find((x) => x.planId === planId);
      return m ? api.removeFromPlan(planId, m.id) : api.addToPlan(planId, id, course);
    },
    onSuccess: (p) => {
      qc.setQueryData(["plan", p.id], p);
      void qc.invalidateQueries({ queryKey: ["plans"] });
      void qc.invalidateQueries({ queryKey: ["recipePlans", id] });
    },
    onError: (e: Error) => Alert.alert("Could not update the plan", e.message),
  });

  if (plans.isLoading || membership.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;
  const inPlan = new Set((membership.data ?? []).map((m) => m.planId));

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Text style={{ color: colors.muted, marginBottom: 6 }}>Add as</Text>
      <CoursePicker value={course} onChange={setCourse} />
      <Text style={{ color: colors.muted, marginVertical: 8 }}>Tap a plan to add or remove this recipe.</Text>
      {(plans.data ?? []).map((p) => {
        const on = inPlan.has(p.id);
        return (
          <Pressable key={p.id} onPress={() => toggle.mutate(p.id)} disabled={toggle.isPending}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }}
            style={{ padding: 14, marginBottom: 8, borderRadius: radius, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: colors.card }}>
            <Text style={{ fontSize: 16, fontWeight: "600", color: colors.text }}>{on ? "✓ " : ""}{p.name}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{formatPlanDate(p.date)} · {p.items.length} recipes</Text>
          </Pressable>
        );
      })}
      {plans.data?.length === 0 && <Text style={{ color: colors.muted, marginBottom: 12 }}>You have no plans yet.</Text>}
      <Button variant="secondary" title="+ New plan" onPress={() => router.push("/plan/new")} />
    </ScrollView>
  );
}
