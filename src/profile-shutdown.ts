const exitForProfile = (reason: string) => {
  console.log(JSON.stringify({ event: "cpu_profile.shutdown", reason }));
  process.exit(0);
};
const profileSeconds = Number(process.env.BUN_CPU_PROFILE_SECONDS);

if (Number.isInteger(profileSeconds) && profileSeconds > 0) {
  console.log(
    JSON.stringify({ event: "cpu_profile.shutdown_scheduled", profileSeconds }),
  );
  setTimeout(() => exitForProfile("timer"), profileSeconds * 1000);
}

process.once("SIGTERM", () => exitForProfile("SIGTERM"));
process.once("SIGINT", () => exitForProfile("SIGINT"));
