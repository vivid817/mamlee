import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { api } from "../../src/api/client";
import type { GenerateResult } from "../../src/api/types";
import { pickFromLibrary, takePhoto } from "../../src/components/pickImage";
import { Button, Field, Heading } from "../../src/components/ui";
import { colors } from "../../src/theme";

/** Icon-above-label card for the photo source pickers. */
function PhotoSourceCard({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      className="flex-1 items-center gap-2 rounded-card border border-line bg-card py-5 active:opacity-80">
      <View className="h-12 w-12 items-center justify-center rounded-full bg-primary">
        <Ionicons name={icon} size={26} color={colors.primaryText} />
      </View>
      <Text className="text-[15px] font-semibold text-ink">{label}</Text>
    </Pressable>
  );
}

export default function NewRecipe() {
  const router = useRouter();
  const qc = useQueryClient();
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

  if (busy) {
    return (
      <View className="flex-1 items-center justify-center p-6">
        <ActivityIndicator size="large" color={colors.primary} />
        <Text className="mt-4 text-center text-muted">
          {busy === "text" ? "Writing the recipe" : "Looking at your photo and writing the recipe"}. This can take 10 to 20 seconds.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerClassName="p-4" keyboardShouldPersistTaps="handled">
      <Heading>Recreate a dish from a photo</Heading>
      <View className="flex-row gap-2.5">
        <PhotoSourceCard icon="camera" label="Take a photo" onPress={() => void fromPicker(takePhoto)} />
        <PhotoSourceCard icon="images" label="Choose from library" onPress={() => void fromPicker(pickFromLibrary)} />
      </View>
      <Heading>Or describe a dish</Heading>
      <Field placeholder="Dish, e.g. Spaghetti carbonara" value={title} onChangeText={setTitle} maxLength={120} />
      <Field placeholder="Description (optional), e.g. no cream, extra pepper" value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <Button variant="secondary" title="✨ Create recipe" onPress={() => void fromText()} />
      <Text className="mt-2 text-xs text-muted">
        The app writes a basic recipe and saves it to your book. You can edit it afterwards.
      </Text>
    </ScrollView>
  );
}
