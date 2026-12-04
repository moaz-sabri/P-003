// Theme through the Foundation module. The stored setting keeps its old value "system" (= auto).
import { createTheme } from "./foundation/theme.js";

export const theme = createTheme();
export const applyTheme = (value) => theme.set(value === "system" ? "auto" : value);
