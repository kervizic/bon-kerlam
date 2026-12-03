import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

// Code copié depuis le registre @fluid / shadcn (ne pas modifier, cf. skill
// fluid-functionalism) : contrôlé par tsc, pas par nos règles de style.
const REGISTRY = [
  "src/components/ui/**",
  "src/components/fluid-hover-highlight.tsx",
  "src/hooks/use-fluid-hover.ts",
  "src/hooks/use-merge-split.tsx",
  "src/hooks/use-touch-primary.tsx",
  "src/lib/{elevated,font-weight,icon-context,key-cap,omit,popup,shape-context,size-context,springs,surface-classes,surface-context,type-scale}.{ts,tsx}",
];

export default tseslint.config(
  { ignores: ["dist", "dev-dist", "playwright-report", "test-results", ...REGISTRY] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { ecmaVersion: 2023, globals: { ...globals.browser, ...globals.node } },
    plugins: { "react-refresh": reactRefresh },
    rules: {
      "no-console": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "react-refresh/only-export-components": "off",
    },
  },
);
