/** White on the brand yellow is unreadable, so anything filled with it uses dark text and icons. */
const onYellow = [{ color: "warning" as const, variant: "solid" as const, class: "text-[#2b2800]" }];

export default defineAppConfig({
  ui: {
    colors: { primary: "brand", neutral: "slate" },
    button: { slots: { base: "rounded-xl font-medium cursor-pointer" }, compoundVariants: onYellow },
    badge: { compoundVariants: onYellow },
    input: { slots: { base: "rounded-xl" } },
    select: { slots: { base: "rounded-xl" } },
    textarea: { slots: { base: "rounded-xl" } },
    // Solid yellow or coral alerts are unreadable with inverted text.
    alert: { defaultVariants: { variant: "subtle" } },
    calendar: { slots: { cellTrigger: "data-today:font-bold data-today:not-data-[selected]:text-(--ink-primary)" } },
    modal: { slots: { content: "rounded-2xl", footer: "justify-end" } },
  },
});
