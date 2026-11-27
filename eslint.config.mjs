import { defineConfig } from "eslint/config";
import next from "eslint-config-next";
import firebaseRulesPlugin from "@firebase/eslint-plugin-security-rules";

export default defineConfig([
  { ignores: ["dist/**", "dev-dist/**", "node_modules/**", "coverage/**", ".next/**"] },
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
    extends: [...next],
  },
  {
    files: ["**/*.rules"],
    plugins: {
      "@firebase/security-rules": firebaseRulesPlugin,
    },
    languageOptions: {
      parser: firebaseRulesPlugin.parser,
    },
    rules: {
      "@firebase/security-rules/no-open-reads": "warn",
      "@firebase/security-rules/no-open-writes": "error",
      "@firebase/security-rules/no-redundant-matches": "error",
    },
  },
]);
