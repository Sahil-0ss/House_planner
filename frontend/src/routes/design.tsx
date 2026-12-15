import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { steps } from "@/components/house-planner/shared";
import { PlotStep } from "@/components/house-planner/PlotStep";
import { RoomsStep } from "@/components/house-planner/RoomsStep";
import { StudioSummary } from "@/components/house-planner/StudioSummary";
import { usePlannerStore } from "@/store/planner";
import cutaway from "@/assets/home-cutaway.asset.json";

export const Route = createFileRoute("/design")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Design Studio — House Planner" },
      {
        name: "description",
        content:
          "Set your plot, generate connected floor plans, and explore working 2D and 3D blueprints in House Planner.",
      },
      { property: "og:title", content: "Design Studio — House Planner" },
      {
        property: "og:description",
        content: "From plot boundaries to repeatable, fully connected floor plans.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DesignStudio,
});

const intro = [
  "Start with the space you have. Set real dimensions and setbacks to find your buildable area.",
  "Choose the rooms you need, then generate repeatable layouts with connected rooms, doors, and windows.",
  "A house becomes a home in the details. Find an interior that feels like you.",
  "Set the mood for your home with a palette that brings everything together.",
  "Imagine moving through your home. Your future walkthrough will live here.",
  "Bring your vision into focus with a clear budget and a plan to take with you.",
];

function DesignStudio() {
  const active = usePlannerStore((state) => state.activeStep);
  const setActive = usePlannerStore((state) => state.setActiveStep);
  const current = steps[active] ?? steps[0]!;
  return (
    <main className="studio">
      <div className="container">
        <div className="studio-heading">
          <div>
            <Link to="/" className="back-link">
              <ArrowLeft size={15} /> Back to home
            </Link>
            <h1>Your home, taking shape.</h1>
            <p>A little space. A little imagination. A plan that's yours.</p>
          </div>
          <span className="preview-pill">
            <span className="status-dot" /> STEPS 1–2 · WORKING PLANNER
          </span>
        </div>
        <nav className="wizard-progress" aria-label="Design steps">
          {steps.map((step, index) => (
            <button
              key={step.title}
              className={`progress-step ${active === index ? "current" : ""} ${active > index ? "complete" : ""}`}
              aria-current={index === active ? "step" : undefined}
              onClick={() => setActive(index)}
            >
              <span className="progress-circle">
                {active > index ? <Check size={17} /> : `0${index + 1}`}
              </span>
              <span>{step.title}</span>
            </button>
          ))}
        </nav>
        <div className="studio-layout">
          <section className="wizard-main">
            <div className="wizard-title">
              <span className="eyebrow">STEP 0{active + 1} OF 06</span>
              <h2>{active === 0 ? "Let's start with your plot." : current.title}</h2>
              <p>{intro[active]}</p>
            </div>
            {active === 0 ? (
              <PlotStep />
            ) : active === 1 ? (
              <RoomsStep />
            ) : (
              <div className="stage-preview">
                <div className="stage-illustration drafting-grid">
                  <img
                    src={cutaway.url}
                    alt="Static home concept preview"
                    width={1472}
                    height={1104}
                  />
                  <span className="preview-pill">STATIC CONCEPT PREVIEW</span>
                </div>
                <div className="stage-placeholder">
                  <current.icon size={28} strokeWidth={1.4} />
                  <div>
                    <h3>{current.title}, thoughtfully designed.</h3>
                    <p>
                      This step's detailed interface is coming in a later stage. Your plot and
                      chosen blueprint will be ready for it.
                    </p>
                  </div>
                </div>
              </div>
            )}
            <div className="wizard-bottom">
              <button
                className="button button-outline"
                onClick={() => setActive(Math.max(0, active - 1))}
                disabled={active === 0}
              >
                <ArrowLeft size={16} /> Back
              </button>
              <span>STEP {active + 1} / 6</span>
              <button
                className="button"
                onClick={() => setActive(Math.min(5, active + 1))}
                disabled={active === 5}
              >
                {active === 5 ? "End of preview" : "Next step"}
                <ArrowRight size={17} />
              </button>
            </div>
          </section>
          <StudioSummary />
        </div>
        <p className="studio-footer">A home isn't built in a day. Neither is a great plan.</p>
      </div>
    </main>
  );
}
