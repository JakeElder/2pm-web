import background from "../../../assets/body-background.mp4?url";
import css from "./BodyBackground.module.css";

export const BodyBackground = () => (
  <div className={css["root"]} aria-hidden="true">
    <video
      className={css["video"]}
      src={background}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      tabIndex={-1}
    />
  </div>
);
