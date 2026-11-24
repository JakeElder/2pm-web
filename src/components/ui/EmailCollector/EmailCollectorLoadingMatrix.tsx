import css from "./EmailCollector.module.css";

const DOT_COUNT = 7;
const DOT_STAGGER_MS = 120;

// Pure CSS so the animation runs in the SSR fallback, before hydration.
export const LoadingMatrix = () => (
  <span className={css["loading-track"]} aria-hidden="true">
    {Array.from({ length: DOT_COUNT }, (_, index) => (
      <span
        key={index}
        className={css["loading-dot"]}
        style={{ animationDelay: `${index * DOT_STAGGER_MS}ms` }}
      />
    ))}
  </span>
);
