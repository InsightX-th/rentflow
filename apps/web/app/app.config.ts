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
    badge: {
      slots: { base: "whitespace-nowrap" },
      // Stock small badges are 8 and 10px, too small for Thai.
      variants: { size: { xs: { base: "text-xs/4 px-1.5 py-0.5" }, sm: { base: "text-xs/4 px-2 py-1" } } },
      compoundVariants: onYellow,
    },
    input: { slots: { base: "rounded-xl" } },
    select: { slots: { base: "rounded-xl" } },
    textarea: { slots: { base: "rounded-xl" } },
    // Solid yellow or coral alerts are unreadable with inverted text.
    alert: { defaultVariants: { variant: "subtle" } },
    calendar: { slots: { cellTrigger: "data-today:font-bold data-today:not-data-[selected]:text-(--ink-primary)" } },
    // Slim: a 32×18 track with a flat knob. The stock "off" grey disappears on tinted panels.
    switch: {
      slots: {
        root: "items-center", base: "cursor-pointer border-[3px] data-[state=unchecked]:bg-slate-300 dark:data-[state=unchecked]:bg-slate-600",
        thumb: "bg-white shadow-none", label: "font-normal", description: "text-xs",
      },
      variants: { size: { md: {
        base: "w-8", container: "h-[18px]", wrapper: "text-sm",
        thumb: "size-3 group-active/switch:w-3 data-[state=checked]:translate-x-3.5 data-[state=checked]:group-active/switch:translate-x-3.5",
      } } },
    },
    tabs: {
      compoundVariants: [{
        // Labels keep their width and the strip scrolls; the plain brand blue is too dark on navy.
        color: "primary" as const, variant: "link" as const,
        class: { list: "overflow-x-auto overflow-y-hidden", trigger: "shrink-0 data-[state=active]:text-(--ink-primary)" },
      }],
    },
    // Stock dialogs are 512px wide, which crowds two-column forms; confirmations stay narrow in ConfirmDialog.
    modal: { slots: { content: "rounded-2xl sm:max-w-2xl", body: "sm:p-6", header: "sm:px-6", footer: "justify-end sm:px-6" } },
  },
});
