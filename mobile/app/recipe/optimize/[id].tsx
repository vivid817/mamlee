import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, View } from "react-native";
import { api } from "../../../src/api/client";
import { OPTIMIZE_GOALS, type OptimizeGoal, type OptimizeResult } from "../../../src/api/types";
import { Button, Chip, Field, Heading } from "../../../src/components/ui";
import { diffIngredients, formatIngredient, stepsChanged } from "../../../src/lib/diff";
import { colors } from "../../../src/theme";

export default function Optimize() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: recipe } = useQuery({ queryKey: ["recipe", id], queryFn: () => api.getRecipe(id) });

  const [goal, setGoal] = useState<OptimizeGoal>("healthier");
  const [servings, setServings] = useState("4");
  const [instructions, setInstructions] = useState("");
  const [result, setResult] = useState<OptimizeResult | null>(null);

  const propose = useMutation({
    mutationFn: () => {
      const sv = Number.parseInt(servings, 10);
      if (goal === "scale_servings" && !(sv >= 1)) throw new Error("Enter the number of servings");
      if (goal === "custom" && !instructions.trim()) throw new Error("Describe what you want changed");
      return api.optimizeRecipe(id, {
        goal,
        servings: goal === "scale_servings" ? sv : undefined,
        instructions: goal === "custom" ? instructions.trim() : undefined,
      });
    },
    onSuccess: setResult,
    onError: (e: Error) => Alert.alert("Could not optimize", e.message),
  });

  const accept = useMutation({
    mutationFn: () => api.updateRecipe(id, result!.recipe),
    onSuccess: (r) => {
      qc.setQueryData(["recipe", id], r);
      void qc.invalidateQueries({ queryKey: ["recipes"] });
      router.back();
    },
    onError: (e: Error) => Alert.alert("Could not save", e.message),
  });

  if (!recipe) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;

  if (result) {
    const r = result.recipe;
    const d = diffIngredients(recipe.ingredients, r.ingredients);
    const stepsDiffer = stepsChanged(recipe.steps, r.steps);
    return (
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
        <Text style={{ fontSize: 22, fontWeight: "800", color: colors.text }}>{r.title}</Text>
        <Heading>What changed</Heading>
        {result.changes.map((c, i) => <Text key={i} style={{ color: colors.text, paddingVertical: 2 }}>• {c}</Text>)}

        <Heading>Ingredients</Heading>
        {d.added.map((i, k) => <Text key={`a${k}`} style={{ color: colors.good }}>+ {formatIngredient(i)}</Text>)}
        {d.removed.map((i, k) => <Text key={`r${k}`} style={{ color: colors.danger, textDecorationLine: "line-through" }}>− {formatIngredient(i)}</Text>)}
        {d.changed.map((c, k) => <Text key={`c${k}`} style={{ color: colors.text }}>~ {formatIngredient(c.before)} → {formatIngredient(c.after)}</Text>)}
        {!d.added.length && !d.removed.length && !d.changed.length && <Text style={{ color: colors.muted }}>No ingredient changes.</Text>}

        <Heading>Steps {stepsDiffer ? "(updated)" : "(unchanged)"}</Heading>
        {stepsDiffer && r.steps.map((s, i) => <Text key={i} style={{ color: colors.text, marginBottom: 6 }}>{i + 1}. {s.text}</Text>)}
        {(r.servings !== recipe.servings || r.timeMinutes !== recipe.timeMinutes) && (
          <Text style={{ color: colors.muted, marginTop: 8 }}>
            Servings {recipe.servings} → {r.servings}. Time {recipe.timeMinutes ?? "?"} → {r.timeMinutes ?? "?"} min.
          </Text>
        )}

        <View style={{ height: 20 }} />
        <Button title="Apply to my recipe" loading={accept.isPending} onPress={() => accept.mutate()} />
        <View style={{ height: 10 }} />
        <Button variant="secondary" title="Try a different goal" onPress={() => setResult(null)} />
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 12 }}>
          {recipe.canRevert ? "You can revert to the original AI version later." : "This replaces the current version."}
        </Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.muted, marginBottom: 8 }}>Pick a goal. You will see the proposed changes before anything is saved.</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {OPTIMIZE_GOALS.map((g) => <Chip key={g.key} label={g.label} selected={goal === g.key} onPress={() => setGoal(g.key)} />)}
      </View>
      {goal === "scale_servings" && <Field label="New number of servings" value={servings} onChangeText={setServings} keyboardType="number-pad" />}
      {goal === "custom" && <Field label="What should change?" value={instructions} onChangeText={setInstructions} multiline placeholder="e.g. make it less spicy and use an air fryer" maxLength={500} />}
      <View style={{ height: 12 }} />
      <Button title="✨ Suggest changes" loading={propose.isPending} onPress={() => propose.mutate()} />
    </ScrollView>
  );
}
