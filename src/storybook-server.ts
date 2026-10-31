import { resolve, sep } from "node:path";

const root = resolve(import.meta.dir, "../storybook-static");

export const server = Bun.serve({
  hostname: "0.0.0.0",
  port: Number(Bun.env.STORYBOOK_PORT ?? 4000),
  fetch: async (request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    const pathname = decodeURIComponent(new URL(request.url).pathname);
    const filePath = resolve(
      root,
      `.${pathname === "/" ? "/index.html" : pathname}`,
    );

    if (!filePath.startsWith(`${root}${sep}`)) {
      return new Response("Not Found", { status: 404 });
    }

    const file = Bun.file(filePath);
    if (!(await file.exists())) {
      return new Response("Not Found", { status: 404 });
    }

    return new Response(file);
  },
});

console.log(`Storybook listening on port ${server.port}`);
