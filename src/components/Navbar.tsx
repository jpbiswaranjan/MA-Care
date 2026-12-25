import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarCheck,
  Hash,
  Images,
  Info,
  Lock,
  MoreVertical,
  Phone,
  Stethoscope,
  Users,
} from 'lucide-react';
import { MaCareLogo } from './MaCareLogo';

interface NavbarProps {
  onNavigate: (sectionId: string) => void;
  onOpenBooking: () => void;
  onOpenTokenStatus: () => void;
  onOpenAdmin: () => void;
  activeSection: string;
}

const PRIMARY_LINKS = [
  { id: 'about', label: 'About', icon: Info },
  { id: 'services', label: 'Services', icon: Stethoscope },
  { id: 'doctors', label: 'Doctors', icon: Users },
  { id: 'gallery', label: 'Gallery', icon: Images },
  { id: 'contact', label: 'Contact', icon: Phone },
];

export const Navbar: React.FC<NavbarProps> = ({
  onNavigate,
  onOpenBooking,
  onOpenTokenStatus,
  onOpenAdmin,
  activeSection,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const handleNavClick = (id: string) => {
    setMenuOpen(false);
    onNavigate(id);
  };

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-200 ${
        scrolled
          ? 'border-b border-[var(--color-border-hairline)] bg-white/95 shadow-[0_2px_10px_rgba(15,32,34,0.05)] backdrop-blur-sm'
          : 'border-b border-[var(--color-border-hairline)]/60 bg-[var(--color-canvas)]/95 backdrop-blur-sm'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
        {/* Brand */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('home');
          }}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[var(--color-ink)] focus-visible:rounded-lg"
        >
          <MaCareLogo size={36} />
          <span className="font-display text-lg font-semibold tracking-tight sm:text-xl">
            MA Care Polyclinic
          </span>
        </a>

        {/* Desktop Links */}
        <nav
          className="hidden items-center gap-6 lg:flex"
          aria-label="Primary Navigation"
        >
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('home');
            }}
            className={`relative shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors duration-150 ${
              activeSection === 'home'
                ? 'text-[var(--color-teal-primary)]'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Home
            {activeSection === 'home' && (
              <motion.span
                layoutId="nav-underline"
                className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[var(--color-teal-primary)]"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
          </a>
          {PRIMARY_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.id);
                }}
                className={`relative shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--color-teal-primary)]'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="nav-underline"
                    className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[var(--color-teal-primary)]"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Actions + Three-Dot Menu (all screen sizes) */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onOpenBooking();
            }}
            className="btn-tactile-primary hidden min-h-[40px] shrink-0 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap sm:inline-flex"
          >
            Book Appointment
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`btn-tactile-secondary inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                menuOpen ? 'border-[var(--color-teal-primary)] text-[var(--color-teal-primary)]' : ''
              }`}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
            >
              <MoreVertical className="h-5 w-5" />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  role="menu"
                  aria-label="Clinic navigation menu"
                  className="absolute right-0 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-[var(--color-border-hairline)] bg-white py-2 shadow-xl"
                >
                  <div className="space-y-0.5 px-2">
                    {PRIMARY_LINKS.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavClick(item.id)}
                          className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-[var(--color-teal-soft)] text-[var(--color-teal-primary)]'
                              : 'text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-[var(--color-teal-primary)]" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="my-2 border-t border-[var(--color-border-hairline)]" />

                  <div className="space-y-0.5 px-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenTokenStatus();
                      }}
                      className="flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-muted)]"
                    >
                      <Hash className="h-4 w-4 shrink-0 text-[var(--color-teal-primary)]" />
                      <span>Check Token Status</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenBooking();
                      }}
                      className="flex min-h-[42px] w-full items-center gap-3 rounded-xl bg-[var(--color-teal-soft)]/70 px-3 text-left text-sm font-semibold text-[var(--color-teal-primary)] transition-colors hover:bg-[var(--color-teal-soft)]"
                    >
                      <CalendarCheck className="h-4 w-4 shrink-0" />
                      <span>Book Appointment</span>
                    </button>
                  </div>

                  <div className="my-2 border-t border-[var(--color-border-hairline)]" />

                  <div className="px-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAdmin();
                      }}
                      className="flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink)]"
                    >
                      <Lock className="h-4 w-4 shrink-0" />
                      <span>Admin Access</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
};
