import { messages } from "../../lib/i18n/messages";
import { getLocale } from "../../lib/i18n/request";
import {
  PrivacyPolicy as PrivacyPolicyView,
  privacyPolicyCopy,
} from "../ui/PrivacyPolicy";

export const PrivacyPolicy = () => (
  <PrivacyPolicyView
    copy={privacyPolicyCopy({ ...messages.en, ...messages[getLocale()] })}
  />
);
