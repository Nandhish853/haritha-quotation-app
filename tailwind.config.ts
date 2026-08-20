import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        bosch: {
          50: "#fff0f2",
          100: "#ffe0e3",
          500: "#e20015",
          600: "#c80012",
          700: "#a5000f",
        },
        siemens: {
          50: "#e8f7f8",
          100: "#c7edef",
          500: "#00646e",
          600: "#00525a",
          700: "#003e44",
        },
        dealership: {
          50: "#f8fafc",
          100: "#f1f5f9",
          200: "#e2e8f0",
          800: "#1e293b",
          900: "#0f172a",
        }
      },
    },
  },
  plugins: [],
};
export default config;
