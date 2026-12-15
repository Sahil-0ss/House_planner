import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Layers3,
  MousePointer2,
  Play,
  Ruler,
  Sparkles,
  SquareArrowOutUpRight,
} from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Footer, steps } from "@/components/house-planner/shared";
import cutaway from "@/assets/home-cutaway.asset.json";
import exterior from "@/assets/modern-house.asset.json";
import interior from "@/assets/living-room.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "House Planner — A home that starts with you" },
      {
        name: "description",
        content:
          "Imagine your future home. Explore a thoughtful six-step journey from your plot to a beautiful, personal home design.",
      },
      { property: "og:title", content: "House Planner — A home that starts with you" },
      {
        property: "og:description",
        content: "Your space. Your style. Your next chapter. Explore House Planner.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});
const samples = [
  {
    title: "The Courtyard House",
    category: "MODERN · OPEN & AIRY",
    details: "3 bedrooms · 2 bathrooms · 1,800 sq ft",
    image: exterior.url,
    alt: "Contemporary home with a landscaped courtyard",
  },
  {
    title: "A softer kind of living",
    category: "INTERIOR · WARM MINIMALISM",
    details: "Natural textures · Warm neutrals · Thoughtful details",
    image: interior.url,
    alt: "Warm minimalist living room with a cream sofa and courtyard views",
  },
  {
    title: "Room for your next chapter",
    category: "BLUEPRINT · FAMILY LIVING",
    details: "3 bedrooms · Open kitchen · Garden terrace",
    image: cutaway.url,
    alt: "Isometric cutaway of a modern three-bedroom home",
  },
];
const faqs = [
  [
    "Do I need any design experience?",
    "Not at all. House Planner is designed to guide you one step at a time, from choosing your plot to exploring a style that feels like you.",
  ],
  [
    "Can I use my own plot dimensions?",
    "Yes. The planned plot step includes preset sizes and custom width and depth fields. This first preview shows the interface only; layout generation will come in a later stage.",
  ],
  [
    "Will I be able to explore my home in 3D?",
    "That is part of the planned experience. For now, all home images and previews are static examples, not interactive 3D models.",
  ],
  [
    "Can I download my design and budget?",
    "A budget summary and PDF export are planned for the final step. Downloads and budget calculations are not active in this interface preview.",
  ],
];
function Landing() {
  const [tour, setTour] = useState(false);
  const [sample, setSample] = useState<number | null>(null);
  const selected = sample !== null ? samples[sample] : undefined;
  return (
    <main>
      <section className="hero drafting-grid">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">
              <span className="status-dot" /> BIG DREAMS. THOUGHTFUL PLANS.
            </span>
            <h1>
              A home that
              <br />
              starts with <em>you.</em>
            </h1>
            <p>
              From the first idea to the final detail, shape a home
              <br className="desktop-break" /> that fits your life. One simple step at a time.
            </p>
            <div className="hero-buttons">
              <Link to="/design" className="button">
                Start designing <ArrowUpRight size={19} />
              </Link>
              <button className="button button-outline" onClick={() => setTour(true)}>
                <span className="play-circle">
                  <Play size={12} fill="currentColor" />
                </span>{" "}
                See how it works
              </button>
            </div>
            <div className="hero-note">
              <Check size={15} />
              <span>No design experience needed</span>
              <span className="note-divider" />
              <span>Made for your imagination</span>
            </div>
          </div>
          <div className="hero-visual">
            <div className="model-toolbar">
              <span>
                <span className="status-dot" /> A LITTLE PREVIEW OF POSSIBILITY
              </span>
              <span className="model-view">
                3D VIEW <Layers3 size={14} />
              </span>
            </div>
            <div className="model-image">
              <img
                src={cutaway.url}
                alt="Architectural cutaway showing a warm, modern family home with oak floors and a garden"
                width={1472}
                height={1104}
                fetchPriority="high"
              />
              <span className="dimension dimension-top">40′ – 0″</span>
              <span className="dimension dimension-side">30′ – 0″</span>
              <span className="model-label">
                <span className="status-dot" /> The possibilities are personal.
              </span>
              <span className="north-arrow">
                N<br />↑
              </span>
            </div>
            <div className="model-bottom">
              <span>
                <Ruler size={15} /> YOUR VISION, TAKING SHAPE
              </span>
              <span>CONCEPT NO. 001</span>
            </div>
            <div className="floating-note">
              <span className="floating-icon">
                <HouseIcon />
              </span>
              <div>
                <strong>Built around you</strong>
                <span>Your space. Your style. Your story.</span>
              </div>
              <Sparkles size={17} />
            </div>
          </div>
        </div>
        <div className="container hero-strip">
          <span>A simpler way to imagine home.</span>
          <div>
            <span>
              <Ruler size={17} /> Thoughtful layouts
            </span>
            <span>
              <Layers3 size={17} /> Beautiful possibilities
            </span>
            <span>
              <Check size={17} /> A clearer plan
            </span>
          </div>
        </div>
      </section>
      <section className="section container" id="how-it-works">
        <div className="section-heading">
          <div>
            <span className="eyebrow">THE JOURNEY TO YOUR HOME</span>
            <h2>Six steps. Endless possibilities.</h2>
          </div>
          <p>
            Big ideas, broken into small steps.
            <br />
            We'll help you see the bigger picture.
          </p>
        </div>
        <div className="steps-grid">
          {steps.map((step, i) => (
            <article className="step-card" key={step.title}>
              <div className="step-card-top">
                <step.icon size={23} strokeWidth={1.4} />
                <span>0{i + 1}</span>
              </div>
              <h3>{step.short}</h3>
              <p>{step.description}</p>
              {i < 5 && <ArrowRight className="step-connector" size={15} />}
            </article>
          ))}
        </div>
        <div className="section-footnote">
          <span className="status-dot" /> One connected journey, from a blank plot to your personal
          plan.
        </div>
      </section>
      <section className="feature-section" id="features">
        <div className="container feature-layout">
          <div>
            <span className="eyebrow">LESS GUESSWORK. MORE POSSIBILITY.</span>
            <h2>
              All the little details.
              <br />
              One big vision.
            </h2>
            <p className="section-description">
              A thoughtful space to explore, experiment, and bring your idea of home into focus.
            </p>
            <Link to="/design" className="text-link">
              Find your starting point <ArrowRight size={17} />
            </Link>
          </div>
          <div className="feature-grid">
            {[
              {
                icon: LayoutIcon,
                title: "Space that makes sense",
                text: "Explore layouts designed around everyday life, not just square footage.",
              },
              {
                icon: Layers3,
                title: "See the bigger picture",
                text: "Go beyond a floor plan and imagine how your whole home comes together.",
              },
              {
                icon: Sparkles,
                title: "Unmistakably yours",
                text: "Discover interior styles and colour palettes that reflect your personality.",
              },
              {
                icon: Ruler,
                title: "Clarity at every step",
                text: "Keep your ideas, choices, and future budget together in one place.",
              },
            ].map((f) => (
              <article className="feature-card" key={f.title}>
                <f.icon size={25} strokeWidth={1.4} />
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="section container" id="gallery">
        <div className="section-heading">
          <div>
            <span className="eyebrow">A LITTLE INSPIRATION</span>
            <h2>Different dreams. Beautiful homes.</h2>
          </div>
          <span className="gallery-caption">Imagine what yours could be.</span>
        </div>
        <div className="gallery-grid">
          {samples.map((s, i) => (
            <button
              className="gallery-card"
              key={s.title}
              onClick={() => setSample(i)}
              aria-label={`Preview ${s.title}`}
            >
              <div className="gallery-image">
                <img src={s.image} alt={s.alt} width={1536} height={1024} loading="lazy" />
                <span className="gallery-open">
                  <SquareArrowOutUpRight size={17} />
                </span>
                <span className="sample-badge">SAMPLE DESIGN</span>
              </div>
              <span className="gallery-category">{s.category}</span>
              <h3>{s.title}</h3>
              <p>{s.details}</p>
            </button>
          ))}
        </div>
      </section>
      <section className="faq-section container" id="faq">
        <div>
          <span className="eyebrow">A FEW THINGS YOU MIGHT BE WONDERING</span>
          <h2>Let's clear things up.</h2>
          <p>Every great plan starts with a question.</p>
        </div>
        <div className="faq-list">
          {faqs.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="container">
        <div className="closing-cta drafting-grid">
          <div>
            <span className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</span>
            <h2>Make room for your dream.</h2>
            <p>You bring the imagination. We'll give it a place to begin.</p>
          </div>
          <Link to="/design" className="button">
            Let's design your home <ArrowUpRight size={19} />
          </Link>
        </div>
      </section>
      <Footer />
      <Dialog open={tour} onOpenChange={setTour}>
        <DialogContent className="planner-dialog">
          <DialogTitle>Your home, one step at a time</DialogTitle>
          <DialogDescription>
            This is a first-stage interface preview. Explore the journey below; design generation
            will be added later.
          </DialogDescription>
          <div className="tour-steps">
            {steps.map((s, i) => (
              <div key={s.title}>
                <span>0{i + 1}</span>
                <s.icon size={20} />
                <div>
                  <strong>{s.title}</strong>
                  <p>{s.description}</p>
                </div>
              </div>
            ))}
          </div>
          <Link to="/design" className="button" onClick={() => setTour(false)}>
            Explore the design studio <ArrowRight size={17} />
          </Link>
        </DialogContent>
      </Dialog>
      <Dialog open={selected !== undefined} onOpenChange={(v) => !v && setSample(null)}>
        <DialogContent className="planner-dialog sample-dialog">
          <DialogTitle>{selected?.title ?? "Sample design"}</DialogTitle>
          <DialogDescription>
            Static inspiration only — this is not a generated or saved project.
          </DialogDescription>
          {selected && (
            <>
              <img src={selected.image} alt={selected.alt} width={1536} height={1024} />
              <p>{selected.details}</p>
              <Link to="/design" className="button" onClick={() => setSample(null)}>
                Start your own design <ArrowUpRight size={16} />
              </Link>
            </>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
function HouseIcon() {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="m3 11 9-8 9 8v10H3V11Z" />
      <path d="M9 21v-8h6v8" />
    </svg>
  );
}
function LayoutIcon() {
  return <MousePointer2 size={25} strokeWidth={1.4} />;
}
