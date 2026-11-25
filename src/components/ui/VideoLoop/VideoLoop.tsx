import css from "./VideoLoop.module.css";

export const VideoLoop = ({
  src,
  quote,
  attribution,
}: {
  src: string;
  quote: string;
  attribution?: string;
}) => (
  <div className={css["root"]}>
    <video
      className={css["video"]}
      src={src}
      autoPlay
      muted
      loop
      playsInline
      disablePictureInPicture
      preload="auto"
      tabIndex={-1}
      aria-hidden="true"
    />
    <blockquote className={css["quote"]}>
      <p>{quote}</p>
      {attribution ? (
        <cite className={css["attribution"]}>{attribution}</cite>
      ) : null}
    </blockquote>
  </div>
);
