import css from "./RxClaim.module.css";

const CLAIM_SKELETON = `{
  "script": null,
  "proof": null,
  "addr": null,
  "sig": null
}`;

const formatClaim = (claim: unknown) =>
  JSON.stringify(claim, null, 2)?.replace(
    /("proof": )\[\n([\s\S]*?)\n\s*\]/,
    (_match, prefix: string, proofs: string) =>
      `${prefix}[${proofs
        .split("\n")
        .map((line) => line.trim())
        .join(" ")}]`,
  );

export const RxClaimView = ({ claim }: { claim?: unknown }) => {
  const text =
    claim === undefined ? CLAIM_SKELETON : (formatClaim(claim) ?? "");

  return (
    <section className={css["root"]} aria-busy={claim === undefined}>
      <pre
        className={css["claim"]}
        aria-hidden={claim === undefined || undefined}
        data-testid="rx-claim"
      >
        {text}
      </pre>
    </section>
  );
};
