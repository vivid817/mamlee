import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import { ActivityIndicator, Alert } from "react-native";
import { api } from "../../../src/api/client";
import { RecipeForm } from "../../../src/components/RecipeForm";
import { colors } from "../../../src/theme";

export default function EditRecipe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["recipe", id], queryFn: () => api.getRecipe(id) });
  const save = useMutation({
    mutationFn: (c: Parameters<typeof api.updateRecipe>[1]) => api.updateRecipe(id, c),
    onSuccess: (r) => {
      qc.setQueryData(["recipe", id], r);
      void qc.invalidateQueries({ queryKey: ["recipes"] });
      router.back();
    },
    onError: (e: Error) => Alert.alert("Could not save", e.message),
  });
  if (!data) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  return (
    <RecipeForm initial={data} initialVisibility={data.visibility} initialPriceTier={data.priceTier} submitLabel="Save changes"
      submitting={save.isPending} onSubmit={(c) => save.mutate(c)} />
  );
}
