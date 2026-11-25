"use client";

import { Frown } from "pixelarticons/react";
import { Component, type ErrorInfo, type ReactNode } from "react";

import { ErrorPage } from "../ui/ErrorPage";
import { Logo } from "../ui/Logo";

const ErrorContent = ({
  heading,
  subheading,
}: Pick<GlobalErrorBoundaryProps, "heading" | "subheading">) => (
  <>
    <ErrorPage.Heading>
      {heading} <Frown aria-hidden="true" />
    </ErrorPage.Heading>
    <ErrorPage.SubHeading>{subheading}</ErrorPage.SubHeading>
  </>
);

type GlobalErrorBoundaryProps = {
  children: ReactNode;
  heading: string;
  subheading: string;
};

type GlobalErrorBoundaryState = {
  error?: unknown;
  failed: boolean;
};

const DevError = ({ error }: { error: unknown }) => {
  return (
    <ErrorPage.Root>
      <ErrorPage.Logo>
        <Logo />
      </ErrorPage.Logo>
      <ErrorPage.Body>
        <ErrorPage.Stack>
          {error instanceof Error
            ? (error.stack ?? error.message)
            : String(error)}
        </ErrorPage.Stack>
      </ErrorPage.Body>
    </ErrorPage.Root>
  );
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
      if (process.env.NODE_ENV === "development") {
        return <DevError error={this.state.error} />;
      }
      return (
        <ErrorPage.Root>
          <ErrorPage.Logo>
            <Logo />
          </ErrorPage.Logo>
          <ErrorPage.Body>
            <ErrorContent
              heading={this.props.heading}
              subheading={this.props.subheading}
            />
          </ErrorPage.Body>
        </ErrorPage.Root>
      );
    }

    return this.props.children;
  }
}
