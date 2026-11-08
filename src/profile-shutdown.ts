const exitForProfile = () => process.exit(0);

process.once("SIGTERM", exitForProfile);
process.once("SIGINT", exitForProfile);
