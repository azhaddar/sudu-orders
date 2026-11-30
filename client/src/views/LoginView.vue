<script setup>
import { reactive, ref, nextTick } from 'vue';
import BaseButton from '../components/BaseButton.vue';
import { useAuthStore } from '../stores/auth.js';

// Shown instead of the orders screen until someone logs in.
const auth = useAuthStore();

const form = reactive({ username: '', password: '' });
const errors = ref({});
const error = ref(null);
const busy = ref(false);
const formEl = ref(null);

async function submit() {
  if (busy.value) return;
  busy.value = true;
  const failed = await auth.login(form.username, form.password);
  busy.value = false;
  if (!failed) return; // App.vue switches to the orders screen.

  errors.value = failed.fields;
  // Field messages already say what's missing, so the box above the form
  // is only for the "wrong username or password" kind of error.
  error.value = Object.keys(failed.fields).length ? null : failed.error;
  form.password = '';
  await nextTick();
  (formEl.value.querySelector('[aria-invalid="true"]') ?? formEl.value.querySelector('#login-password')).focus();
}

const FIELDS = [
  { key: 'username', id: 'login-username', label: 'Username', type: 'text', autocomplete: 'username' },
  { key: 'password', id: 'login-password', label: 'Password', type: 'password', autocomplete: 'current-password' },
];
</script>

<template>
  <main class="flex min-h-screen items-center justify-center p-4">
    <form
      ref="formEl"
      novalidate
      class="flex w-full max-w-sm flex-col gap-4 rounded-md border border-line bg-surface p-6"
      aria-labelledby="login-title"
      @submit.prevent="submit"
    >
      <div>
        <h1 id="login-title" class="text-xl/[1.3] font-semibold">Production orders</h1>
        <p class="mt-0.5 text-meta/[1.4] text-muted">Log in to see and update orders.</p>
      </div>

      <!-- Why the user is here (session ended) or why login failed. -->
      <p
        v-if="error || auth.message"
        role="alert"
        class="rounded-md bg-danger-bg px-3 py-2 text-meta/[1.4] font-medium text-danger"
      >{{ error || auth.message }}</p>

      <div v-for="field in FIELDS" :key="field.key" class="flex flex-col gap-1.5">
        <label :for="field.id" class="text-meta/[1.4] font-medium">{{ field.label }}</label>
        <input
          :id="field.id"
          v-model="form[field.key]"
          :type="field.type"
          :autocomplete="field.autocomplete"
          :aria-invalid="errors[field.key] ? 'true' : undefined"
          :aria-describedby="errors[field.key] ? `${field.id}-error` : undefined"
          class="w-full rounded-md bg-surface px-2.5 py-2 text-sm/[1.4]"
          :class="errors[field.key] ? 'border-[1.5px] border-danger' : 'border border-line'"
        >
        <p v-if="errors[field.key]" :id="`${field.id}-error`" class="text-xs/[1.4] text-danger">
          {{ errors[field.key] }}
        </p>
      </div>

      <BaseButton type="submit" variant="primary" class="w-full" :aria-disabled="busy ? 'true' : undefined">
        {{ busy ? 'Logging in…' : 'Log in' }}
      </BaseButton>

      <p class="text-center text-xs/[1.4] text-muted">The demo login is in the README.</p>
    </form>
  </main>
</template>
