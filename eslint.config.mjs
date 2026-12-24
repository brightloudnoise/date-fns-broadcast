import globals from "globals";
import pluginJs from "@eslint/js";
import tseslint from "typescript-eslint";


/** @type {import('eslint').Linter.Config[]} */
export default [
  // Generated output. Flat config does not read .gitignore, so a local
  // `coverage/` or `dist/` would otherwise be linted.
  {ignores: ["**/coverage/", "**/dist/"]},
  {files: ["**/*.{js,mjs,cjs,ts}"]},
  {languageOptions: { globals: globals.browser }},
  pluginJs.configs.recommended,
  ...tseslint.configs.recommended,
];