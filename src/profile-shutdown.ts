const exitForProfile = () => process.exit(0);
const profileSeconds = Number(process.env.BUN_CPU_PROFILE_SECONDS);

if (Number.isInteger(profileSeconds) && profileSeconds > 0) {
  setTimeout(exitForProfile, profileSeconds * 1000);
}

process.once("SIGTERM", exitForProfile);
process.once("SIGINT", exitForProfile);
