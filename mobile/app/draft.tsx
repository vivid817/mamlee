import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React from "react";
import { Alert, Text, View } from "react-native";
import { api, photoSrc } from "../src/api/client";
import type { GenerateResult } from "../src/api/types";
import { RecipeForm } from "../src/components/RecipeForm";
import { cx } from "../src/components/ui";

export default function Draft() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data } = useQuery<GenerateResult | undefined>({ queryKey: ["draft"], queryFn: () => undefined, enabled: false });

  const save = useMutation({
    mutationFn: (content: Parameters<typeof api.createRecipe>[0]) => api.createRecipe(content),
    onSuccess: (r) => {
      qc.removeQueries({ queryKey: ["draft"] });
      void qc.invalidateQueries({ queryKey: ["recipes"] });
      router.replace({ pathname: "/recipe/[id]", params: { id: r.id } });
    },
    onError: (e: Error) => Alert.alert("Could not save", e.message),
  });

  if (!data) return <Text className="p-5 text-muted">No draft to show.</Text>;
  const { draft, photo } = data;
  const lowConfidence = draft.confidence < 0.5;

  return (
    <RecipeForm
      initial={draft}
      submitLabel="Save to my recipe book"
      submitting={save.isPending}
      onSubmit={(content) => save.mutate({ ...content, photoIds: [photo.id], isAiGenerated: true })}
      initialVisibility="public"
      header={
        <View className="mb-3">
          <Image source={{ uri: photoSrc(photo.url)! }} style={{ width: "100%", aspectRatio: 1.4, borderRadius: 12 }} contentFit="cover" />
          <View className={cx("mt-2.5 rounded-[10px] p-2.5", lowConfidence ? "bg-[#fdecea]" : "bg-chip")}>
            <Text className="font-semibold text-ink">
              {lowConfidence ? "Low confidence. " : ""}AI confidence: {Math.round(draft.confidence * 100)}%
            </Text>
            {draft.caveats.map((c, i) => <Text key={i} className="mt-1 text-muted">• {c}</Text>)}
          </View>
        </View>
      }
    />
  );
}
