// Linear-light intensities. The pigment model and the particle solver are shared by all studios.
const STUDIOS = {
  daylight: { name: "Neutral paper", surface: 1, ambient: [0.20, 0.20, 0.20], key: [7.6, 7.6, 7.6], fill: [2.4, 2.4, 2.4], backlight: [0, 0, 0], shadow: 0.46 },
  charcoal: { name: "Charcoal velvet", surface: 2, ambient: [0.14, 0.15, 0.18], key: [8.6, 8.9, 9.5], fill: [1.3, 1.6, 2.5], backlight: [0, 0, 0], shadow: 0.40 },
  lightbox: { name: "Frosted lightbox", surface: 3, ambient: [0.16, 0.22, 0.27], key: [5.0, 6.2, 7.3], fill: [1.7, 2.3, 3.2], backlight: [0.24, 0.32, 0.37], shadow: 0.15 },
  amber: { name: "Amber on oak", surface: 4, ambient: [0.24, 0.17, 0.11], key: [9.5, 6.4, 3.4], fill: [2.8, 2.0, 1.3], backlight: [0.15, 0.067, 0.024], shadow: 0.53 },
  grid: { name: "Neutral grid", surface: 5, ambient: [0.17, 0.17, 0.17], key: [6.8, 6.8, 6.8], fill: [2.2, 2.2, 2.2], backlight: [0.08, 0.08, 0.08], shadow: 0.40 }
};

const BASE_STUDIO = {
  surface: 0, ambient: [0.12, 0.19, 0.29], key: [10.0, 9.5, 8.6],
  fill: [2.6, 3.7, 5.8], backlight: [0, 0, 0], shadow: 0.52
};
