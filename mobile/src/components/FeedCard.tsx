import { Image } from "expo-image";
import { Link, useRouter } from "expo-router";
import React from "react";
import { Pressable, Text, View } from "react-native";
import { photoSrc } from "../api/client";
import { PRICE_TIERS, type FeedRecipe } from "../api/types";
import { AiBadge } from "./AiBadge";

// expo-image isn't a core component, so it keeps a plain style instead of className.
const imgStyle = { width: "100%", aspectRatio: 1 } as const;

/** A recipe card for the cross-user Home feed: shows the author, no favorite/edit state. */
export function FeedCard({ recipe }: { recipe: FeedRecipe }) {
  const router = useRouter();
  const src = photoSrc(recipe.coverPhotoUrl);
  const coverIsAi = recipe.photos.find((p) => p.url === recipe.coverPhotoUrl)?.source === "ai";
  const priceLabel = recipe.priceTier !== "free" ? PRICE_TIERS.find((t) => t.key === recipe.priceTier)?.label : null;
  return (
    <Link href={{ pathname: "/recipe/[id]", params: { id: recipe.id } }} asChild>
      <Pressable className="m-1.5 flex-1 overflow-hidden rounded-card border border-line bg-card"
        accessibilityRole="button" accessibilityLabel={recipe.title}>
        {src ? (
          <View>
            <Image source={{ uri: src }} style={imgStyle} contentFit="cover" />
            {coverIsAi && <AiBadge className="absolute bottom-1.5 left-1.5" />}
            {priceLabel && (
              <View className="absolute right-1.5 top-1.5 rounded-full bg-primary px-2 py-0.5">
                <Text className="text-xs font-semibold text-primary-ink">{priceLabel}</Text>
              </View>
            )}
          </View>
        ) : <View className="aspect-square w-full items-center justify-center bg-chip"><Text className="text-[32px]">🍽</Text></View>}
        <View className="p-2.5">
          <Text numberOfLines={2} className="text-[15px] font-semibold text-ink">{recipe.title}</Text>
          <Text numberOfLines={1} accessibilityRole="link" accessibilityLabel={`View ${recipe.author.displayName}'s profile`}
            onPress={(e) => { e.stopPropagation(); router.push({ pathname: "/user/[id]", params: { id: recipe.author.id } }); }}
            className="mt-0.5 text-xs text-muted underline">
            by {recipe.author.displayName}
          </Text>
          <Text className="mt-1 text-xs text-muted">
            {[recipe.timeMinutes ? `${recipe.timeMinutes} min` : null, `${recipe.servings} servings`].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}
