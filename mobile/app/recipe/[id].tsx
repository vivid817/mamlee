import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { api, photoSrc } from "../../src/api/client";
import type { Recipe } from "../../src/api/types";
import { pickFromLibrary, takePhoto } from "../../src/components/pickImage";
import { AiBadge } from "../../src/components/AiBadge";
import { Button, Chip, Field, Heading } from "../../src/components/ui";
import { formatIngredient } from "../../src/lib/diff";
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

  if (query.isLoading) return <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;
  if (!recipe) return <Text style={{ padding: 20, color: colors.danger }}>{(query.error as Error)?.message ?? "Recipe not found"}</Text>;

  const current = recipe.photos.find((p) => p.id === selected) ?? recipe.photos.find((p) => recipe.coverPhotoUrl === p.url) ?? recipe.photos[0];
  const notesDirty = notes !== recipe.notes;
  const confirm = (title: string, msg: string, action: () => void, label = "Delete") =>
    Alert.alert(title, msg, [{ text: "Cancel", style: "cancel" }, { text: label, style: "destructive", onPress: action }]);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{
        title: "",
        headerRight: () => (
          <Text accessibilityRole="button" accessibilityLabel={recipe.favorite ? "Remove from favorites" : "Add to favorites"}
            onPress={() => patch.mutate({ favorite: !recipe.favorite })} style={{ fontSize: 24, color: colors.primary }}>
            {recipe.favorite ? "♥" : "♡"}
          </Text>
        ),
      }} />

      {current ? (
        <View>
          <Image source={{ uri: photoSrc(current.url)! }} style={{ width: "100%", aspectRatio: 1.2 }} contentFit="cover" />
          {current.source === "ai" && <AiBadge style={{ position: "absolute", left: 12, bottom: 12 }} />}
        </View>
      ) : (
        <View style={{ width: "100%", aspectRatio: 1.6, backgroundColor: colors.chip, alignItems: "center", justifyContent: "center", padding: 24 }}>
          {genPicture.isPending ? (
            <>
              <ActivityIndicator color={colors.primary} />
              <Text style={{ color: colors.muted, marginTop: 10, textAlign: "center" }}>Creating a picture of this dish. This can take up to a minute.</Text>
            </>
          ) : (
            <>
              <Text style={{ fontSize: 36, marginBottom: 8 }}>🍽️</Text>
              <Button title="✨ Generate picture" onPress={() => genPicture.mutate()} />
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8, textAlign: "center" }}>Or add your own photo below.</Text>
            </>
          )}
        </View>
      )}

      <View style={{ padding: 16 }}>
        {recipe.photos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {recipe.photos.map((p) => (
              <Pressable key={p.id} onPress={() => setSelected(p.id)} style={{ marginRight: 8 }} accessibilityLabel="Select photo">
                <Image source={{ uri: photoSrc(p.url)! }} style={{ width: 64, height: 64, borderRadius: 8, borderWidth: p.id === current?.id ? 2 : 0, borderColor: colors.primary }} />
              </Pressable>
            ))}
          </ScrollView>
        )}
        {current && (
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
            {current.url !== recipe.coverPhotoUrl && <Chip label="Make cover" onPress={() => setCover.mutate(current.id)} />}
            <Chip label="Delete photo" onPress={() => confirm("Delete this photo?", "This cannot be undone.", () => delPhoto.mutate(current.id))} />
            {current.source === "url" && <Chip label="From web · private" />}
            {current.source === "ai" && <Chip label="AI image" />}
          </View>
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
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

        <Text style={{ fontSize: 26, fontWeight: "800", color: colors.text, marginTop: 14 }}>{recipe.title}</Text>
        <Text style={{ color: colors.muted, marginTop: 4 }}>
          {[recipe.cuisine, recipe.timeMinutes ? `${recipe.timeMinutes} min` : null, `${recipe.servings} servings`].filter(Boolean).join(" · ")}
        </Text>
        {recipe.description ? <Text style={{ color: colors.text, marginTop: 8, lineHeight: 21 }}>{recipe.description}</Text> : null}
        {recipe.tags.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 10 }}>{recipe.tags.map((t) => <Chip key={t} label={`#${t}`} />)}</View>
        )}

        <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
          <View style={{ flex: 1 }}><Button variant="secondary" title="Edit" onPress={() => router.push({ pathname: "/recipe/edit/[id]", params: { id } })} /></View>
          <View style={{ flex: 1 }}><Button title="✨ Optimize" onPress={() => router.push({ pathname: "/recipe/optimize/[id]", params: { id } })} /></View>
        </View>
        <View style={{ marginTop: 10 }}>
          <Button variant="secondary" title="🗓️  Add to plan" onPress={() => router.push({ pathname: "/recipe/plans/[id]", params: { id } })} />
        </View>

        <Heading>Ingredients</Heading>
        {recipe.ingredients.map((i, idx) => <Text key={idx} style={{ fontSize: 16, color: colors.text, paddingVertical: 3 }}>• {formatIngredient(i)}</Text>)}

        <Heading>Steps</Heading>
        {recipe.steps.map((s, idx) => (
          <View key={idx} style={{ flexDirection: "row", marginBottom: 10 }}>
            <Text style={{ width: 26, fontWeight: "700", color: colors.primary }}>{idx + 1}.</Text>
            <Text style={{ flex: 1, fontSize: 16, lineHeight: 22, color: colors.text }}>{s.text}</Text>
          </View>
        ))}

        <Heading>My notes</Heading>
        <Field placeholder="Tweaks, substitutions, what worked…" value={notes} onChangeText={setNotes} multiline />
        {notesDirty && <Button title="Save notes" loading={patch.isPending} onPress={() => patch.mutate({ notes })} />}

        <View style={{ height: 24 }} />
        {recipe.canRevert && (
          <Button variant="secondary" title="Revert to original AI version" loading={revert.isPending}
            onPress={() => confirm("Revert recipe?", "Your title, ingredients and steps go back to the original AI version. Notes and photos are kept.", () => revert.mutate(), "Revert")} />
        )}
        <View style={{ height: 10 }} />
        <Button variant="danger" title="Delete recipe" loading={del.isPending}
          onPress={() => confirm("Delete this recipe?", "The recipe and its photos will be removed.", () => del.mutate())} />
      </View>
    </ScrollView>
  );
}
