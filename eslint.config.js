// Managed by Foundation (kit/common/eslint.config.js) — do not edit in the project.
import globals from "globals";

// Only what catches real breakage: names that do not exist, and leftovers.
export default [
    { ignores: ["dist/**", "public/assets/**", "public/sw.js", "vendor/**", "node_modules/**", "storage/**"] },
    {
        files: ["src/**/*.js", "tests/**/*.mjs", "scripts/**/*.mjs"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: { ...globals.browser, ...globals.node, ...globals.serviceworker, __ASSETS__: "readonly", __APP_VERSION__: "readonly" }
        },
        rules: {
            "no-undef": "error",
            "no-unused-vars": ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }]
        }
    },
    {
        files: ["src/js/foundation/sw.js", "src/sw.extra.js"],
        languageOptions: { globals: { ...globals.serviceworker, __ASSETS__: "readonly", __OFFLINE__: "readonly", __BYPASS__: "readonly" } }
    }
];
