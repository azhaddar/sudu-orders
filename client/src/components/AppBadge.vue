<script setup>
// Figma has a status badge and a priority badge, but they only differ in
// colour, so in code they are one component with a `tone`.
defineProps({
  tone: { type: String, required: true },
});

const TONES = {
  pending: 'bg-pending-bg text-pending-fg',
  progress: 'bg-progress-bg text-progress-fg',
  done: 'bg-done-bg text-done-fg',
  high: 'bg-high-bg text-high-fg',
};
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2 py-0.5 text-xs/[1.4] font-medium"
    :class="TONES[tone]"
  >
    <!-- The dot takes the text colour, so it always matches the badge. -->
    <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
    <slot />
  </span>
</template>
