<script setup>
// The two button styles from the design. type="button" by default so a
// button inside the form doesn't submit it by accident; the form's own
// submit button passes type="submit", which replaces this default.
defineProps({
  variant: { type: String, default: 'secondary' },
});
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center justify-center whitespace-nowrap rounded-md px-3.5 py-2 text-sm/[1.4] font-medium disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
    :class="variant === 'primary'
      ? 'bg-accent text-accent-ink hover:bg-accent/90'
      : 'border border-line bg-surface text-ink hover:bg-canvas'"
  >
    <slot />
  </button>
</template>
