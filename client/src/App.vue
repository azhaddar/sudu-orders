<script setup>
import OrdersView from './views/OrdersView.vue';
import LoginView from './views/LoginView.vue';
import { useAuthStore } from './stores/auth.js';
import { onSessionEnded } from './api.js';

const auth = useAuthStore();

// If the server says the token is no longer valid (it expired after a
// shift, or the server's secret changed), go back to the login screen and
// say why.
onSessionEnded((message) => auth.logout(message));
</script>

<template>
  <OrdersView v-if="auth.username" />
  <LoginView v-else />
</template>
