import type { TourDefinition } from "../types";

export const blogTour: TourDefinition = {
  id: "blog",
  name: "Journal & Guides Tour",
  description:
    "Browse practical Quran study guides, Hifz tips, daily adhkar routines, and caption studio walkthroughs.",
  route: "/blog",
  steps: [
    {
      id: "blog-intro",
      title: "Aayah Studio Journal & Guides",
      body: "Explore practical, distraction-free articles on Quran memorization, consistent daily worship routines, Surah reflections, and crafting video captions.",
    },
    {
      id: "blog-header",
      target: '[data-tour="blog-header"]',
      title: "Curated Learning Library",
      body: "Every guide is written to connect directly with Aayah Studio's reading, listening, Adhkar, and Hifz tools so reflection leads to action.",
      side: "bottom",
      align: "start",
    },
    {
      id: "blog-categories",
      target: '[data-tour="blog-categories"]',
      title: "Filter by Topic",
      body: "Switch effortlessly between Guides, Quran, Hifz, Adhkar, and Studio articles using the category pills.",
      side: "bottom",
      align: "start",
    },
    {
      id: "blog-grid",
      target: '[data-tour="blog-grid"]',
      title: "Read & Put Into Practice",
      body: "Open any article for estimated reading time, clean typography, and direct links back into Today's Routine, Reader, or Caption Studio.",
      side: "top",
      align: "center",
    },
  ],
};
