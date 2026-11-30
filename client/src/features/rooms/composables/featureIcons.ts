import { icons, type IconName } from "@/icons";

// A venue feature's icon by its name. Names the app doesn't know get the
// fallback: a plain dot on a tile, a tag on a custom feature's chip.
export const featureIcon = (
  name: string,
  fallback: IconName = "feature.other",
): IconName =>
  name !== "other" && Object.hasOwn(icons.feature, name)
    ? (`feature.${name}` as IconName)
    : fallback;

// The API types features as JSON, so a slot may carry null or something that
// isn't a list; treat that as no features rather than crash a tile.
export const slotFeatures = (features: unknown): string[] =>
  Array.isArray(features) ? (features as string[]) : [];
