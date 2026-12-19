const { hairlineWidth } = require("nativewind/theme");

// <alpha-value> lets opacity modifiers work on the tokens, e.g. bg-working/10.
const color = (name) => `hsl(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        border: color("border"),
        input: color("input"),
        ring: color("ring"),
        background: color("background"),
        foreground: color("foreground"),
        primary: { DEFAULT: color("primary"), foreground: color("primary-foreground") },
        secondary: { DEFAULT: color("secondary"), foreground: color("secondary-foreground") },
        destructive: { DEFAULT: color("destructive"), foreground: color("destructive-foreground") },
        muted: { DEFAULT: color("muted"), foreground: color("muted-foreground") },
        accent: { DEFAULT: color("accent"), foreground: color("accent-foreground") },
        popover: { DEFAULT: color("popover"), foreground: color("popover-foreground") },
        card: { DEFAULT: color("card"), foreground: color("card-foreground") },
        working: { DEFAULT: color("working"), foreground: color("working-foreground") },
        "on-break": { DEFAULT: color("on-break"), foreground: color("on-break-foreground") },
        overtime: color("overtime"),
      },
      // React Native picks a font file by family, not by weight, so each weight is its own family
      // (loaded in src/app/_layout.tsx). Use these instead of font-medium / font-bold.
      fontFamily: {
        sans: ["Barlow_400Regular"],
        "sans-medium": ["Barlow_500Medium"],
        "sans-semibold": ["Barlow_600SemiBold"],
        "sans-bold": ["Barlow_700Bold"],
        display: ["BarlowCondensed_600SemiBold"],
        "display-bold": ["BarlowCondensed_700Bold"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      borderWidth: {
        hairline: hairlineWidth(),
      },
    },
  },
  future: {
    hoverOnlyWhenSupported: true,
  },
  plugins: [require("tailwindcss-animate")],
};
