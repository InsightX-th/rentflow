/** White on the brand yellow is unreadable, so anything filled with it uses dark text and icons. */
const onYellow = [{ color: "warning" as const, variant: "solid" as const, class: "text-[#2b2800]" }];

export default defineAppConfig({
  ui: {
    colors: { primary: "brand", neutral: "slate" },
    button: {
      slots: { base: "rounded-xl font-medium cursor-pointer" },
      compoundVariants: [
        ...onYellow,
        // 10% of the brand blue disappears on the dark navy surfaces.
        { color: "primary" as const, variant: "soft" as const, class: "dark:bg-primary/40 dark:hover:bg-primary/55 dark:text-white" },
        { variant: "link" as const, class: "underline-offset-4 hover:underline" },
      ],
    },
    badge: { slots: { base: "whitespace-nowrap" }, compoundVariants: onYellow },
    input: { slots: { base: "rounded-xl" } },
    select: { slots: { base: "rounded-xl" } },
    textarea: { slots: { base: "rounded-xl" } },
    // Solid yellow or coral alerts are unreadable with inverted text.
    alert: { defaultVariants: { variant: "subtle" } },
    calendar: { slots: { cellTrigger: "data-today:font-bold data-today:not-data-[selected]:text-(--ink-primary)" } },
    tabs: {
      compoundVariants: [{
        // Labels keep their width and the strip scrolls; the plain brand blue is too dark on navy.
        color: "primary" as const, variant: "link" as const,
        class: { list: "overflow-x-auto overflow-y-hidden", trigger: "shrink-0 data-[state=active]:text-(--ink-primary)" },
      }],
    },
    modal: { slots: { content: "rounded-2xl", footer: "justify-end" } },
  },
});
