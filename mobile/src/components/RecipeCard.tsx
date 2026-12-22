import { Image } from "expo-image";
import { Link } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { photoSrc } from "../api/client";
import type { Recipe } from "../api/types";
import { AiBadge } from "./AiBadge";
import { colors, radius } from "../theme";

export function RecipeCard({ recipe }: { recipe: Recipe }) {
  const src = photoSrc(recipe.coverPhotoUrl);
  const coverIsAi = recipe.photos.find((p) => p.url === recipe.coverPhotoUrl)?.source === "ai";
  return (
    <Link href={{ pathname: "/recipe/[id]", params: { id: recipe.id } }} asChild>
      <Pressable style={s.card} accessibilityRole="button" accessibilityLabel={recipe.title}>
        {src ? (
          <View>
            <Image source={{ uri: src }} style={s.img} contentFit="cover" />
            {coverIsAi && <AiBadge style={{ position: "absolute", left: 6, bottom: 6 }} />}
          </View>
        ) : <View style={[s.img, s.noImg]}><Text style={{ fontSize: 32 }}>🍽️</Text></View>}
        <View style={{ padding: 10 }}>
          <Text numberOfLines={2} style={s.title}>{recipe.favorite ? "♥ " : ""}{recipe.title}</Text>
          <Text style={s.meta}>
            {[recipe.timeMinutes ? `${recipe.timeMinutes} min` : null, `${recipe.servings} servings`].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

const s = StyleSheet.create({
  card: { flex: 1, margin: 6, backgroundColor: colors.card, borderRadius: radius, overflow: "hidden", borderWidth: 1, borderColor: colors.border },
  img: { width: "100%", aspectRatio: 1 },
  noImg: { backgroundColor: colors.chip, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 15, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12, color: colors.muted, marginTop: 4 },
});
