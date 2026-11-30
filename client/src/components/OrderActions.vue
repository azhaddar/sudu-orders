<script setup>
import BaseButton from './BaseButton.vue';
import { formatOrderId } from '../format.js';

// The buttons for one order, shared by the table and the mobile cards.
// Which buttons appear follows the server's rules: Pending can start,
// In Progress can complete or pause, Completed is final.
defineProps({
  order: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  // On mobile the buttons share the card's full width.
  stretch: { type: Boolean, default: false },
});
defineEmits(['change-status']);
</script>

<template>
  <p v-if="order.status === 'Completed'" class="text-meta/[1.4] text-muted">Final</p>

  <!-- Screen readers hear "Start order #0011" rather than a row of
       identical "Start" buttons. -->
  <div v-else class="flex gap-2">
    <BaseButton
      v-if="order.status === 'Pending'"
      :class="{ 'flex-1': stretch }"
      :disabled="busy"
      :aria-label="`Start order ${formatOrderId(order.id)}`"
      @click="$emit('change-status', order, 'In Progress')"
    >Start</BaseButton>

    <template v-else>
      <BaseButton
        variant="primary"
        :class="{ 'flex-1': stretch }"
        :disabled="busy"
        :aria-label="`Complete order ${formatOrderId(order.id)}`"
        @click="$emit('change-status', order, 'Completed')"
      >Complete</BaseButton>
      <BaseButton
        :class="{ 'flex-1': stretch }"
        :disabled="busy"
        :aria-label="`Pause order ${formatOrderId(order.id)}`"
        @click="$emit('change-status', order, 'Pending')"
      >Pause</BaseButton>
    </template>
  </div>
</template>
