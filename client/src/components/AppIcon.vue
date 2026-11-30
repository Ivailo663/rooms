<template>
  <!-- 1em, so a font-size on the icon sizes it like the old icon font did.
       Decorative: the control around it carries the label. -->
  <component
    :is="iconFor(name)"
    width="1em"
    height="1em"
    :stroke-width="strong ? 2.5 : 2"
    :data-icon="name"
    :class="{ 'animate-spin': spin }"
    class="inline-block shrink-0"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
import { iconFor, type IconName } from "@/icons";

defineProps<{
  name: IconName;
  spin?: boolean;
  // A heavier stroke: Lucide has no filled style, so the active nav item
  // and other emphasis use this instead.
  strong?: boolean;
}>();
</script>
