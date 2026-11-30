<script setup>
import { ref, computed, watch } from 'vue';
import BaseButton from './BaseButton.vue';
import { formatOrderId, formatQuantity, formatDate } from '../format.js';

// Confirmation shown after an order is saved. It uses the browser's own
// <dialog> element, which already handles the hard parts of a modal: it
// keeps keyboard focus inside, closes on Esc, blocks the page behind it,
// and is announced by screen readers when it opens.
const props = defineProps({
  // The order that was just created, or null when the dialog is closed.
  order: { type: Object, default: null },
});
// 'another' = keep entering orders, 'done' = back to the list.
const emit = defineEmits(['close']);

const dialogEl = ref(null);

// flush: 'post' waits until the new order's details are on the page
// before the dialog opens, so it never flashes empty.
watch(() => props.order, (order) => {
  if (order) dialogEl.value.showModal();
}, { flush: 'post' });

// dialog.close(value) sets returnValue. Esc closes with no value, which
// counts as "done".
function onClose() {
  emit('close', dialogEl.value.returnValue === 'another' ? 'another' : 'done');
}

const details = computed(() => props.order && [
  ['Product', props.order.productName],
  ['Quantity', formatQuantity(props.order.quantity)],
  ['Due date', formatDate(props.order.dueDate)],
  ['Status', props.order.status],
]);
</script>

<template>
  <dialog
    ref="dialogEl"
    aria-labelledby="success-title"
    class="m-auto w-[min(24rem,calc(100%-2rem))] rounded-md border border-line bg-surface p-6 text-ink backdrop:bg-ink/40"
    @close="onClose"
  >
    <div v-if="order" class="flex flex-col items-center gap-4 text-center">
      <!-- The circle draws itself, then the tick. Decorative only: the
           heading below says the same thing in words. -->
      <svg class="success-mark size-16 text-done-fg" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="30" class="fill-done-bg" />
        <circle class="ring" cx="32" cy="32" r="24" fill="none" stroke="currentColor" stroke-width="3" />
        <path
          class="tick"
          d="M21 33 l7 7 l15 -15"
          fill="none"
          stroke="currentColor"
          stroke-width="3.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>

      <div>
        <h2 id="success-title" class="text-base/[1.4] font-semibold">
          Order {{ formatOrderId(order.id) }} created
        </h2>
        <p class="text-meta/[1.4] text-muted">It's in the list as Pending.</p>
      </div>

      <dl class="w-full divide-y divide-line rounded-md border border-line text-left">
        <div v-for="[label, value] in details" :key="label" class="flex justify-between gap-4 px-3 py-2">
          <dt class="text-meta/[1.4] text-muted">{{ label }}</dt>
          <dd class="break-words text-right text-sm/[1.4]">{{ value }}</dd>
        </div>
      </dl>

      <!-- method="dialog" makes each button close the dialog and pass its
           value as returnValue, with no extra script. -->
      <form method="dialog" class="flex w-full gap-2">
        <BaseButton type="submit" value="another" class="flex-1">Create another</BaseButton>
        <BaseButton type="submit" value="done" variant="primary" class="flex-1" autofocus>Done</BaseButton>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
/* stroke-dasharray turns the outline into one long dash; moving the dash
   offset from its full length down to 0 makes the line appear to draw.
   The ring is 2 * pi * 24 ≈ 151 long and the tick about 34. */
.ring {
  stroke-dasharray: 151;
  stroke-dashoffset: 151;
  /* Start drawing from 12 o'clock instead of 3 o'clock. */
  transform: rotate(-90deg);
  transform-box: fill-box;
  transform-origin: center;
  animation: draw 0.45s ease-out forwards;
}

.tick {
  stroke-dasharray: 34;
  stroke-dashoffset: 34;
  animation: draw 0.3s 0.4s ease-out forwards;
}

@keyframes draw {
  to { stroke-dashoffset: 0; }
}

/* People who turn off animations in their system settings get the finished
   tick straight away. */
@media (prefers-reduced-motion: reduce) {
  .ring,
  .tick {
    animation: none;
    stroke-dashoffset: 0;
  }
}
</style>
