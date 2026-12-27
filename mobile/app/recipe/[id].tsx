import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { api, photoSrc } from "../../src/api/client";
import { PRICE_TIERS, type Recipe } from "../../src/api/types";
import { pickFromLibrary, takePhoto } from "../../src/components/pickImage";
import { AiBadge } from "../../src/components/AiBadge";
import { Button, Chip, Field, Heading } from "../../src/components/ui";
import { formatIngredient } from "../../src/lib/diff";
import { usePurchaseRecipe } from "../../src/lib/purchase";
import { colors } from "../../src/theme";

export default function RecipeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["recipe", id], queryFn: () => api.getRecipe(id) });
  const recipe = query.data;

  const [selected, setSelected] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  useEffect(() => { if (recipe) setNotes(recipe.notes); }, [recipe?.notes]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (r: Recipe) => {
    qc.setQueryData(["recipe", id], r);
    void qc.invalidateQueries({ queryKey: ["recipes"] });
  };
  const onError = (e: Error) => Alert.alert("Something went wrong", e.message);

  const patch = useMutation({ mutationFn: (p: Parameters<typeof api.updateRecipe>[1]) => api.updateRecipe(id, p), onSuccess: update, onError });
  const revert = useMutation({ mutationFn: () => api.revertRecipe(id), onSuccess: update, onError });
  const addPhoto = useMutation({ mutationFn: (uri: string) => api.addPhoto(id, uri), onSuccess: update, onError });
  const addUrl = useMutation({
    mutationFn: (url: string) => api.addPhotoFromUrl(id, url),
    onSuccess: (r) => { update(r); setPhotoUrl(""); setShowUrl(false); },
    onError,
  });
  const genPicture = useMutation({ mutationFn: () => api.generatePicture(id), onSuccess: update, onError });
  const estCalories = useMutation({ mutationFn: () => api.estimateCalories(id), onSuccess: update, onError });
  const setCover = useMutation({ mutationFn: (pid: string) => api.setCover(id, pid), onSuccess: update, onError });
  const delPhoto = useMutation({ mutationFn: (pid: string) => api.deletePhoto(id, pid), onSuccess: (r) => { update(r); setSelected(null); }, onError });
  const del = useMutation({
    mutationFn: () => api.deleteRecipe(id),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["recipe", id] });
      void qc.invalidateQueries({ queryKey: ["recipes"] });
      // The server also removes the recipe from any plans.
      void qc.invalidateQueries({ queryKey: ["plans"] });
      void qc.invalidateQueries({ queryKey: ["plan"] });
      router.back();
    },
    onError,
  });

  const { purchase } = usePurchaseRecipe();
  const buy = useMutation({
    mutationFn: () => purchase(id),
    onSuccess: (r) => {
      update(r);
      void qc.invalidateQueries({ queryKey: ["purchases"] });
      Alert.alert("Purchased!", "This recipe is now unlocked.");
    },
    onError: (e: Error) => Alert.alert("Could not complete purchase", e.message),
  });

  if (query.isLoading) return <ActivityIndicator className="mt-10" color={colors.primary} />;
  if (!recipe) return <Text className="p-5 text-danger">{(query.error as Error)?.message ?? "Recipe not found"}</Text>;

  const current = recipe.photos.find((p) => p.id === selected) ?? recipe.photos.find((p) => recipe.coverPhotoUrl === p.url) ?? recipe.photos[0];
  const notesDirty = notes !== recipe.notes;
  const confirm = (title: string, msg: string, action: () => void, label = "Delete") =>
    Alert.alert(title, msg, [{ text: "Cancel", style: "cancel" }, { text: label, style: "destructive", onPress: action }]);

  return (
    <ScrollView contentContainerClassName="pb-12" keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{
        title: recipe.title,
        headerRight: recipe.isOwner ? () => (
          <Text accessibilityRole="button" accessibilityLabel={recipe.favorite ? "Remove from favorites" : "Add to favorites"}
            onPress={() => patch.mutate({ favorite: !recipe.favorite })} className="text-2xl text-primary">
            {recipe.favorite ? "♥" : "♡"}
          </Text>
        ) : undefined,
      }} />

      {current ? (
        <View>
          <Image source={{ uri: photoSrc(current.url)! }} style={{ width: "100%", aspectRatio: 1.2 }} contentFit="cover" />
          {current.source === "ai" && <AiBadge className="absolute bottom-3 left-3" />}
        </View>
      ) : recipe.isOwner ? (
        <View className="aspect-[1.6] w-full items-center justify-center bg-chip p-6">
          {genPicture.isPending ? (
            <>
              <ActivityIndicator color={colors.primary} />
              <Text className="mt-2.5 text-center text-muted">Creating a picture of this dish. This can take up to a minute.</Text>
            </>
          ) : (
            <>
              <Text className="mb-2 text-4xl">🍽️</Text>
              <Button title="✨ Generate picture" onPress={() => genPicture.mutate()} />
              <Text className="mt-2 text-center text-xs text-muted">Or add your own photo below.</Text>
            </>
          )}
        </View>
      ) : (
        <View className="aspect-[1.6] w-full items-center justify-center bg-chip p-6">
          <Text className="text-4xl">🍽️</Text>
        </View>
      )}

      <View className="p-4">
        {!recipe.isOwner && recipe.author && (
          <Text accessibilityRole="link" className="mb-2.5 text-muted underline"
            onPress={() => router.push({ pathname: "/user/[id]", params: { id: recipe.author!.id } })}>
            by {recipe.author.displayName}
          </Text>
        )}
        {recipe.photos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-2">
            {recipe.photos.map((p) => (
              <Pressable key={p.id} onPress={() => setSelected(p.id)} className="mr-2" accessibilityLabel="Select photo">
                <Image source={{ uri: photoSrc(p.url)! }} style={{ width: 64, height: 64, borderRadius: 8, borderWidth: p.id === current?.id ? 2 : 0, borderColor: colors.primary }} />
              </Pressable>
            ))}
          </ScrollView>
        )}
        {recipe.isOwner && current && (
          <View className="mb-2 flex-row gap-2">
            {current.url !== recipe.coverPhotoUrl && <Chip label="Make cover" onPress={() => setCover.mutate(current.id)} />}
            <Chip label="Delete photo" onPress={() => confirm("Delete this photo?", "This cannot be undone.", () => delPhoto.mutate(current.id))} />
            {current.source === "url" && <Chip label="From web · private" />}
            {current.source === "ai" && <Chip label="AI image" />}
          </View>
        )}
        {recipe.isOwner && (
          <>
            <View className="flex-row flex-wrap">
              <Chip label="📷 Camera" onPress={async () => { const u = await takePhoto(); if (u) addPhoto.mutate(u); }} />
              <Chip label="🖼️ Library" onPress={async () => { const u = await pickFromLibrary(); if (u) addPhoto.mutate(u); }} />
              <Chip label="🔗 From web" selected={showUrl} onPress={() => setShowUrl((v) => !v)} />
              {addPhoto.isPending && <ActivityIndicator color={colors.primary} />}
            </View>
            {showUrl && (
              <View>
                <Field placeholder="https://example.com/photo.jpg" value={photoUrl} onChangeText={setPhotoUrl} autoCapitalize="none" keyboardType="url" autoCorrect={false} />
                <Button variant="secondary" title="Save image" loading={addUrl.isPending} onPress={() => photoUrl.trim() && addUrl.mutate(photoUrl.trim())} />
              </View>
            )}
          </>
        )}

        <Text className="mt-3.5 text-[26px] font-extrabold text-ink">{recipe.title}</Text>
        <Text className="mt-1 text-muted">
          {[recipe.cuisine, recipe.timeMinutes ? `${recipe.timeMinutes} min` : null, `${recipe.servings} servings`].filter(Boolean).join(" · ")}
        </Text>

        {recipe.priceTier !== "free" && (
          <View className="mt-2.5 rounded-[10px] border border-line bg-chip p-3">
            {recipe.locked ? (
              <>
                <Text className="font-semibold text-ink">
                  💰 This recipe costs {PRICE_TIERS.find((t) => t.key === recipe.priceTier)?.label}
                </Text>
                <Text className="mt-1 text-xs text-muted">Buy it to see the full ingredients and steps.</Text>
                <View className="mt-2.5">
                  <Button title={buy.isPending ? "Purchasing…" : `Buy for ${PRICE_TIERS.find((t) => t.key === recipe.priceTier)?.label}`}
                    loading={buy.isPending} onPress={() => buy.mutate()} />
                </View>
              </>
            ) : (
              <Text className="text-ink">
                {recipe.isOwner ? "💰 For sale at " : "✅ Purchased for "}
                {PRICE_TIERS.find((t) => t.key === recipe.priceTier)?.label}
              </Text>
            )}
          </View>
        )}

        {recipe.caloriesPerServing != null ? (
          <View className="mt-2 flex-row items-center gap-2">
            <Text className="text-muted">
              🔥 ~{recipe.caloriesPerServing} kcal / serving · ~{recipe.caloriesTotal} kcal total
            </Text>
            {recipe.isOwner && (
              <Chip label={estCalories.isPending ? "Updating…" : "Recalculate"} onPress={estCalories.isPending ? undefined : () => estCalories.mutate()} />
            )}
          </View>
        ) : recipe.isOwner ? (
          <View className="mt-2">
            <Chip label={estCalories.isPending ? "Estimating…" : "🔥 Estimate calories"} onPress={estCalories.isPending ? undefined : () => estCalories.mutate()} />
          </View>
        ) : null}
        {(recipe.caloriesPerServing != null || recipe.isOwner) && (
          <Text className="mt-0.5 text-xs text-muted">Calorie estimates are AI-generated, not lab measurements.</Text>
        )}

        {recipe.description ? <Text className="mt-2 leading-[21px] text-ink">{recipe.description}</Text> : null}
        {recipe.tags.length > 0 && (
          <View className="mt-2.5 flex-row flex-wrap">{recipe.tags.map((t) => <Chip key={t} label={`#${t}`} />)}</View>
        )}

        {recipe.isOwner && (
          <>
            <View className="mt-3.5 flex-row gap-2.5">
              <View className="flex-1"><Button variant="secondary" title="Edit" onPress={() => router.push({ pathname: "/recipe/edit/[id]", params: { id } })} /></View>
              <View className="flex-1"><Button title="✨ Optimize" onPress={() => router.push({ pathname: "/recipe/optimize/[id]", params: { id } })} /></View>
            </View>
            <View className="mt-2.5">
              <Button variant="secondary" title="🗓️  Add to plan" onPress={() => router.push({ pathname: "/recipe/plans/[id]", params: { id } })} />
            </View>
          </>
        )}

        {recipe.locked ? (
          <View className="mt-4 items-center rounded-[10px] bg-chip p-6">
            <Text className="text-3xl">🔒</Text>
            <Text className="mt-2 text-center text-muted">Buy this recipe to see the ingredients and steps.</Text>
          </View>
        ) : (
          <>
            <Heading>Ingredients</Heading>
            {recipe.ingredients.map((i, idx) => <Text key={idx} className="py-[3px] text-base text-ink">• {formatIngredient(i)}</Text>)}

            <Heading>Steps</Heading>
            {recipe.steps.map((s, idx) => (
              <View key={idx} className="mb-2.5 flex-row">
                <Text className="w-[26px] font-bold text-primary">{idx + 1}.</Text>
                <Text className="flex-1 text-base leading-[22px] text-ink">{s.text}</Text>
              </View>
            ))}
          </>
        )}

        {recipe.isOwner && (
          <>
            <Heading>My notes</Heading>
            <Field placeholder="Tweaks, substitutions, what worked…" value={notes} onChangeText={setNotes} multiline />
            {notesDirty && <Button title="Save notes" loading={patch.isPending} onPress={() => patch.mutate({ notes })} />}

            <View className="h-6" />
            {recipe.canRevert && (
              <Button variant="secondary" title="Revert to original AI version" loading={revert.isPending}
                onPress={() => confirm("Revert recipe?", "Your title, ingredients and steps go back to the original AI version. Notes and photos are kept.", () => revert.mutate(), "Revert")} />
            )}
            <View className="h-2.5" />
            <Button variant="danger" title="Delete recipe" loading={del.isPending}
              onPress={() => confirm("Delete this recipe?", "The recipe and its photos will be removed.", () => del.mutate())} />
          </>
        )}
      </View>
    </ScrollView>
  );
}
