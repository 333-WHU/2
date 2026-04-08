import type { Config } from "tailwindcss";


export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        lab: {
          950: "#040b15",
          900: "#08111d",
          850: "#0b1625",
          800: "#0f1d31",
          700: "#143055",
          500: "#36b8ff",
          400: "#67dbff",
          300: "#90f0ff",
        },
      },
      fontFamily: {
        display: ["Space Grotesk", "sans-serif"],
        body: ["IBM Plex Sans", "sans-serif"],
        mono: ["IBM Plex Mono", "monospace"],
      },
      boxShadow: {
        panel: "0 22px 60px rgba(0, 0, 0, 0.35)",
      },
      backgroundImage: {
        grid:
          "linear-gradient(rgba(103, 219, 255, 0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(103, 219, 255, 0.08) 1px, transparent 1px)",
      },
    },
  },
  plugins: [],
} satisfies Config;
