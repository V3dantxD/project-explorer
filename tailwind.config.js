module.exports = {
  content: ["./app/**/*.tsx", "./components/**/*.tsx"],
  theme: {
    extend: {
      colors: {
        ink: "#161b19",
        forest: "#1e2723",
        mist: "#eef0ea",
        cream: "#f8f9f5",
        sand: "#e2e5dc",
        ember: "#d9541e",
        emberLight: "#eb6a34",
      },
      boxShadow: {
        soft: "0 20px 50px -15px rgba(22, 27, 25, 0.12)",
        card: "0 10px 30px -12px rgba(22, 27, 25, 0.08)",
        glow: "0 14px 34px -10px rgba(217, 84, 30, 0.45)",
      },
    },
  },
};
