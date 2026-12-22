import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, View } from "react-native";
import { api } from "../../src/api/client";
import type { GenerateResult } from "../../src/api/types";
import { pickFromLibrary, takePhoto } from "../../src/components/pickImage";
import { Button, Field, Heading } from "../../src/components/ui";
import { colors } from "../../src/theme";

export default function NewRecipe() {
  const router = useRouter();
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<null | "photo" | "text">(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  async function run(job: () => Promise<GenerateResult>) {
    setBusy("photo");
    try {
      const result = await job();
      qc.setQueryData(["draft"], result);
      router.push("/draft");
    } catch (e: any) {
      Alert.alert("Could not create a recipe", e.message);
    } finally {
      setBusy(null);
    }
  }

  async function fromText() {
    if (!title.trim()) return Alert.alert("Enter the name of the dish");
    setBusy("text");
    try {
      const recipe = await api.generateFromText({ title: title.trim(), description: description.trim() || undefined });
      qc.setQueryData(["recipe", recipe.id], recipe);
      void qc.invalidateQueries({ queryKey: ["recipes"] });
      setTitle("");
      setDescription("");
      router.push({ pathname: "/recipe/[id]", params: { id: recipe.id } });
    } catch (e: any) {
      Alert.alert("Could not create a recipe", e.message);
    } finally {
      setBusy(null);
    }
  }

  const fromPicker = async (pick: () => Promise<string | null>) => {
    const uri = await pick();
    if (uri) await run(() => api.generateFromPhoto(uri));
  };

  function fromUrl() {
    const u = url.trim();
    if (!/^https?:\/\//i.test(u)) return Alert.alert("Enter a full image address starting with http:// or https://");
    void run(() => api.generateFromUrl(u));
  }

  if (busy) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={{ marginTop: 16, color: colors.muted, textAlign: "center" }}>
          {busy === "text" ? "Writing the recipe" : "Looking at your photo and writing the recipe"}. This can take 10 to 20 seconds.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Heading>Recreate a dish from a photo</Heading>
      <View style={{ gap: 10 }}>
        <Button title="📷  Take a photo" onPress={() => void fromPicker(takePhoto)} />
        <Button variant="secondary" title="🖼️  Choose from library" onPress={() => void fromPicker(pickFromLibrary)} />
      </View>
      <Heading>Or describe a dish</Heading>
      <Field placeholder="Dish, e.g. Spaghetti carbonara" value={title} onChangeText={setTitle} maxLength={120} />
      <Field placeholder="Description (optional), e.g. no cream, extra pepper" value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <Button variant="secondary" title="✨ Create recipe" onPress={() => void fromText()} />
      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>
        The app writes a basic recipe and saves it to your book. You can edit it afterwards.
      </Text>

      <Heading>Or use an image from the web</Heading>
      <Field placeholder="https://example.com/dish.jpg" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" autoCorrect={false} />
      <Button variant="secondary" title="Use this image" onPress={fromUrl} />
      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 16 }}>
        Photos saved from the web stay private to you. The recipe is an AI estimate from how the dish looks, so check quantities and any allergens yourself.
      </Text>
    </ScrollView>
  );
}
