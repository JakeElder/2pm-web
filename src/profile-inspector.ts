import { Session } from "node:inspector";

const session = new Session();
const profileDir = process.env.BUN_CPU_PROFILE_DIR ?? "/tmp";
const profileName = process.env.BUN_CPU_PROFILE_NAME ?? "2pm-web.cpuprofile";
const profilePath = `${profileDir}/${profileName}`;
let started = false;
let stopping = false;

const stop = () => {
  if (!started || stopping) {
    return;
  }
  stopping = true;
  session.post("Profiler.stop", async (error, { profile }) => {
    if (error) {
      console.error(
        JSON.stringify({ event: "cpu_profile.failed", error: String(error) }),
      );
      session.disconnect();
      return;
    }
    await Bun.write(profilePath, JSON.stringify(profile));
    console.log(
      JSON.stringify({
        event: "cpu_profile.ready",
        profilePath,
        samples: profile.samples?.length ?? 0,
      }),
    );
    session.disconnect();
  });
};

session.connect();
session.post("Profiler.enable", (enableError) => {
  if (enableError) {
    console.error(
      JSON.stringify({
        event: "cpu_profile.failed",
        error: String(enableError),
      }),
    );
    return;
  }
  session.post("Profiler.start", (startError) => {
    if (startError) {
      console.error(
        JSON.stringify({
          event: "cpu_profile.failed",
          error: String(startError),
        }),
      );
      return;
    }
    started = true;
    console.log(JSON.stringify({ event: "cpu_profile.started" }));
  });
});

process.once("SIGINT", stop);
