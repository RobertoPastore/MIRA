/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Palette Mira: nero profondo + blu notte + accento verde.
        bg: "#050507",
        panel: "#0f101a",
        border: "#1a2235",
        accent: "#42d392",     // verde Mira
        accent2: "#647eff",    // indigo Mira (gradient)
      },
      animation: {
        fadein: "fadein 0.18s ease-out",
      },
      keyframes: {
        fadein: { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "none" } },
      },
    },
  },
  plugins: [],
};
