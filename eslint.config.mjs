import { FlatCompat } from "@eslint/eslintrc";
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });
const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "load-test/**", "playwright-report/**", "test-results/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  // Uploaded images come from our own API at small sizes, so next/image would only add work. Fonts are chosen at runtime by the master.
  { rules: { "@next/next/no-img-element": "off", "@next/next/no-page-custom-font": "off" } },
  // CommonJS scripts load their modules with require(); that is the right syntax there, not a mistake.
  { files: ["**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
];
export default config;
