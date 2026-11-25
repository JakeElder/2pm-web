import { messages } from "../../lib/i18n/messages";
import { getLocale } from "../../lib/i18n/request";
import { Hero as HeroView, heroCopy } from "../ui/Hero";

export const Hero = () => (
  <HeroView copy={heroCopy({ ...messages.en, ...messages[getLocale()] })} />
);
