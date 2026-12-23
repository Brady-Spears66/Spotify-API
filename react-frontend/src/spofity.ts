/* eslint-disable @typescript-eslint/no-explicit-any */
const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string;
const API = "https://api.spotify.com/v1";
const redirectUri = () => `${window.location.origin}/`;

// ---------- Auth (PKCE) ----------
export function logout() {
  [
    "spotify_access_token",
    "spotify_refresh_token",
    "spotify_token_expires",
    "userProfile",
  ].forEach((k) => localStorage.removeItem(k));
  window.dispatchEvent(new Event("spotify-logout"));
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const randomString = () =>
  base64Url(crypto.getRandomValues(new Uint8Array(64)));

export async function login() {
  const verifier = randomString();
  const state = randomString();
  sessionStorage.setItem("verifier", verifier);
  sessionStorage.setItem("state", state);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri(),
    scope: "user-read-private user-top-read",
    show_dialog: "true",
    state,
    code_challenge_method: "S256",
    code_challenge: base64Url(new Uint8Array(hash)),
  });
  window.location.href = `https://accounts.spotify.com/authorize?${params}`;
}

async function requestTokens(body: Record<string, string>) {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
  });
  if (!res.ok) {
    if (res.status === 400) logout();
    throw new Error("Spotify sign-in failed. Please log in again.");
  }
  const data = await res.json();
  localStorage.setItem("spotify_access_token", data.access_token);
  if (data.refresh_token)
    localStorage.setItem("spotify_refresh_token", data.refresh_token);
  localStorage.setItem(
    "spotify_token_expires",
    String(Date.now() + data.expires_in * 1000)
  );
}

export async function completeLogin() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (!code && !params.get("error")) return;
  window.history.replaceState({}, "", window.location.pathname);
  if (!code || params.get("state") !== sessionStorage.getItem("state")) {
    throw new Error("Login was cancelled or could not be verified.");
  }
  await requestTokens({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(),
    code_verifier: sessionStorage.getItem("verifier")!,
  });
}

const getAccessToken = (): Promise<string> =>
  navigator.locks.request("spotify-refresh", async () => {
    const refresh = localStorage.getItem("spotify_refresh_token");
    if (!refresh) throw new Error("Please log in first.");

    const expires = Number(localStorage.getItem("spotify_token_expires"));
    if (
      !localStorage.getItem("spotify_access_token") ||
      Date.now() > expires - 60_000
    ) {
      await requestTokens({
        grant_type: "refresh_token",
        refresh_token: refresh,
      });
    }
    return localStorage.getItem("spotify_access_token")!;
  });

export async function spotifyGet(path: string): Promise<any> {
  const res = await fetch(API + path, {
    headers: { Authorization: `Bearer ${await getAccessToken()}` },
  });
  if (!res.ok) throw new Error(`Spotify request failed (${res.status}).`);
  return res.json();
}

// ---------- Shape Spotify data like your types ----------
const img = (x: any): string => x?.images?.[0]?.url ?? "";

const toArtist = (a: any) => ({
  id: a.id,
  name: a.name,
  genres: a.genres ?? [],
  image: img(a),
});

const toAlbum = (a: any) => ({
  id: a.id,
  name: a.name,
  image: img(a),
  artists: a.artists.map(toArtist),
  tracks: [] as any[],
  release_date: a.release_date,
  total_tracks: a.total_tracks,
  album_type: a.album_type,
});

const toTrack = (t: any, album: any = t.album) => ({
  id: t.id,
  name: t.name,
  artists: t.artists.map(toArtist),
  album: toAlbum(album),
  albumImage: img(album),
  explicit: t.explicit,
  duration_ms: t.duration_ms,
  previewUrl: t.preview_url ?? undefined,
});

// ---------- The old Flask routes ----------
async function route(path: string): Promise<unknown> {
  const url = new URL(path, "http://app");
  const [, name, id] = url.pathname.split("/");
  const range = url.searchParams.get("time_range") ?? "medium_term";

  switch (name) {
    case "user-profile": {
      const me = await spotifyGet("/me");
      return { username: me.display_name ?? me.id, image: img(me) };
    }
    case "top-tracks": {
      const data = await spotifyGet(
        `/me/top/tracks?limit=50&time_range=${range}`
      );
      return data.items.map((t: any) => toTrack(t));
    }
    case "top-artists": {
      const data = await spotifyGet(
        `/me/top/artists?limit=50&time_range=${range}`
      );
      return data.items.map(toArtist);
    }
    case "track":
      return toTrack(await spotifyGet(`/tracks/${id}`));
    case "album": {
      const album = await spotifyGet(`/albums/${id}`);
      let { items, next } = album.tracks;
      while (next) {
        const page = await spotifyGet(next.replace(API, ""));
        items = items.concat(page.items);
        next = page.next;
      }
      return {
        ...toAlbum(album),
        tracks: items.map((t: any) => toTrack(t, album)),
      };
    }
    case "artist": {
      const artist = await spotifyGet(`/artists/${id}`);
      const q = encodeURIComponent(`artist:"${artist.name}"`);
      const found = await spotifyGet(`/search?q=${q}&type=track&limit=10`);
      const topTracks = found.tracks.items
        .filter((t: any) => t.artists.some((a: any) => a.id === id))
        .map((t: any) => toTrack(t));
      return { ...toArtist(artist), topTracks };
    }
    case "search": {
      const q = encodeURIComponent(url.searchParams.get("q") ?? "");
      const data = await spotifyGet(
        `/search?q=${q}&type=artist,album,track&limit=10`
      );
      return {
        artists: data.artists.items.map(toArtist),
        albums: data.albums.items.map(toAlbum),
        tracks: data.tracks.items.map((t: any) => toTrack(t)),
      };
    }
    default:
      throw new Error("Unknown route");
  }
}

export async function api(path: string): Promise<Response> {
  try {
    return new Response(JSON.stringify(await route(path)));
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400,
    });
  }
}
