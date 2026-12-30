import { existsSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import films from "@/lib/exercise-films.json";
import { filmOf, isFilmId } from "@/lib/exercise-films";
import { GYM_EXERCISE_GROUPS, HOME_EXERCISE_GROUPS } from "@/lib/exercise-library";
import { filmLink } from "@/lib/services/film-media.service";
import { buildContentSecurityPolicy } from "@/lib/security/csp";
import { signedUrl } from "@/lib/storage/signed-url";

const keys = [...HOME_EXERCISE_GROUPS, ...GYM_EXERCISE_GROUPS].flatMap(({ exercises }) => exercises.map(({ key }) => key));

function setBucket() {
  vi.stubEnv("FILMS_BUCKET_ENDPOINT", "https://t3.storageapi.dev");
  vi.stubEnv("FILMS_BUCKET_NAME", "films-test");
  vi.stubEnv("FILMS_BUCKET_ACCESS_KEY_ID", "id");
  vi.stubEnv("FILMS_BUCKET_SECRET_ACCESS_KEY", "secret");
}

afterEach(() => vi.unstubAllEnvs());

describe("long films of the exercises", () => {
  it("has a film with an opening picture for every exercise of the library, and for no other", () => {
    expect(new Set(keys.map((key) => key.replace("library.ex.", "")))).toEqual(new Set(Object.keys(films)));
    for (const id of Object.values(films)) expect(existsSync(`public/films/${id}.webp`), id).toBe(true);
  });

  it("shows them only when they are switched on, with the words of the reader in every language", () => {
    expect(filmOf("library.ex.gym.bench_press", "tr")).toBeNull();
    vi.stubEnv("NEXT_PUBLIC_EXERCISE_FILMS", "1");
    const poster = "/films/bench.webp";
    expect(filmOf("library.ex.gym.bench_press", "tr")).toEqual({ video: "/api/media/film/bench", poster, words: null });
    expect(filmOf("library.ex.gym.bench_press", "en")).toEqual({ video: "/api/media/film/bench-clean", poster, words: "bench" });
    expect(filmOf("gym.bench_press", "tr")).not.toBeNull();
    expect(filmOf("gym.nothing", "tr")).toBeNull();
  });

  it("knows only its own films", () => {
    expect(isFilmId("bench")).toBe(true);
    expect(isFilmId("bench-clean")).toBe(true);
    expect(isFilmId("-clean")).toBe(false);
    expect(isFilmId("bench-clean-clean")).toBe(false);
    expect(isFilmId("../secret")).toBe(false);
  });
});

describe("links to the bucket", () => {
  it("signs like the example in the AWS documentation", () => {
    // docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html
    const url = signedUrl({
      origin: "https://examplebucket.s3.amazonaws.com",
      key: "test.txt",
      region: "us-east-1",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      expiresInSeconds: 86400,
      now: new Date("2013-05-24T00:00:00Z"),
    });
    expect(url).toContain("X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
  });

  it("gives no link without a bucket", () => {
    expect(filmLink("bench")).toBeNull();
  });

  it("points at the film in the bucket and never holds the secret", () => {
    setBucket();
    const link = filmLink("bench")!;
    expect(link).toMatch(/^https:\/\/films-test\.t3\.storageapi\.dev\/films\/bench\.mp4\?/);
    expect(link).not.toContain("secret");
    expect(filmLink("bench-clean")).toContain("/films/bench-clean.mp4?");
  });

  it("lets the page play from the bucket only when there is one", () => {
    expect(buildContentSecurityPolicy("n")).toContain("media-src 'self' blob:;");
    setBucket();
    expect(buildContentSecurityPolicy("n")).toContain("media-src 'self' blob: https://films-test.t3.storageapi.dev;");
  });
});
