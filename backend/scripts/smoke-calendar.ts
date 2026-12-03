import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";

// Run against a disposable database initialized with prisma migrate deploy.
process.env.NODE_ENV = "test";
process.env.HOST = "127.0.0.1";
process.env.PORT = "0";

async function main() {
  const { fastify, prisma } = await import("../src/server.js");

  try {
    if (!fastify.server.listening) {
      await once(fastify.server, "listening");
    }
    const address = fastify.server.address();
    assert(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    async function request(
      path: string,
      expectedStatus: number,
      body?: object,
      token?: string
    ) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: body ? "POST" : "GET",
        headers: {
          ...(body && { "content-type": "application/json" }),
          ...(token && { authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });
      const payload = await response.json();
      assert.equal(response.status, expectedStatus, `${path} returned ${response.status}`);
      return payload;
    }

    const account = await request("/api/users/register", 200, {
      username: `smoke-${randomUUID().slice(0, 12)}`,
      password: randomUUID(),
    });
    const token = account.data.token;
    const room = await request("/api/rooms", 201, { name: "Calendar smoke test" }, token);

    const title = "Calendar migration smoke test";
    const created = await request(
      "/api/calendar/events",
      200,
      {
        roomId: room.data.id,
        title,
        startTime: new Date(Date.now() + 3_600_000).toISOString(),
        endTime: new Date(Date.now() + 7_200_000).toISOString(),
      },
      token
    );
    assert.equal(created.success, true);
    assert.equal(typeof created.eventId, "string");

    const listed = await request("/api/calendar/events", 200, undefined, token);
    assert(listed.events.some((event: { id: string; title: string }) =>
      event.id === created.eventId && event.title === title
    ));
  } finally {
    await fastify.close();
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
