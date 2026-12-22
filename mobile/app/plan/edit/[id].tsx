import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import { ActivityIndicator, Alert } from "react-native";
import { api } from "../../../src/api/client";
import { PlanForm } from "../../../src/components/PlanForm";
import { colors } from "../../../src/theme";

export default function EditPlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["plan", id], queryFn: () => api.getPlan(id) });
  const save = useMutation({
    mutationFn: (v: { name: string; date: string | null; notes: string }) => api.updatePlan(id, v),
    onSuccess: (p) => {
      qc.setQueryData(["plan", id], p);
      void qc.invalidateQueries({ queryKey: ["plans"] });
      router.back();
    },
    onError: (e: Error) => Alert.alert("Could not save", e.message),
  });
  if (!data) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;
  return <PlanForm initial={data} submitLabel="Save" submitting={save.isPending} onSubmit={(v) => save.mutate(v)} />;
}
