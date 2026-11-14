import React from "react";

import css from "./ErrorPage.module.css";

/*
 * Root
 */

type RootProps = {
  children: React.ReactNode;
};

export const Root = ({ children }: RootProps) => {
  return (
    <main className={css["root"]} data-testid="error-page">
      <div className={css["content"]}>{children}</div>
    </main>
  );
};

/*
 * Logo
 */

type LogoProps = {
  children: React.ReactNode;
};

export const Logo = ({ children }: LogoProps) => {
  return <div className={css["logo"]}>{children}</div>;
};

/*
 * Body
 */

type BodyProps = {
  children: React.ReactNode;
};

export const Body = ({ children }: BodyProps) => {
  return <div className={css["body"]}>{children}</div>;
};

/*
 * Heading
 */

type HeadingProps = {
  children: React.ReactNode;
};

export const Heading = ({ children }: HeadingProps) => {
  return <p className={css["heading"]}>{children}</p>;
};

/*
 * SubHeading
 */

type SubHeadingProps = {
  children: React.ReactNode;
};

export const SubHeading = ({ children }: SubHeadingProps) => {
  return <p className={css["sub-heading"]}>{children}</p>;
};

/*
 * Stack
 */

type StackProps = {
  children: React.ReactNode;
};

export const Stack = ({ children }: StackProps) => {
  return <pre className={css["stack"]}>{children}</pre>;
};
