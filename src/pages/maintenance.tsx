import { Maintenance } from "../components/ui/Maintenance";

export const getConfig = () => ({ render: "dynamic" as const });

export default function MaintenancePage() {
  return <Maintenance />;
}
