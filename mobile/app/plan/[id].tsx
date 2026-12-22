import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { api, photoSrc } from "../../src/api/client";
import { COURSES, type Course, type Plan, type PlanItem } from "../../src/api/types";
import { CoursePicker } from "../../src/components/CoursePicker";
import { Button, Chip, Heading } from "../../src/components/ui";
import { runSequential } from "../../src/lib/batch";
import { countdownLabel, formatPlanDate } from "../../src/lib/plans";
import { colors, radius } from "../../src/theme";

export default function PlanDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["plan", id], queryFn: () => api.getPlan(id) });
  const [editing, setEditing] = useState<string | null>(null); // item whose course is being changed
  const [picProgress, setPicProgress] = useState<{ done: number; total: number } | null>(null);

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

  if (q.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;
  const plan = q.data;
  if (!plan) return <Text style={{ padding: 20, color: colors.danger }}>{(q.error as Error)?.message ?? "Plan not found"}</Text>;

  const countdown = countdownLabel(plan.date);

  const row = (item: PlanItem) => {
    const src = photoSrc(item.recipe.coverPhotoUrl);
    return (
      <View key={item.id} style={{ backgroundColor: colors.card, borderRadius: radius, borderWidth: 1, borderColor: colors.border, marginBottom: 8, padding: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }} accessibilityRole="button"
            onPress={() => router.push({ pathname: "/recipe/[id]", params: { id: item.recipe.id } })}>
            {src ? <Image source={{ uri: src }} style={{ width: 52, height: 52, borderRadius: 8 }} />
              : <View style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: colors.chip, alignItems: "center", justifyContent: "center" }}><Text>🍽️</Text></View>}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: "600", color: colors.text }} numberOfLines={2}>{item.recipe.title}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                {[item.recipe.timeMinutes ? `${item.recipe.timeMinutes} min` : null, `${item.recipe.servings} servings`].filter(Boolean).join(" · ")}
              </Text>
            </View>
          </Pressable>
          <Text accessibilityRole="button" accessibilityLabel="Change course" onPress={() => setEditing(editing === item.id ? null : item.id)}
            style={{ color: colors.primary, paddingHorizontal: 6 }}>Course</Text>
          <Text accessibilityRole="button" accessibilityLabel={`Remove ${item.recipe.title} from plan`}
            onPress={() => remove.mutate(item.id)} style={{ color: colors.danger, fontSize: 22, paddingHorizontal: 6 }}>×</Text>
        </View>
        {editing === item.id && (
          <View style={{ marginTop: 10 }}>
            <CoursePicker value={item.course} onChange={(course) => setCourse.mutate({ itemId: item.id, course })} />
          </View>
        )}
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <Stack.Screen options={{
        title: "",
        headerRight: () => (
          <Text accessibilityRole="button" onPress={() => router.push({ pathname: "/plan/edit/[id]", params: { id } })}
            style={{ color: colors.primary, fontSize: 16 }}>Edit</Text>
        ),
      }} />
      <Text style={{ fontSize: 26, fontWeight: "800", color: colors.text }}>{plan.name}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
        <Text style={{ color: colors.muted, marginRight: 8 }}>{formatPlanDate(plan.date)}</Text>
        {countdown && <Chip label={countdown} />}
      </View>
      {plan.notes ? <Text style={{ color: colors.text, marginTop: 8, lineHeight: 21 }}>{plan.notes}</Text> : null}

      {(() => {
        const missing = plan.items.filter((i) => !i.recipe.coverPhotoUrl);
        if (picProgress) {
          return (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14, padding: 12, borderRadius: radius, backgroundColor: colors.chip }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={{ color: colors.text, flex: 1 }}>
                Creating pictures: {Math.min(picProgress.done + 1, picProgress.total)} of {picProgress.total}. Each takes up to a minute.
              </Text>
            </View>
          );
        }
        if (!missing.length) return null;
        return (
          <View style={{ marginTop: 14 }}>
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
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Heading>{c.label}</Heading>
              <Pressable accessibilityRole="button" accessibilityLabel={`Add ${c.label.toLowerCase()}`} hitSlop={8}
                onPress={() => router.push({ pathname: "/plan/add/[id]", params: { id, course: c.key } })}
                style={{ backgroundColor: colors.chip, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, marginTop: 10 }}>
                <Text style={{ color: colors.primary, fontWeight: "600" }}>+ Add</Text>
              </Pressable>
            </View>
            {items.length ? items.map(row) : <Text style={{ color: colors.muted, marginBottom: 4 }}>Nothing yet</Text>}
          </View>
        );
      })}

      <View style={{ height: 28 }} />
      <Button variant="danger" title="Delete plan" loading={del.isPending}
        onPress={() => Alert.alert("Delete this plan?", "The recipes stay in your recipe book.", [
          { text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: () => del.mutate() },
        ])} />
    </ScrollView>
  );
}
