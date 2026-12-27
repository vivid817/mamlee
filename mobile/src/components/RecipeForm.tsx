import React, { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { PRICE_TIERS, type PriceTier, type RecipeContent, type Visibility } from "../api/types";
import { parseTags } from "../lib/diff";
import { Button, Chip, Field, Heading } from "./ui";

type Props = {
  initial: RecipeContent;
  initialVisibility?: Visibility;
  initialPriceTier?: PriceTier;
  submitLabel: string;
  submitting?: boolean;
  onSubmit: (r: RecipeContent & { visibility: Visibility; priceTier: PriceTier }) => void;
  header?: React.ReactNode;
};

export function RecipeForm({
  initial, initialVisibility = "public", initialPriceTier = "free", submitLabel, submitting, onSubmit, header,
}: Props) {
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [cuisine, setCuisine] = useState(initial.cuisine);
  const [servings, setServings] = useState(String(initial.servings));
  const [time, setTime] = useState(initial.timeMinutes != null ? String(initial.timeMinutes) : "");
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [ings, setIngs] = useState(initial.ingredients.map((i) => ({ ...i, unit: i.unit ?? "", note: i.note ?? "" })));
  const [steps, setSteps] = useState(initial.steps.map((s) => s.text));
  const [visibility, setVisibility] = useState<Visibility>(initialVisibility);
  const [priceTier, setPriceTier] = useState<PriceTier>(initialPriceTier);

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
      visibility, priceTier,
    });
  }

  const setIng = (idx: number, patch: Partial<(typeof ings)[number]>) =>
    setIngs((cur) => cur.map((x, i) => (i === idx ? { ...x, ...patch } : x)));

  return (
    <ScrollView contentContainerClassName="p-4 pb-12" keyboardShouldPersistTaps="handled">
      {header}
      <Field label="Title" value={title} onChangeText={setTitle} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <View className="flex-row gap-2.5">
        <View className="flex-1"><Field label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad" /></View>
        <View className="flex-1"><Field label="Time (min)" value={time} onChangeText={setTime} keyboardType="number-pad" /></View>
      </View>
      <Field label="Cuisine" value={cuisine} onChangeText={setCuisine} />
      <Field label="Tags (comma separated)" value={tags} onChangeText={setTags} autoCapitalize="none" />

      <Text className="mb-1 mt-2 text-xs font-semibold text-muted">VISIBILITY</Text>
      <View className="flex-row">
        <Chip label="🌍 Public" selected={visibility === "public"} onPress={() => setVisibility("public")} />
        <Chip label="🔒 Private" selected={visibility === "private"}
          onPress={() => { setVisibility("private"); setPriceTier("free"); }} />
      </View>
      <Text className="mb-1 text-xs text-muted">
        {visibility === "public" ? "Anyone can see this recipe on the Home feed." : "Only you can see this recipe."}
      </Text>

      {visibility === "public" && (
        <>
          <Text className="mb-1 mt-2 text-xs font-semibold text-muted">PRICE</Text>
          <View className="flex-row flex-wrap">
            {PRICE_TIERS.map((t) => (
              <Chip key={t.key} label={t.label} selected={priceTier === t.key} onPress={() => setPriceTier(t.key)} />
            ))}
          </View>
          <Text className="mb-1 text-xs text-muted">
            {priceTier === "free"
              ? "Anyone can see the full ingredients and steps for free."
              : "Only you and buyers can see the ingredients and steps. You keep 80% of each sale."}
          </Text>
        </>
      )}

      <Heading>Ingredients</Heading>
      <Text className="mb-2 text-xs text-muted">Quantities are estimates from the photo. Adjust them to taste.</Text>
      {ings.map((ing, idx) => (
        <View key={idx} className="flex-row items-start gap-1.5">
          <View className="w-[62px]"><Field placeholder="Qty" value={ing.quantity} onChangeText={(v) => setIng(idx, { quantity: v })} /></View>
          <View className="w-[66px]"><Field placeholder="Unit" value={ing.unit} onChangeText={(v) => setIng(idx, { unit: v })} autoCapitalize="none" /></View>
          <View className="flex-1"><Field placeholder="Ingredient" value={ing.name} onChangeText={(v) => setIng(idx, { name: v })} /></View>
          <Text accessibilityRole="button" accessibilityLabel="Remove ingredient"
            onPress={() => setIngs((c) => c.filter((_, i) => i !== idx))}
            className="px-1.5 pt-2 text-[22px] text-danger">×</Text>
        </View>
      ))}
      <Button variant="secondary" title="+ Add ingredient" onPress={() => setIngs((c) => [...c, { name: "", quantity: "", unit: "", note: "" }])} />

      <Heading>Steps</Heading>
      {steps.map((t, idx) => (
        <View key={idx} className="flex-row items-start gap-1.5">
          <Text className="w-[22px] pt-3 text-muted">{idx + 1}.</Text>
          <View className="flex-1">
            <Field multiline value={t} onChangeText={(v) => setSteps((c) => c.map((x, i) => (i === idx ? v : x)))} />
          </View>
          <Text accessibilityRole="button" accessibilityLabel="Remove step"
            onPress={() => setSteps((c) => c.filter((_, i) => i !== idx))}
            className="px-1.5 pt-2 text-[22px] text-danger">×</Text>
        </View>
      ))}
      <Button variant="secondary" title="+ Add step" onPress={() => setSteps((c) => [...c, ""])} />

      <View className="h-6" />
      <Button title={submitLabel} onPress={submit} loading={submitting} />
    </ScrollView>
  );
}
