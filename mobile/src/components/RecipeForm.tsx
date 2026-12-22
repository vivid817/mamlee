import React, { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import type { RecipeContent } from "../api/types";
import { parseTags } from "../lib/diff";
import { colors } from "../theme";
import { Button, Field, Heading } from "./ui";

type Props = {
  initial: RecipeContent;
  submitLabel: string;
  submitting?: boolean;
  onSubmit: (r: RecipeContent) => void;
  header?: React.ReactNode;
};

export function RecipeForm({ initial, submitLabel, submitting, onSubmit, header }: Props) {
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [cuisine, setCuisine] = useState(initial.cuisine);
  const [servings, setServings] = useState(String(initial.servings));
  const [time, setTime] = useState(initial.timeMinutes != null ? String(initial.timeMinutes) : "");
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [ings, setIngs] = useState(initial.ingredients.map((i) => ({ ...i, unit: i.unit ?? "", note: i.note ?? "" })));
  const [steps, setSteps] = useState(initial.steps.map((s) => s.text));

  function submit() {
    const sv = Number.parseInt(servings, 10);
    const tm = time.trim() === "" ? null : Number.parseInt(time, 10);
    const cleanIngs = ings.filter((i) => i.name.trim());
    const cleanSteps = steps.map((t) => t.trim()).filter(Boolean);
    if (!title.trim()) return Alert.alert("Title is required");
    if (!Number.isInteger(sv) || sv < 1) return Alert.alert("Servings must be a whole number of 1 or more");
    if (tm !== null && (!Number.isInteger(tm) || tm < 0)) return Alert.alert("Time must be a whole number of minutes");
    if (!cleanIngs.length) return Alert.alert("Add at least one ingredient");
    if (!cleanSteps.length) return Alert.alert("Add at least one step");
    onSubmit({
      title: title.trim(), description: description.trim(), cuisine: cuisine.trim(),
      servings: sv, timeMinutes: tm, tags: parseTags(tags),
      ingredients: cleanIngs.map((i) => ({ name: i.name.trim(), quantity: i.quantity.trim(), unit: i.unit.trim(), note: i.note.trim() })),
      steps: cleanSteps.map((text) => ({ text })),
    });
  }

  const setIng = (idx: number, patch: Partial<(typeof ings)[number]>) =>
    setIngs((cur) => cur.map((x, i) => (i === idx ? { ...x, ...patch } : x)));

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      {header}
      <Field label="Title" value={title} onChangeText={setTitle} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}><Field label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><Field label="Time (min)" value={time} onChangeText={setTime} keyboardType="number-pad" /></View>
      </View>
      <Field label="Cuisine" value={cuisine} onChangeText={setCuisine} />
      <Field label="Tags (comma separated)" value={tags} onChangeText={setTags} autoCapitalize="none" />

      <Heading>Ingredients</Heading>
      <Text style={{ color: colors.muted, fontSize: 12, marginBottom: 8 }}>Quantities are estimates from the photo. Adjust them to taste.</Text>
      {ings.map((ing, idx) => (
        <View key={idx} style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
          <View style={{ width: 62 }}><Field placeholder="Qty" value={ing.quantity} onChangeText={(v) => setIng(idx, { quantity: v })} /></View>
          <View style={{ width: 66 }}><Field placeholder="Unit" value={ing.unit} onChangeText={(v) => setIng(idx, { unit: v })} autoCapitalize="none" /></View>
          <View style={{ flex: 1 }}><Field placeholder="Ingredient" value={ing.name} onChangeText={(v) => setIng(idx, { name: v })} /></View>
          <Text accessibilityRole="button" accessibilityLabel="Remove ingredient"
            onPress={() => setIngs((c) => c.filter((_, i) => i !== idx))}
            style={{ color: colors.danger, fontSize: 22, paddingHorizontal: 6, paddingTop: 8 }}>×</Text>
        </View>
      ))}
      <Button variant="secondary" title="+ Add ingredient" onPress={() => setIngs((c) => [...c, { name: "", quantity: "", unit: "", note: "" }])} />

      <Heading>Steps</Heading>
      {steps.map((t, idx) => (
        <View key={idx} style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
          <Text style={{ width: 22, paddingTop: 12, color: colors.muted }}>{idx + 1}.</Text>
          <View style={{ flex: 1 }}>
            <Field multiline value={t} onChangeText={(v) => setSteps((c) => c.map((x, i) => (i === idx ? v : x)))} />
          </View>
          <Text accessibilityRole="button" accessibilityLabel="Remove step"
            onPress={() => setSteps((c) => c.filter((_, i) => i !== idx))}
            style={{ color: colors.danger, fontSize: 22, paddingHorizontal: 6, paddingTop: 8 }}>×</Text>
        </View>
      ))}
      <Button variant="secondary" title="+ Add step" onPress={() => setSteps((c) => [...c, ""])} />

      <View style={{ height: 24 }} />
      <Button title={submitLabel} onPress={submit} loading={submitting} />
    </ScrollView>
  );
}
