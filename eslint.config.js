// ESLint flat config: recommended JS/TS rules with type-checking left to `tsc`.
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "workers/**/dist/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // tsc (strict, with DOM libs) already covers undefined globals for TS
    files: ["src/**/*.ts", "tests/**/*.ts"],
    rules: { "no-undef": "off" },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    // Cloudflare Worker — Web API globals (بدون Node)
    files: ["workers/**/*.js"],
    languageOptions: {
      globals: {
        caches: "readonly",
        console: "readonly",
        fetch: "readonly",
        AbortSignal: "readonly",
        Response: "readonly",
        Request: "readonly",
        URL: "readonly",
        WebAssembly: "readonly",
      },
    },
  }
);
