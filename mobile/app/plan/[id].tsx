import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { api, photoSrc } from "../../src/api/client";
import { COURSES, type Course, type Plan, type PlanItem } from "../../src/api/types";
import { CoursePicker } from "../../src/components/CoursePicker";
import { IngredientsPill } from "../../src/components/PlanIngredients";
import { Button, Chip, Heading } from "../../src/components/ui";
import { runSequential } from "../../src/lib/batch";
import { countdownLabel, formatPlanDate, fromDateString, toDateString } from "../../src/lib/plans";
import { colors } from "../../src/theme";

export default function PlanDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["plan", id], queryFn: () => api.getPlan(id) });
  const [editing, setEditing] = useState<string | null>(null); // item whose course is being changed
  const [picProgress, setPicProgress] = useState<{ done: number; total: number } | null>(null);
  const [picking, setPicking] = useState(false);

  async function generateMissingPictures(missing: PlanItem[]) {
    const result = await runSequential(
      missing.map((i) => ({ id: i.recipe.id, title: i.recipe.title })),
      async (r) => {
        await api.generatePicture(r.id);
        // Refresh after each picture so it appears straight away.
        qc.setQueryData(["plan", id], await api.getPlan(id));
      },
      (done, total) => setPicProgress({ done, total }),
    );
    setPicProgress(null);
    void qc.invalidateQueries({ queryKey: ["plans"] });
    void qc.invalidateQueries({ queryKey: ["recipes"] });
    void qc.invalidateQueries({ queryKey: ["recipe"] });
    if (result.failed.length) {
      const lines = result.failed.map((f) => `• ${f.title}: ${f.error}`).join("\n");
      Alert.alert(
        result.stoppedEarly ? "Stopped generating pictures" : `${result.done} of ${missing.length} pictures created`,
        lines,
      );
    }
  }

  const onPlan = (p: Plan) => {
    qc.setQueryData(["plan", id], p);
    void qc.invalidateQueries({ queryKey: ["plans"] });
  };
  const onError = (e: Error) => Alert.alert("Something went wrong", e.message);
  const setCourse = useMutation({
    mutationFn: ({ itemId, course }: { itemId: string; course: Course }) => api.setItemCourse(id, itemId, course),
    onSuccess: (p) => { onPlan(p); setEditing(null); }, onError,
  });
  const remove = useMutation({ mutationFn: (itemId: string) => api.removeFromPlan(id, itemId), onSuccess: onPlan, onError });
  const setDate = useMutation({
    mutationFn: (date: string | null) => api.updatePlan(id, { date }),
    onSuccess: onPlan, onError,
  });
  const del = useMutation({
    mutationFn: () => api.deletePlan(id),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["plan", id] });
      void qc.invalidateQueries({ queryKey: ["plans"] });
      void qc.invalidateQueries({ queryKey: ["recipePlans"] });
      router.back();
    },
    onError,
  });

  if (q.isLoading) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  const plan = q.data;
  if (!plan) return <Text className="p-5 text-danger">{(q.error as Error)?.message ?? "Plan not found"}</Text>;

  const countdown = countdownLabel(plan.date);

  function onPickDate(e: DateTimePickerEvent, d?: Date) {
    // Android shows a dialog that closes itself; iOS shows an inline calendar.
    if (Platform.OS === "android") setPicking(false);
    if (e.type === "set" && d) setDate.mutate(toDateString(d));
  }

  const row = (item: PlanItem) => {
    const src = photoSrc(item.recipe.coverPhotoUrl);
    return (
      <View key={item.id} className="mb-2 rounded-card border border-line bg-card p-2.5">
        <View className="flex-row items-center gap-2.5">
          <Pressable className="flex-1 flex-row items-center gap-2.5" accessibilityRole="button"
            onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: item.recipe.id } })}>
            {src ? <Image source={{ uri: src }} style={{ width: 52, height: 52, borderRadius: 8 }} />
              : <View className="h-[52px] w-[52px] items-center justify-center rounded-lg bg-chip"><Text>🍽️</Text></View>}
            <View className="flex-1">
              <Text className="text-base font-semibold text-ink" numberOfLines={2}>{item.recipe.title}</Text>
              <Text className="text-xs text-muted">
                {[item.recipe.timeMinutes ? `${item.recipe.timeMinutes} min` : null, `${item.recipe.servings} servings`].filter(Boolean).join(" · ")}
              </Text>
            </View>
          </Pressable>
          <Text accessibilityRole="button" accessibilityLabel="Change course" onPress={() => setEditing(editing === item.id ? null : item.id)}
            className="px-1.5 text-primary">Course</Text>
          <Text accessibilityRole="button" accessibilityLabel={`Remove ${item.recipe.title} from plan`}
            onPress={() => remove.mutate(item.id)} className="px-1.5 text-[22px] text-danger">×</Text>
        </View>
        {editing === item.id && (
          <View className="mt-2.5">
            <CoursePicker value={item.course} onChange={(course) => setCourse.mutate({ itemId: item.id, course })} />
          </View>
        )}
      </View>
    );
  };

  return (
    <ScrollView contentContainerClassName="p-4 pb-12">
      <Stack.Screen options={{
        title: "",
        headerRight: () => (
          <Text accessibilityRole="button" onPress={() => router.push({ pathname: "/plan/edit/[id]", params: { id } })}
            className="text-base text-primary">Edit</Text>
        ),
      }} />
      <Text className="text-[26px] font-extrabold text-ink">{plan.name}</Text>
      <View className="mt-1.5 flex-row flex-wrap items-center justify-between gap-2">
        <Pressable accessibilityRole="button" accessibilityLabel="Change the plan's date" onPress={() => setPicking((v) => !v)}
          className="flex-row flex-wrap items-center">
          <Text className="mr-2 text-muted underline">{formatPlanDate(plan.date)}</Text>
          {countdown && <Chip label={countdown} />}
        </Pressable>
        <IngredientsPill plan={plan} />
      </View>
      {picking && (
        <View className="mt-1.5">
          <DateTimePicker
            mode="date"
            value={plan.date ? fromDateString(plan.date) : new Date()}
            display={Platform.OS === "ios" ? "inline" : "default"}
            onChange={onPickDate}
          />
          {plan.date && (
            <Chip label="Clear date" onPress={() => { setDate.mutate(null); setPicking(false); }} />
          )}
        </View>
      )}
      {plan.notes ? <Text className="mt-2 leading-[21px] text-ink">{plan.notes}</Text> : null}

      {(() => {
        const missing = plan.items.filter((i) => !i.recipe.coverPhotoUrl);
        if (picProgress) {
          return (
            <View className="mt-3.5 flex-row items-center gap-2.5 rounded-card bg-chip p-3">
              <ActivityIndicator color={colors.primary} />
              <Text className="flex-1 text-ink">
                Creating pictures: {Math.min(picProgress.done + 1, picProgress.total)} of {picProgress.total}. Each takes up to a minute.
              </Text>
            </View>
          );
        }
        if (!missing.length) return null;
        return (
          <View className="mt-3.5">
            <Button variant="secondary" title={`✨ Generate missing pictures (${missing.length})`}
              onPress={() => Alert.alert(
                "Generate pictures?",
                `Creates an AI picture for ${missing.length} ${missing.length === 1 ? "dish" : "dishes"} without a photo. Pictures are labelled "AI image".`,
                [{ text: "Cancel", style: "cancel" }, { text: "Generate", onPress: () => void generateMissingPictures(missing) }],
              )} />
          </View>
        );
      })()}

      {COURSES.map((c) => {
        const items = plan.items.filter((i) => i.course === c.key);
        return (
          <View key={c.key}>
            <View className="flex-row items-center justify-between">
              <Heading>{c.label}</Heading>
              <Pressable accessibilityRole="button" accessibilityLabel={`Add ${c.label.toLowerCase()}`} hitSlop={8}
                onPress={() => router.push({ pathname: "/plan/add/[id]", params: { id, course: c.key } })}
                className="mt-2.5 rounded-2xl bg-chip px-3 py-1.5">
                <Text className="font-semibold text-primary">+ Add</Text>
              </Pressable>
            </View>
            {items.length ? items.map(row) : <Text className="mb-1 text-muted">Nothing yet</Text>}
          </View>
        );
      })}

      <View className="h-7" />
      <Button variant="danger" title="Delete plan" loading={del.isPending}
        onPress={() => Alert.alert("Delete this plan?", "The recipes stay in your recipe book.", [
          { text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => del.mutate() },
        ])} />
    </ScrollView>
  );
}
