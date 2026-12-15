import { Link } from "@tanstack/react-router";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  House,
  Menu,
  Moon,
  Sun,
  X,
  Ruler,
  LayoutGrid,
  Armchair,
  Palette,
  Play,
  Wallet,
} from "lucide-react";

const ThemeContext = createContext({ dark: false, toggle: () => {} });
export function PlannerTheme({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    return () => document.documentElement.classList.remove("dark");
  }, [dark]);
  return (
    <ThemeContext.Provider value={{ dark, toggle: () => setDark((v) => !v) }}>
      <div
        className={dark ? "planner dark" : "planner"}
        data-client-ready={ready ? "true" : "false"}
      >
        {children}
      </div>
    </ThemeContext.Provider>
  );
}
export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="House Planner home">
      <span className="brand-icon">
        <House size={23} strokeWidth={1.6} />
      </span>
      <span>
        house<span className="brand-light">planner</span>
        <span className="brand-dot">.</span>
      </span>
    </Link>
  );
}
export function Header() {
  const { dark, toggle } = useContext(ThemeContext);
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Main navigation">
          <Link to="/" hash="how-it-works">
            How it works
          </Link>
          <Link to="/" hash="features">
            Features
          </Link>
          <Link to="/" hash="gallery">
            Design inspiration
          </Link>
        </nav>
        <div className="header-actions">
          <button
            className="icon-button"
            onClick={toggle}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <Link to="/design" className="button button-small">
            Start designing <ArrowUpRight size={16} />
          </Link>
          <button
            className="icon-button mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="mobile-nav" aria-label="Mobile navigation">
          <Link to="/" hash="how-it-works" onClick={() => setOpen(false)}>
            How it works
          </Link>
          <Link to="/" hash="features" onClick={() => setOpen(false)}>
            Features
          </Link>
          <Link to="/" hash="gallery" onClick={() => setOpen(false)}>
            Design inspiration
          </Link>
          <Link to="/" hash="faq" onClick={() => setOpen(false)}>
            FAQs
          </Link>
        </nav>
      )}
    </header>
  );
}
export const steps = [
  {
    title: "Plot",
    short: "Your plot",
    description: "Every great home starts with a little space. Set your plot dimensions.",
    icon: Ruler,
  },
  {
    title: "Rooms and Blueprints",
    short: "Make room",
    description: "Find a layout that fits your family and the way you live.",
    icon: LayoutGrid,
  },
  {
    title: "Interior",
    short: "Bring it to life",
    description: "Explore interiors that turn a house into your home.",
    icon: Armchair,
  },
  {
    title: "Colours",
    short: "Find your palette",
    description: "Create harmony with colours that feel just right.",
    icon: Palette,
  },
  {
    title: "Animation",
    short: "Take a walkthrough",
    description: "See your vision from a whole new perspective.",
    icon: Play,
  },
  {
    title: "Budget and PDF",
    short: "Plan with confidence",
    description: "Get a clear estimate and take your design with you.",
    icon: Wallet,
  },
];
export function Footer() {
  return (
    <footer className="site-footer container">
      <div className="footer-top">
        <div>
          <Brand />
          <p>A little imagination. A place to call home.</p>
        </div>
        <nav aria-label="Footer navigation">
          <Link to="/" hash="how-it-works">
            How it works
          </Link>
          <Link to="/" hash="gallery">
            Inspiration
          </Link>
          <Link to="/" hash="faq">
            FAQs
          </Link>
          <Link to="/design">
            Start designing <ArrowUpRight size={14} />
          </Link>
        </nav>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getUTCFullYear()} House Planner. Made for your next chapter.</span>
        <span>Thoughtfully designed, just like your home.</span>
      </div>
    </footer>
  );
}
