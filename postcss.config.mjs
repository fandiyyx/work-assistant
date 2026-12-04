// Tailwind CSS v4 runs through PostCSS under Webpack (`next build --webpack`),
// which this project uses because Turbopack is unavailable on Windows.
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
