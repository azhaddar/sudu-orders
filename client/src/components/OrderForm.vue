<script setup>
import { reactive, ref, nextTick } from 'vue';
import BaseButton from './BaseButton.vue';
import { useOrdersStore } from '../stores/orders.js';
import { todayInFactory } from '../format.js';

// Unlike the table, the form talks to the store itself: it owns what the
// user is typing, so keeping the submit and the error handling here means
// none of that has to be passed up and back down through the parent.
const store = useOrdersStore();
// Tells the page an order was saved (with the new order), so it can show
// the confirmation.
const emit = defineEmits(['created']);

const FIELDS = [
  { key: 'productName', id: 'order-product', label: 'Product name', type: 'text',
    attrs: { maxlength: 100, placeholder: 'e.g. PKG-C1208 Corrugated Carton', autocomplete: 'off' } },
  { key: 'quantity', id: 'order-quantity', label: 'Quantity', type: 'number',
    attrs: { min: 1, max: 1000000, step: 1, inputmode: 'numeric' } },
  // `min` only guides the date picker. The server still makes the real check.
  { key: 'dueDate', id: 'order-due', label: 'Due date', type: 'date',
    attrs: { min: todayInFactory() } },
];

const blank = () => ({ productName: '', quantity: '', dueDate: '' });
const form = reactive(blank());
const errors = ref({});
const submitting = ref(false);
const formEl = ref(null);

async function submit() {
  // Ignore extra clicks or Enter presses while the first save is running.
  if (submitting.value) return;
  submitting.value = true;
  const { order, fields } = await store.create({
    productName: form.productName,
    // An empty number box gives '', so send null instead of an empty string.
    quantity: form.quantity === '' ? null : form.quantity,
    dueDate: form.dueDate,
  });
  submitting.value = false;
  errors.value = fields ?? {};

  // On success clear the form and hand the new order to the page, which
  // shows the confirmation. On failure keep what was typed, so nothing has
  // to be entered again.
  if (order) {
    Object.assign(form, blank());
    emit('created', order);
    return;
  }
  // Put the cursor in the first field that needs fixing, so keyboard and
  // screen reader users land right on the problem.
  await nextTick();
  formEl.value.querySelector('[aria-invalid="true"]')?.focus();
}
</script>

<template>
  <!-- novalidate: the server's messages are shown instead of the browser's
       own pop-ups, so every error looks and reads the same way. -->
  <form
    ref="formEl"
    novalidate
    class="flex flex-col gap-4 rounded-md border border-line bg-surface p-5"
    aria-labelledby="new-order-title"
    @submit.prevent="submit"
  >
    <h2 id="new-order-title" class="text-base/[1.4] font-semibold">New production order</h2>
    <p class="text-meta/[1.4] text-muted">New orders start as Pending.</p>

    <div v-for="field in FIELDS" :key="field.key" class="flex flex-col gap-1.5">
      <label :for="field.id" class="text-meta/[1.4] font-medium">{{ field.label }}</label>
      <input
        :id="field.id"
        v-model="form[field.key]"
        :type="field.type"
        v-bind="field.attrs"
        :aria-invalid="errors[field.key] ? 'true' : undefined"
        :aria-describedby="errors[field.key] ? `${field.id}-error` : undefined"
        class="w-full rounded-md bg-surface px-2.5 py-2 text-sm/[1.4] placeholder:text-muted"
        :class="errors[field.key] ? 'border-[1.5px] border-danger' : 'border border-line'"
      >
      <p v-if="errors[field.key]" :id="`${field.id}-error`" class="text-xs/[1.4] text-danger">
        {{ errors[field.key] }}
      </p>
    </div>

    <!-- aria-disabled rather than disabled: a disabled button drops keyboard
         focus, so after the confirmation closes the browser would have
         nowhere to return it. The guard in submit() stops double saves. -->
    <BaseButton type="submit" variant="primary" class="w-full" :aria-disabled="submitting ? 'true' : undefined">
      {{ submitting ? 'Creating…' : 'Create order' }}
    </BaseButton>
  </form>
</template>
