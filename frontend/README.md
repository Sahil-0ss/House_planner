# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS

## House Planner interface preview

This stage contains the landing page (`/`) and six-step design studio (`/design`). Step 1 calculates plot and buildable areas from editable dimensions and setbacks. Step 2 generates seeded, unique floor plans with room counters, 2D drawings, an interactive Three.js model, and a selected-plan summary. Changing the plot, setbacks, or room counts clears generated plans. Later steps remain static previews; accounts, permanent saves, interiors, colours, animation, budget calculations, and PDF export are later stages.

### Run locally

```sh
bun install
bun run dev
```

Open the local address printed in the terminal. For the automated tests, run `bun run test -- --maxWorkers=2`.

### Structure

- `src/routes/index.tsx`: landing page and inspiration previews.
- `src/routes/design.tsx`: wizard navigation and step screens.
- `src/engine/layout.ts`: seeded layout generation, plan validation, setbacks, doors, and windows.
- `src/engine/layout.test.ts`: coverage, overlap, minimum-size, reachability, and repeatability tests.
- `src/store/planner.ts`: shared plot, requirements, plans, selection, and wizard state.
- `src/components/house-planner/`: shared UI, plot editor, 2D plans, 3D model, and summary.
- `src/styles.css`: semantic theme tokens and adaptive layouts.
- `src/assets/`: CDN pointers for generated sample imagery.
