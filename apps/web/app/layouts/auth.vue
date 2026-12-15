<template>
  <div class="relative flex min-h-screen items-center justify-center overflow-hidden bg-default px-4 py-10">
    <!-- Decorative background -->
    <div
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 opacity-60"
      style="background:
        radial-gradient(60rem 30rem at 15% -10%, color-mix(in oklab, var(--ui-primary) 14%, transparent), transparent),
        radial-gradient(50rem 25rem at 110% 110%, color-mix(in oklab, var(--ui-info) 12%, transparent), transparent);"
    />
    <div class="relative w-full max-w-md">
      <slot />
    </div>
  </div>
</template>