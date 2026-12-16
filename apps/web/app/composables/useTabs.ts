/** Tabs kept in the address (?tab=…), so links and the back button work. The first one is the default. */
export const useTabs = <T extends { label: string; value: string; icon?: string }>(tabs: T[]) => {
  const route = useRoute();
  const router = useRouter();
  const tab = computed({
    get: () => tabs.find((item) => item.value === route.query.tab)?.value ?? tabs[0]!.value,
    set: (value: string | number) => { void router.replace({ query: { ...route.query, tab: value } }); },
  });
  return { tab, tabs };
};
