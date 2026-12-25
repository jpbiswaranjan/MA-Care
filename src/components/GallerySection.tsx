import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import { GalleryCategory, GalleryItem } from '../types/clinic';

interface GallerySectionProps {
  items: GalleryItem[];
  eyebrow?: string;
  headline?: string;
  subheadline?: string;
}

const CATEGORIES: GalleryCategory[] = [
  GalleryCategory.ALL,
  GalleryCategory.EXTERIOR,
  GalleryCategory.RECEPTION,
  GalleryCategory.WAITING,
  GalleryCategory.CONSULTATION,
  GalleryCategory.DOCTOR_CABIN,
  GalleryCategory.TREATMENT,
  GalleryCategory.LABORATORY,
];

export const GallerySection: React.FC<GallerySectionProps> = ({
  items,
  eyebrow = 'Clinic & Facilities Gallery',
  headline = 'Explore MA Care Polyclinic',
  subheadline = 'Actual photographs of our Diagnostic Laboratory, Main Reception Desk, Outpatient Treatment Room, and Clinic Entrance.',
}) => {
  const [selectedCategory, setSelectedCategory] = useState<GalleryCategory>(
    GalleryCategory.ALL,
  );
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const availableCategories = React.useMemo(() => {
    const present = new Set(items.map((i) => i.category));
    return CATEGORIES.filter((c) => c === GalleryCategory.ALL || present.has(c));
  }, [items]);

  const filteredItems =
    selectedCategory === GalleryCategory.ALL
      ? items
      : items.filter((item) => item.category === selectedCategory);

  const activeItem =
    viewerIndex !== null && filteredItems[viewerIndex]
      ? filteredItems[viewerIndex]
      : null;

  useEffect(() => {
    if (viewerIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewerIndex(null);
      if (e.key === 'ArrowRight') {
        setViewerIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredItems.length,
        );
      }
      if (e.key === 'ArrowLeft') {
        setViewerIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + filteredItems.length) % filteredItems.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerIndex, filteredItems.length]);

  const handleCategoryChange = (cat: GalleryCategory) => {
    setSelectedCategory(cat);
    setViewerIndex(null);
  };

  return (
    <section
      id="gallery"
      className="border-t border-[var(--color-border-hairline)] bg-[var(--color-surface)] py-20 lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[var(--color-teal-primary)]">
              {eyebrow}
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-4xl">
              {headline}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--color-ink-muted)]">
              {subheadline}
            </p>
          </div>
        </div>

        {/* Interactive Category Filter Segmented Control */}
        <div
          className="mt-7 flex flex-wrap items-center gap-1.5 rounded-xl bg-[var(--color-surface-muted)] p-1.5"
          role="tablist"
          aria-label="Filter clinic gallery by area"
        >
          {availableCategories.map((category) => {
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleCategoryChange(category)}
                className={`min-h-[38px] rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'bg-white text-[var(--color-ink)] shadow-sm'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* Responsive Edge-to-Edge Image Grid */}
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-2">
          {filteredItems.map((item, idx) => {
            const hasFailed = failedImages[item.id];
            return (
              <motion.figure
                key={item.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="group overflow-hidden rounded-2xl border border-[var(--color-border-hairline)] bg-[var(--color-canvas)]"
              >
                <button
                  type="button"
                  onClick={() => setViewerIndex(idx)}
                  className="relative block aspect-[4/3] w-full overflow-hidden text-left focus-visible:outline-offset-[-2px]"
                  aria-label={`Expand ${item.title} photograph`}
                >
                  {hasFailed ? (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#e6f2f1] to-[#dce4e1] p-6 text-center">
                      <Building2 className="h-8 w-8 text-[var(--color-teal-primary)]" />
                      <span className="mt-2 text-sm font-medium text-[var(--color-ink)]">
                        {item.title}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                  <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink)] opacity-0 shadow-sm transition-opacity duration-200 group-hover:opacity-100">
                    <Expand className="h-3.5 w-3.5" />
                    View
                  </span>
                </button>
                <figcaption className="px-5 py-4">
                  <p className="text-xs font-semibold text-[var(--color-teal-primary)]">
                    {item.category}
                  </p>
                  <h3 className="mt-0.5 font-display text-lg font-semibold text-[var(--color-ink)]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--color-ink-muted)] line-clamp-2">
                    {item.caption}
                  </p>
                </figcaption>
              </motion.figure>
            );
          })}
        </div>
      </div>

      {/* Fullscreen Lightbox Viewer */}
      <AnimatePresence>
        {activeItem && viewerIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#091516]/90 p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={activeItem.title}
            onClick={() => setViewerIndex(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setViewerIndex(null)}
                className="absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[var(--color-ink)] shadow-md hover:bg-white"
                aria-label="Close image viewer"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="relative flex max-h-[72vh] w-full items-center justify-center bg-[#0b181a]">
                <img
                  src={activeItem.imageUrl}
                  alt={activeItem.title}
                  className="max-h-[72vh] w-full object-contain"
                />

                {filteredItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setViewerIndex(
                          (viewerIndex - 1 + filteredItems.length) %
                            filteredItems.length,
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[var(--color-ink)] shadow-md hover:bg-white"
                      aria-label="Previous clinic photograph"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setViewerIndex((viewerIndex + 1) % filteredItems.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[var(--color-ink)] shadow-md hover:bg-white"
                      aria-label="Next clinic photograph"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-col gap-2 p-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-[var(--color-teal-primary)]">
                    {activeItem.category}
                  </p>
                  <h3 className="mt-1 font-display text-xl font-semibold text-[var(--color-ink)]">
                    {activeItem.title}
                  </h3>
                  <p className="mt-1 max-w-2xl text-sm text-[var(--color-ink-muted)]">
                    {activeItem.caption}
                  </p>
                </div>
                <p className="font-mono text-xs tabular-nums text-[var(--color-ink-muted)] shrink-0">
                  {viewerIndex + 1} / {filteredItems.length}
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
