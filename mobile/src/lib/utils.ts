import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The font weights are separate font families (see tailwind.config.js). Registering them lets a
// later `font-sans-bold` replace an earlier `font-sans` instead of both being kept.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-family": [{ font: ["sans", "sans-medium", "sans-semibold", "sans-bold", "display", "display-bold"] }],
    },
  },
});

/** Joins class names and lets later Tailwind classes win over earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
