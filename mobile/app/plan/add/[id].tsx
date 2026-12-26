import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { api, photoSrc } from "../../../src/api/client";
import { COURSES, type Course, type Plan } from "../../../src/api/types";
import { CoursePicker } from "../../../src/components/CoursePicker";
import { Button, cx, Field } from "../../../src/components/ui";
import { colors } from "../../../src/theme";

const isCourse = (v: unknown): v is Course => COURSES.some((c) => c.key === v);

function Tabs({ value, onChange }: { value: "book" | "new"; onChange: (v: "book" | "new") => void }) {
  const tab = (key: "book" | "new", label: string) => (
    <Pressable key={key} onPress={() => onChange(key)} accessibilityRole="tab" accessibilityState={{ selected: value === key }}
      className={cx("flex-1 items-center rounded-[10px] py-2.5", value === key ? "bg-card" : "bg-transparent")}>
      <Text className={cx("font-semibold", value === key ? "text-ink" : "text-muted")}>{label}</Text>
    </Pressable>
  );
  return (
    <View className="mb-3 flex-row rounded-xl bg-chip p-1">
      {tab("book", "My recipes")}
      {tab("new", "New recipe")}
    </View>
  );
}

export default function AddRecipesToPlan() {
  const { id, course: courseParam } = useLocalSearchParams<{ id: string; course?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [mode, setMode] = useState<"book" | "new">("book");
  const [course, setCourse] = useState<Course>(isCourse(courseParam) ? courseParam : "main");
  const [q, setQ] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const plan = useQuery({ queryKey: ["plan", id], queryFn: () => api.getPlan(id) });
  const recipes = useQuery({
    queryKey: ["recipes", q.trim(), false],
    queryFn: () => api.listRecipes({ q: q.trim() || undefined }),
    placeholderData: (prev) => prev,
  });

  const onPlan = (p: Plan) => {
    qc.setQueryData(["plan", id], p);
    void qc.invalidateQueries({ queryKey: ["plans"] });
    void qc.invalidateQueries({ queryKey: ["recipePlans"] });
  };

  const toggle = useMutation({
    mutationFn: async (recipeId: string) => {
      const existing = plan.data?.items.find((i) => i.recipe.id === recipeId);
      return existing ? api.removeFromPlan(id, existing.id) : api.addToPlan(id, recipeId, course);
    },
    onSuccess: onPlan,
    onError: (e: Error) => Alert.alert("Could not update the plan", e.message),
  });

  const create = useMutation({
    mutationFn: () => api.generateForPlan(id, { title: title.trim(), description: description.trim() || undefined, course }),
    onSuccess: ({ plan: p }) => {
      onPlan(p);
      void qc.invalidateQueries({ queryKey: ["recipes"] });
      router.back();
    },
    onError: (e: Error) => Alert.alert("Could not create the recipe", e.message),
  });

  const courseLabel = COURSES.find((c) => c.key === course)!.label.toLowerCase();
  const inPlan = new Map((plan.data?.items ?? []).map((i) => [i.recipe.id, i.course]));

  const header = (
    <View>
      <Tabs value={mode} onChange={setMode} />
      <Text className="mb-1.5 text-muted">Add as</Text>
      <CoursePicker value={course} onChange={setCourse} />
    </View>
  );

  if (mode === "new") {
    return (
      <ScrollView contentContainerClassName="p-3.5 pb-10" keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: `Add ${courseLabel}` }} />
        {header}
        <Field label="Dish" value={title} onChangeText={setTitle} placeholder="e.g. Roast potatoes" maxLength={120} editable={!create.isPending} />
        <Field label="Description (optional)" value={description} onChangeText={setDescription} multiline maxLength={1000}
          placeholder="e.g. extra crispy, cooked in goose fat" editable={!create.isPending} />
        <Button title="✨ Create recipe" loading={create.isPending}
          onPress={() => (title.trim() ? create.mutate() : Alert.alert("Enter the name of the dish"))} />
        <Text className="mt-3 text-xs text-muted">
          {create.isPending
            ? "Writing the recipe. This can take 10 to 20 seconds."
            : `The app writes a basic recipe, saves it to your book and adds it to this plan as a ${courseLabel}. You can edit it afterwards.`}
        </Text>
      </ScrollView>
    );
  }

  return (
    <View className="flex-1">
      <Stack.Screen options={{ title: `Add ${courseLabel}` }} />
      <FlatList
        data={recipes.data}
        keyExtractor={(r) => r.id}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="p-3.5 pb-10"
        ListHeaderComponent={
          <View>
            {header}
            <Field placeholder="Search your recipes" value={q} onChangeText={setQ} autoCapitalize="none" />
            {recipes.isLoading && <ActivityIndicator className="mt-5" color={colors.primary} />}
          </View>
        }
        ListEmptyComponent={recipes.isLoading ? undefined : (
          <View className="mt-4 items-center">
            <Text className="mb-3 text-center text-muted">
              {q ? "No recipes match." : "Your recipe book is empty."}
            </Text>
            <Button variant="secondary" title="Create a new recipe instead"
              onPress={() => { setTitle(q.trim()); setMode("new"); }} />
          </View>
        )}
        renderItem={({ item }) => {
          const added = inPlan.get(item.id);
          const src = photoSrc(item.coverPhotoUrl);
          return (
            <Pressable onPress={() => toggle.mutate(item.id)} disabled={toggle.isPending}
              accessibilityRole="checkbox" accessibilityState={{ checked: !!added }}
              className={cx("mb-2 flex-row items-center gap-2.5 rounded-card border bg-card p-2.5", added ? "border-primary" : "border-line")}>
              {src ? <Image source={{ uri: src }} style={{ width: 48, height: 48, borderRadius: 8 }} />
                : <View className="h-12 w-12 rounded-lg bg-chip" />}
              <Text className="flex-1 text-base text-ink" numberOfLines={2}>{item.title}</Text>
              <Text className={cx("font-semibold", added ? "text-primary" : "text-muted")}>
                {added ? `✓ ${COURSES.find((c) => c.key === added)!.label}` : "Add"}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
