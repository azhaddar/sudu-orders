<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { useOrdersStore } from '../stores/orders.js';
import { useAuthStore } from '../stores/auth.js';
import { SORT_OPTIONS, todayInFactory, plural } from '../format.js';
import OrderTable from '../components/OrderTable.vue';
import OrderForm from '../components/OrderForm.vue';
import BaseButton from '../components/BaseButton.vue';
import SuccessDialog from '../components/SuccessDialog.vue';
import searchIcon from '../assets/icon-search.svg';

// The whole orders screen. It reads everything from the store and passes
// the user's clicks to the store's actions.
const store = useOrdersStore();
const auth = useAuthStore();
onMounted(() => store.load());

const TABS = [
  { status: '', label: 'All' },
  { status: 'Pending', label: 'Pending' },
  { status: 'In Progress', label: 'In Progress' },
  { status: 'Completed', label: 'Completed' },
];
const tabCount = (status) => (status ? store.counts[status] : store.allCount);

// Wait until typing pauses for 300 ms, so a search is sent once per word
// instead of once per key press.
const searchText = ref('');
let searchTimer;
watch(searchText, (text) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => store.setSearch(text), 300);
});

// The mobile "Sort by" menu stores both choices in one value, "quantity:desc".
const sortValue = computed({
  get: () => `${store.sort}:${store.order}`,
  set: (value) => {
    const [sort, order] = value.split(':');
    store.setSort(sort, order);
  },
});
const sortLabel = computed(() =>
  SORT_OPTIONS.find((o) => o.sort === store.sort && o.order === store.order)?.label ?? '');
const sortedBy = computed(() => sortLabel.value.charAt(0).toLowerCase() + sortLabel.value.slice(1));

const firstShown = computed(() => store.offset + 1);
const lastShown = computed(() => store.offset + store.items.length);

// Below 1440px the form is hidden until "New order" is pressed, so the
// table keeps the full width. From 1440px it always sits on the right.
const formOpen = ref(false);
const newOrderButton = ref(null);

// The order just created, shown in the confirmation dialog. null = closed.
const createdOrder = ref(null);

// "Create another": the form is still open and empty, so put the cursor in
// its first field.
// "Done" (or Esc): on a smaller screen, close the form so the list and the
// new order come back into view, and move keyboard focus to "New order"
// because the button that was pressed is now hidden. On wide screens the
// form stays where it is and the browser returns focus by itself.
async function onSuccessClosed(choice) {
  createdOrder.value = null;
  if (choice === 'another') {
    await nextTick();
    document.getElementById('order-product').focus();
    return;
  }
  if (window.matchMedia('(min-width: 90rem)').matches) return;
  formOpen.value = false;
  await nextTick();
  newOrderButton.value.$el.focus();
}

const NOTICE_STYLE = {
  success: 'bg-done-bg text-done-fg',
  conflict: 'bg-progress-bg text-progress-fg',
  error: 'bg-danger-bg text-danger',
};
</script>

<template>
  <header class="md:border-b md:border-line md:bg-surface">
    <div class="mx-auto flex max-w-[90rem] items-start justify-between gap-4 px-4 pb-1 pt-5 md:px-12 md:py-5">
      <div>
        <h1 class="text-xl/[1.3] font-semibold md:text-title/[1.3]">Production orders</h1>
        <p class="mt-0.5 text-meta/[1.4] text-muted">
          Packaging line<template v-if="!store.q"> · {{ plural(store.allCount, 'order') }}</template><span class="hidden md:inline"> · times in Malaysia (UTC+8)</span>
        </p>
      </div>
      <div class="flex shrink-0 items-center gap-3 text-meta/[1.4]">
        <span class="hidden text-muted sm:inline">Signed in as <span class="font-medium text-ink">{{ auth.username }}</span></span>
        <BaseButton @click="auth.logout()">Log out</BaseButton>
      </div>
    </div>
  </header>

  <main class="mx-auto max-w-[90rem] px-4 pb-6 pt-3 md:px-12 md:pb-12 md:pt-6">
    <div class="flex flex-col gap-3 wide:flex-row wide:items-start wide:gap-6">
      <BaseButton
        ref="newOrderButton"
        variant="primary"
        class="w-full md:w-auto md:self-start wide:hidden"
        :aria-expanded="formOpen"
        aria-controls="new-order"
        @click="formOpen = !formOpen"
      >{{ formOpen ? 'Close form' : 'New order' }}</BaseButton>

      <aside
        id="new-order"
        :class="formOpen ? 'block' : 'hidden'"
        class="md:max-w-md wide:order-last wide:block wide:w-80 wide:max-w-none wide:shrink-0"
      >
        <OrderForm @created="(order) => (createdOrder = order)" />
      </aside>

      <section aria-label="Orders" class="flex min-w-0 flex-1 flex-col gap-3">
        <!-- Always on the page, so screen readers announce each new message
             as it appears. While it is empty, the negative margin cancels
             the gap it would otherwise leave above the toolbar. -->
        <div role="status" aria-live="polite" class="empty:-mb-3">
          <p
            v-if="store.notice"
            class="rounded-md px-3 py-2 text-meta/[1.4] font-medium"
            :class="NOTICE_STYLE[store.notice.kind]"
          >{{ store.notice.text }}</p>
        </div>

        <!-- Search comes first in the page so it is reached first with the
             Tab key. On wide screens it is drawn on the right, as in the design. -->
        <div class="flex flex-col gap-3 md:flex-row-reverse md:items-center md:justify-between">
          <label class="relative block md:w-80">
            <span class="sr-only">Search orders</span>
            <img
              :src="searchIcon"
              alt=""
              width="16"
              height="16"
              class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
            >
            <input
              v-model="searchText"
              type="search"
              maxlength="50"
              placeholder="Search order ID, SKU or product"
              class="w-full rounded-md border border-line bg-surface py-2 pl-[2.125rem] pr-3 text-meta/[1.4] placeholder:text-muted"
            >
          </label>

          <!-- Toggle buttons rather than ARIA tabs: each one just filters the
               same list, and aria-pressed tells screen readers which is on. -->
          <div
            role="group"
            aria-label="Filter by status"
            class="flex flex-wrap gap-1.5 md:flex-nowrap md:gap-0 md:overflow-hidden md:rounded-md md:border md:border-line md:bg-surface"
          >
            <button
              v-for="tab in TABS"
              :key="tab.label"
              type="button"
              :aria-pressed="store.status === tab.status"
              class="flex items-baseline gap-1 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs/[1.4] font-medium md:gap-1.5 md:rounded-none md:border-0 md:border-l md:border-line md:px-3.5 md:py-2 md:text-meta/[1.4] md:first:border-l-0"
              :class="store.status === tab.status ? 'border-ink bg-ink text-accent-ink' : 'border-line bg-surface text-ink hover:bg-canvas'"
              @click="store.setFilter(tab.status)"
            >
              {{ tab.label }}
              <span
                class="font-mono text-caption md:text-xs"
                :class="{ 'text-muted': store.status !== tab.status }"
              >{{ tabCount(tab.status) }}</span>
            </button>
          </div>
        </div>

        <!-- The cards have no column headers to click, so narrow screens get a menu. -->
        <label class="flex items-center gap-2 lg:hidden">
          <span class="text-xs/[1.4] font-medium text-muted">Sort by</span>
          <select
            v-model="sortValue"
            class="rounded-md border border-line bg-surface px-2.5 py-1.5 text-meta/[1.4]"
          >
            <option v-for="o in SORT_OPTIONS" :key="`${o.sort}:${o.order}`" :value="`${o.sort}:${o.order}`">
              {{ o.label }}
            </option>
          </select>
        </label>

        <div
          v-if="store.loadError"
          role="alert"
          class="flex flex-col items-start gap-3 rounded-md border border-danger bg-danger-bg p-4"
        >
          <p class="text-base/[1.4] font-semibold text-danger">Couldn't load orders</p>
          <p class="text-sm/[1.4]">{{ store.loadError }} Anything typed in the form is kept.</p>
          <BaseButton @click="store.load()">Try again</BaseButton>
        </div>

        <div v-else-if="store.items.length" :aria-busy="store.loading">
          <OrderTable
            :orders="store.items"
            :busy-id="store.busyId"
            :sort="store.sort"
            :order="store.order"
            :today="todayInFactory()"
            @sort="(key) => store.setSort(key)"
            @change-status="(order, status) => store.changeStatus(order, status)"
          />
        </div>

        <p v-else-if="store.loading" class="py-6 text-sm/[1.4] text-muted">Loading orders…</p>

        <div v-else class="flex flex-col gap-3 rounded-md border border-line bg-surface p-4">
          <template v-if="store.q">
            <p class="text-base/[1.4] font-semibold">No orders match “{{ store.q }}”</p>
            <p class="text-sm/[1.4] text-muted">
              Check the SKU or order ID, or clear the search. The status filter ({{ store.status || 'All' }}) still applies.
            </p>
          </template>
          <template v-else-if="store.status">
            <p class="text-base/[1.4] font-semibold">No {{ store.status }} orders</p>
            <p class="text-sm/[1.4] text-muted">Pick another status above to see the rest.</p>
          </template>
          <template v-else>
            <p class="text-base/[1.4] font-semibold">No orders yet</p>
            <p class="text-sm/[1.4] text-muted">
              <span class="wide:hidden">Use the New order button to create the first one.</span>
              <span class="hidden wide:inline">Create the first production order with the form on the right.</span>
            </p>
          </template>
        </div>

        <nav v-if="store.total" aria-label="Pages" class="flex items-center gap-2">
          <p class="flex-1 text-meta/[1.4] text-muted">
            <span class="hidden md:inline">Showing </span>{{ firstShown }}–{{ lastShown }} of {{ store.total }}<span class="hidden md:inline"> · sorted by {{ sortedBy }}</span>
          </p>
          <BaseButton :disabled="!store.hasPrev" @click="store.prevPage()">Previous</BaseButton>
          <BaseButton :disabled="!store.hasNext" @click="store.nextPage()">Next</BaseButton>
        </nav>
      </section>
    </div>
  </main>

  <SuccessDialog :order="createdOrder" @close="onSuccessClosed" />
</template>
