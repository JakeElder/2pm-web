"use client";

import type { SubmitEvent } from "react";

import { Body, Heading, Root } from "./EmailCollector";
import { EmailForm } from "./EmailCollectorEmail";
import type { FieldProps } from "./types";

const loadingEmailField: FieldProps = {
  name: "email",
  value: "",
  onChange: () => {},
  onBlur: () => {},
  ref: null,
};

const preventSubmit = (event: SubmitEvent<HTMLFormElement>) => {
  event.preventDefault();
};

export const Loading = ({ showMessage = true }: { showMessage?: boolean }) => {
  return (
    <Root>
      <Heading loading showMessage={showMessage} />
      <Body state="idle" verificationState="idle">
        <EmailForm
          state="idle"
          field={loadingEmailField}
          verified={false}
          onSubmit={preventSubmit}
          onErrorClose={() => {}}
          disabled
          loading
        />
      </Body>
    </Root>
  );
};
