<template>
  <ol class="grid gap-x-6 gap-y-2"><slot /></ol>
</template>

<style scoped>
/* Same pink as the numbers drawn on the screenshots. The column count follows the width the list really has. */
ol { counter-reset: step; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); }
:slotted(li) { counter-increment: step; position: relative; padding-left: 2.25rem; color: var(--ui-text); }
:slotted(li)::before {
  content: counter(step);
  position: absolute;
  left: 0;
  top: 0.1rem;
  width: 1.6rem;
  border-radius: 9999px;
  background: #e5007d;
  color: white;
  font-weight: 700;
  font-size: 0.875rem;
  line-height: 1.6rem;
  text-align: center;
}
</style>
