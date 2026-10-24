import { EmailForm } from "../components/EmailForm";

// must stay dynamic: static (SSG) pages are served as assets before
// src/middleware runs, bypassing session ensure
export const getConfig = () => ({ render: "dynamic" as const });

export default function HomePage() {
  return <EmailForm />;
}
