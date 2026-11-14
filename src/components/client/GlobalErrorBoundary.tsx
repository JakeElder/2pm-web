"use client";

import { Frown } from "pixelarticons/react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { unstable_getErrorInfo } from "waku/minimal/client";

import { AppError, ErrorCode } from "../../lib/errors";
import { pageErrorCodeFromInfo } from "../../lib/page-error-code";
import { ErrorPage } from "../ui/ErrorPage";
import { Logo } from "../ui/Logo";

const ErrorContent = ({ code }: { code?: ErrorCode }) => {
  const { t } = useTranslation();
  switch (code) {
    default:
      return (
        <>
          <ErrorPage.Heading>
            {t("error-page.heading.server-overloaded")}{" "}
            <Frown aria-hidden="true" />
          </ErrorPage.Heading>
          <ErrorPage.SubHeading>
            {t("error-page.subheading.try-again-soon")}
          </ErrorPage.SubHeading>
        </>
      );
  }
};

type GlobalErrorBoundaryProps = {
  children: ReactNode;
};

type GlobalErrorBoundaryState = {
  error?: unknown;
  failed: boolean;
};

export class GlobalErrorBoundary extends Component<
  GlobalErrorBoundaryProps,
  GlobalErrorBoundaryState
> {
  state: GlobalErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(error: unknown): GlobalErrorBoundaryState {
    return { error, failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("2pm-web render error", error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      const code =
        this.state.error instanceof AppError
          ? this.state.error.code
          : pageErrorCodeFromInfo(unstable_getErrorInfo(this.state.error));
      return (
        <ErrorPage.Root>
          <ErrorPage.Logo>
            <Logo />
          </ErrorPage.Logo>
          <ErrorPage.Body>
            <ErrorContent code={code} />
          </ErrorPage.Body>
        </ErrorPage.Root>
      );
    }

    return this.props.children;
  }
}
