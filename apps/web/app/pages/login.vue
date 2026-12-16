<template>
  <div>
    <!-- Brand -->
    <div class="mb-8 text-center">
      <img
        src="/brand/logo.svg"
        alt=""
        class="mx-auto mb-4 h-16 w-16 rounded-2xl shadow-lg shadow-primary/20"
        width="64"
        height="64"
      />
      <h1 class="text-2xl font-bold tracking-tight text-default">{{ t("app.name") }}</h1>
      <p class="mt-1 text-sm text-muted">{{ t("app.tagline") }}</p>
    </div>

    <!-- Card -->
    <div class="panel p-6 shadow-sm">
      <h2 class="mb-5 text-lg font-semibold text-default">{{ t("auth.signInTitle") }}</h2>

      <UAlert
        v-if="error"
        :title="error"
        color="error"
        variant="subtle"
        class="mb-4"
        icon="solar:danger-triangle-linear"
      />

      <UForm :state="state" :schema="schema" class="space-y-4" @submit="onSubmit">
        <UFormField :label="t('auth.email')" name="email" required>
          <UInput
            v-model="state.email"
            type="email"
            autocomplete="email"
            :placeholder="t('auth.emailPlaceholder')"
            icon="solar:letter-linear"
            :ui="{ base: 'h-11' }"
            class="w-full"
          />
        </UFormField>

        <UFormField :label="t('auth.password')" name="password" required>
          <UInput
            v-model="state.password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="current-password"
            :placeholder="t('auth.passwordPlaceholder')"
            icon="solar:lock-password-linear"
            :ui="{ base: 'h-11 pe-11' }"
            class="w-full"
          >
            <template #trailing>
              <UButton
                :icon="showPassword ? 'solar:eye-closed-linear' : 'solar:eye-linear'"
                variant="ghost"
                color="neutral"
                size="xs"
                :aria-label="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
                @click="showPassword = !showPassword"
              />
            </template>
          </UInput>
        </UFormField>

        <!-- Keeps its height while loading, so the button does not jump. -->
        <div v-if="siteKey" class="min-h-[65px]">
          <NuxtTurnstile ref="turnstile" v-model="token" :options="{ theme: colorMode.value === 'dark' ? 'dark' : 'light', size: 'flexible', language: locale, action: 'login' }" />
        </div>

        <UButton
          type="submit"
          block
          color="primary"
          size="xl"
          class="h-12 justify-center text-base"
          :loading="loading"
          :label="loading ? t('auth.signingIn') : t('auth.signIn')"
        />
      </UForm>
    </div>

    <!-- Footer -->
    <p class="mt-6 text-center text-xs text-muted">
      © {{ new Date().getFullYear() }} RentFlow · {{ t('app.tagline') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { z } from "zod";

definePageMeta({ layout: "auth" });

const { t } = useI18n();
const { login } = useAuth();
const router = useRouter();
const route = useRoute();

const schema = z.object({
  email: z.string().min(1, t("validation.email")).email(t("validation.emailFormat")),
  password: z.string().min(1, t("validation.password")),
});

const state = reactive({ email: "", password: "" });
const loading = ref(false);
const error = ref("");
const showPassword = ref(false);

const { locale } = useI18n();
const colorMode = useColorMode();
const siteKey = useRuntimeConfig().public.turnstile.siteKey;
const turnstile = useTemplateRef<{ reset: () => void }>("turnstile");
const token = ref("");

const onSubmit = async () => {
  error.value = "";
  if (siteKey && !token.value) {
    error.value = "กรุณารอให้ระบบยืนยันว่าคุณไม่ใช่บอท แล้วกดอีกครั้ง";
    return;
  }
  loading.value = true;
  try {
    await login(state.email, state.password, token.value || undefined);
    const redirect = route.query.redirect;
    const target =
      typeof redirect === "string" && /^\/(?![/\\])/.test(redirect) ? redirect : "/dashboard";
    await router.replace(target);
  } catch (err) {
    const statusCode = (err as { statusCode?: number }).statusCode;
    // Cloudflare accepts each answer once, so a retry needs a new one.
    turnstile.value?.reset();
    token.value = "";
    if (statusCode === 403) {
      error.value = "ยืนยันตัวตนไม่สำเร็จ กรุณาลองใหม่";
    } else if (statusCode === 429) {
      error.value = "ลองเข้าสู่ระบบบ่อยเกินไป กรุณารอสักครู่";
    } else if (statusCode === 401) {
      error.value = t("auth.invalidCredentials");
    } else {
      error.value = t("auth.networkError");
    }
  } finally {
    loading.value = false;
  }
};
</script>
