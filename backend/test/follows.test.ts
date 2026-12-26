import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";

let app: Awaited<ReturnType<typeof buildApp>>;
const h = (t: string) => ({ authorization: `Bearer ${t}` });
const register = async (email: string, displayName: string) => {
  const r = (await app.inject({ method: "POST", url: "/auth/register", payload: { email, password: "password123", displayName } })).json();
  return { token: r.token as string, id: r.user.id as string };
};

beforeAll(async () => {
  app = await buildApp();
});

describe("POST/DELETE /users/:id/follow", () => {
  it("follows and unfollows another user, updating counts on both sides", async () => {
    const alice = await register("follow-alice@example.com", "Alice");
    const bob = await register("follow-bob@example.com", "Bob");

    const follow = await app.inject({ method: "POST", url: `/users/${bob.id}/follow`, headers: h(alice.token) });
    expect(follow.statusCode).toBe(204);

    const bobProfile = (await app.inject({ url: `/users/${bob.id}`, headers: h(alice.token) })).json();
    expect(bobProfile.followerCount).toBe(1);
    expect(bobProfile.isFollowing).toBe(true);

    const aliceProfile = (await app.inject({ url: `/users/${alice.id}`, headers: h(bob.token) })).json();
    expect(aliceProfile.followingCount).toBe(1);

    const unfollow = await app.inject({ method: "DELETE", url: `/users/${bob.id}/follow`, headers: h(alice.token) });
    expect(unfollow.statusCode).toBe(204);
    expect((await app.inject({ url: `/users/${bob.id}`, headers: h(alice.token) })).json().followerCount).toBe(0);
  });

  it("is idempotent: following twice or unfollowing when not following doesn't error", async () => {
    const alice = await register("follow-carol@example.com", "Carol");
    const bob = await register("follow-dave@example.com", "Dave");
    await app.inject({ method: "POST", url: `/users/${bob.id}/follow`, headers: h(alice.token) });
    const again = await app.inject({ method: "POST", url: `/users/${bob.id}/follow`, headers: h(alice.token) });
    expect(again.statusCode).toBe(204);
    expect((await app.inject({ url: `/users/${bob.id}`, headers: h(alice.token) })).json().followerCount).toBe(1);

    const unfollowTwice1 = await app.inject({ method: "DELETE", url: `/users/${bob.id}/follow`, headers: h(alice.token) });
    const unfollowTwice2 = await app.inject({ method: "DELETE", url: `/users/${bob.id}/follow`, headers: h(alice.token) });
    expect(unfollowTwice1.statusCode).toBe(204);
    expect(unfollowTwice2.statusCode).toBe(204);
  });

  it("rejects following yourself, and 404s for a nonexistent user", async () => {
    const alice = await register("follow-erin@example.com", "Erin");
    expect((await app.inject({ method: "POST", url: `/users/${alice.id}/follow`, headers: h(alice.token) })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/users/does-not-exist/follow", headers: h(alice.token) })).statusCode).toBe(404);
  });

  it("requires authentication", async () => {
    const alice = await register("follow-frank@example.com", "Frank");
    expect((await app.inject({ method: "POST", url: `/users/${alice.id}/follow` })).statusCode).toBe(401);
  });
});
