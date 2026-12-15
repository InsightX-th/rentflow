/**
 * `v-stack` on a <table>: below 640px each row becomes a card (see .stack-table
 * in main.css), labelled with the text of its column header.
 */
const label = (table: HTMLTableElement) => {
  const headers = [...table.querySelectorAll("thead th")].map((cell) => cell.textContent?.trim() ?? "");
  for (const row of table.tBodies[0]?.rows ?? []) {
    [...row.cells].forEach((cell, index) => { cell.dataset.label = headers[index] ?? ""; });
  }
};

export default defineNuxtPlugin((nuxt) => {
  nuxt.vueApp.directive<HTMLTableElement>("stack", {
    mounted: label,
    updated: label,
    getSSRProps: () => ({}),
  });
});
