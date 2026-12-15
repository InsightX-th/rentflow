import prettier from "eslint-config-prettier";
import vue from "eslint-plugin-vue";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/.nuxt/**", "**/.output/**", ".data/**"] },
  ...tseslint.configs.recommended,
  ...vue.configs["flat/essential"],
  { files: ["**/*.vue"], languageOptions: { parserOptions: { parser: tseslint.parser } } },
  prettier,
  {
    files: ["**/*.{ts,mts,vue}"],
    rules: {
      "no-var": "error",
      "prefer-const": "error",
      "prefer-arrow-callback": "error",
      "func-style": ["error", "expression"],
      "@typescript-eslint/no-explicit-any": "error",
      "vue/block-order": ["error", { order: ["template", "script", "style"] }],
      "vue/multi-word-component-names": "off",
      // Page roots render several siblings inside the layout.
      "vue/no-multiple-template-root": "off",
      // TypeScript already reports unknown names.
      "no-undef": "off",
    },
  },
);
