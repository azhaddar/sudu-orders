<script setup>
import { computed } from 'vue';
import AppBadge from './AppBadge.vue';
import OrderActions from './OrderActions.vue';
import {
  formatOrderId, splitProduct, formatQuantity, formatDate, dueHint,
  STATUS_TONE, PRIORITY_TONE, SORT_OPTIONS, priorityExplained,
} from '../format.js';

// Shows one page of orders: a real <table> on wide screens and a list of
// cards on narrow ones. It only displays data and reports clicks; the
// parent decides what happens. That keeps it simple to test.
const props = defineProps({
  orders: { type: Array, required: true },
  busyId: { type: Number, default: null },
  sort: { type: String, required: true },
  order: { type: String, required: true },
  today: { type: String, required: true },
});
defineEmits(['change-status', 'sort']);

// Columns the user can sort by clicking the header. Widths come from the
// design (content width plus cell padding) and are in rem, so they grow
// with the text when someone uses a larger browser font size.
const SORTABLE = [
  { key: 'id', label: 'Order', width: 'w-[5.375rem]' },
  { key: 'productName', label: 'Product', width: '' },
  { key: 'quantity', label: 'Qty', width: 'w-[5.75rem] text-right' },
  { key: 'dueDate', label: 'Due date', width: 'w-[8.875rem]' },
  { key: 'status', label: 'Status', width: 'w-[7.75rem]' },
  { key: 'priority', label: 'Priority', width: 'w-[7rem]' },
];

// Work out the display text once per order instead of in every template line.
const rows = computed(() => props.orders.map((o) => ({
  ...o,
  displayId: formatOrderId(o.id),
  product: splitProduct(o.productName),
  qty: formatQuantity(o.quantity),
  due: formatDate(o.dueDate),
  hint: dueHint(o, props.today),
})));

const sortLabel = computed(() =>
  SORT_OPTIONS.find((o) => o.sort === props.sort && o.order === props.order)?.label ?? '');

function arrow(key) {
  if (key !== props.sort) return '↕';
  return props.order === 'asc' ? '↑' : '↓';
}

// Tells screen readers which column is sorted and which way. Left off the
// other columns entirely.
function ariaSort(key) {
  if (key !== props.sort) return undefined;
  return props.order === 'asc' ? 'ascending' : 'descending';
}
</script>

<template>
  <!-- Wide screens: table -->
  <div class="hidden overflow-x-auto rounded-md border border-line bg-surface lg:block">
    <table class="w-full table-fixed border-collapse text-left">
      <caption class="sr-only">Production orders, sorted by {{ sortLabel }}</caption>
      <thead class="bg-canvas">
        <tr class="border-b border-line">
          <th
            v-for="col in SORTABLE"
            :key="col.key"
            scope="col"
            :class="col.width"
            :aria-sort="ariaSort(col.key)"
            class="px-1.5 py-2.5 first:pl-4"
          >
            <button
              type="button"
              class="inline-flex items-center gap-1 text-caption/[1.4] uppercase"
              :class="col.key === sort ? 'font-semibold text-ink' : 'font-medium text-muted hover:text-ink'"
              @click="$emit('sort', col.key)"
            >
              {{ col.label }}<span class="text-xs" aria-hidden="true">{{ arrow(col.key) }}</span>
            </button>
          </th>
          <th scope="col" class="w-[11.875rem] px-1.5 py-2.5 pr-4 text-caption/[1.4] font-medium uppercase text-muted">Action</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" class="border-b border-line last:border-b-0">
          <td class="py-3 pl-4 pr-1.5 font-mono text-meta/[1.4] font-medium">{{ row.displayId }}</td>
          <td class="px-1.5 py-3">
            <span v-if="row.product.sku" class="block font-mono text-xs/[1.4] text-muted">{{ row.product.sku }}</span>
            <span class="block break-words text-sm/[1.4] font-medium">{{ row.product.name }}</span>
          </td>
          <td class="px-1.5 py-3 text-right font-mono text-sm/[1.4]">{{ row.qty }}</td>
          <td class="px-1.5 py-3">
            <span class="block text-sm/[1.4]">{{ row.due }}</span>
            <span
              class="mt-0.5 block text-xs/[1.4]"
              :class="row.hint.overdue ? 'font-medium text-danger' : 'text-muted'"
            >{{ row.hint.text }}</span>
          </td>
          <td class="px-1.5 py-3">
            <AppBadge :tone="STATUS_TONE[row.status]">{{ row.status }}</AppBadge>
          </td>
          <td class="px-1.5 py-3">
            <AppBadge v-if="row.priority" :tone="PRIORITY_TONE[row.priority.label]" :title="priorityExplained(row.priority)">{{ row.priority.label }}</AppBadge>
            <span v-else class="text-sm text-muted">—<span class="sr-only">No priority</span></span>
          </td>
          <td class="py-3 pl-1.5 pr-4">
            <OrderActions
              :order="row"
              :busy="busyId === row.id"
              @change-status="(order, status) => $emit('change-status', order, status)"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Narrow screens: one card per order. Phones get one column; tablets
       get two, so a card isn't stretched across the whole screen. -->
  <ul class="grid gap-3 md:grid-cols-2 lg:hidden" aria-label="Production orders">
    <li
      v-for="row in rows"
      :key="row.id"
      class="flex flex-col gap-3 rounded-md border border-line bg-surface p-4"
    >
      <div class="flex items-center gap-2">
        <span class="flex-1 font-mono text-meta/[1.4] font-medium">{{ row.displayId }}</span>
        <AppBadge v-if="row.priority" :tone="PRIORITY_TONE[row.priority.label]" :title="priorityExplained(row.priority)">{{ row.priority.label }}</AppBadge>
        <AppBadge :tone="STATUS_TONE[row.status]">{{ row.status }}</AppBadge>
      </div>
      <div>
        <span v-if="row.product.sku" class="block font-mono text-xs/[1.4] text-muted">{{ row.product.sku }}</span>
        <span class="block break-words text-card/[1.4] font-medium">{{ row.product.name }}</span>
      </div>
      <dl class="flex flex-wrap gap-x-6 gap-y-2">
        <div>
          <dt class="text-xs/[1.4] text-muted">Qty</dt>
          <dd class="font-mono text-sm/[1.4]">{{ row.qty }}</dd>
        </div>
        <div>
          <dt class="text-xs/[1.4] text-muted">Due</dt>
          <dd class="text-sm/[1.4]">
            {{ row.due }}
            <span
              class="ml-1 text-meta"
              :class="row.hint.overdue ? 'font-medium text-danger' : 'text-muted'"
            >· {{ row.hint.text }}</span>
          </dd>
        </div>
      </dl>
      <!-- Cards side by side are stretched to the same height; mt-auto
           keeps the buttons lined up along the bottom of each pair. -->
      <OrderActions
        class="mt-auto"
        :order="row"
        :busy="busyId === row.id"
        stretch
        @change-status="(order, status) => $emit('change-status', order, status)"
      />
    </li>
  </ul>
</template>
