import { Frown } from "pixelarticons/react";

import { ErrorPage } from "../components/ui/ErrorPage";
import { Logo } from "../components/ui/Logo";

export default function NotFoundPage() {
  return (
    <ErrorPage.Root>
      <ErrorPage.Logo>
        <Logo />
      </ErrorPage.Logo>
      <ErrorPage.Body>
        <ErrorPage.Heading>
          404 <Frown aria-hidden="true" />
        </ErrorPage.Heading>
      </ErrorPage.Body>
    </ErrorPage.Root>
  );
}

export const getConfig = () => ({ render: "static" as const });
