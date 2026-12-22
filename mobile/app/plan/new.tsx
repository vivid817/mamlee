import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React from "react";
import { Alert } from "react-native";
import { api } from "../../src/api/client";
import { PlanForm } from "../../src/components/PlanForm";

export default function NewPlan() {
  const router = useRouter();
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: api.createPlan,
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ["plans"] });
      router.replace({ pathname: "/plan/[id]", params: { id: p.id } });
    },
    onError: (e: Error) => Alert.alert("Could not create the plan", e.message),
  });
  return (
    <PlanForm showPresets initial={{ name: "", date: null, notes: "" }} submitLabel="Create plan"
      submitting={create.isPending} onSubmit={(v) => create.mutate(v)} />
  );
}
