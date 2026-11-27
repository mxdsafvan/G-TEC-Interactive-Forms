/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0B1F3A',
          blue: '#1E40AF',
          accent: '#F59E0B',
          surface: '#0F2748',
          card: '#163359',
        },
      },
    },
  },
  plugins: [],
}
