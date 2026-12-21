import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({ baseDirectory: __dirname });

const eslintConfig = [
  {
    ignores: ["node_modules/**", ".next/**", "dist/**", "dist-test/**"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // A promise nobody awaits fails silently, or after the response has gone. Type-aware, so TypeScript files only.
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: __dirname },
    },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
  {
    // One-off CommonJS maintenance scripts run with plain `node`, so require() is correct there.
    files: ["**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];

export default eslintConfig;
