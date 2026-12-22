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
  const [busy, setBusy] = useState(false);

  async function run(job: () => Promise<GenerateResult>) {
    setBusy(true);
    try {
      const result = await job();
      qc.setQueryData(["draft"], result);
      router.push("/draft");
    } catch (e: any) {
      Alert.alert("Could not create a recipe", e.message);
    } finally {
      setBusy(false);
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
        <Text style={{ marginTop: 16, color: colors.muted, textAlign: "center" }}>Looking at your photo and writing the recipe. This can take 10 to 20 seconds.</Text>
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
      <Heading>Or use an image from the web</Heading>
      <Field placeholder="https://example.com/dish.jpg" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" autoCorrect={false} />
      <Button variant="secondary" title="Use this image" onPress={fromUrl} />
      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 16 }}>
        Photos saved from the web stay private to you. The recipe is an AI estimate from how the dish looks, so check quantities and any allergens yourself.
      </Text>
    </ScrollView>
  );
}
