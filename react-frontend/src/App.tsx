import { Box, Container } from "@mui/material";
import { Routes, Route, useLocation } from "react-router-dom";
import Home from "./pages/Home";
import { Helmet, HelmetProvider } from "react-helmet-async";
import Navbar from "./components/navbar";
import logo from "./images/Spotify_icon.svg";
import TopTracks from "./pages/TopTracks";
import TopArtists from "./pages/TopArtists";
import { useEffect, useState } from "react";
import type { User } from "./types";
import Profile from "./pages/Profile";
import Search from "./pages/Search";
import { ArtistPage } from "./pages/ArtistPage";
import { AlbumPage } from "./pages/AlbumPage";
import { TrackPage } from "./pages/TrackPage";
import { api } from "./spofity";
import RequireLogin from "./components/RequireLogin";

function App() {
  // @ts-ignore
  const loc = useLocation().pathname.replace(/^\/+/, "") || "Home";
  const titleString = loc.charAt(0).toUpperCase() + loc.slice(1) + " Page";
  const [userProfile, setUserProfile] = useState<User | null>(() => {
    const stored = localStorage.getItem("userProfile");
    return stored ? JSON.parse(stored) : null;
  });

  const [loggedIn, setLoggedIn] = useState<boolean>(
    !!localStorage.getItem("spotify_refresh_token")
  );

  useEffect(() => {
    const onLogout = () => {
      setLoggedIn(false);
      setUserProfile(null);
    };
    window.addEventListener("spotify-logout", onLogout);

    if (localStorage.getItem("spotify_refresh_token")) {
      api("/user-profile")
        .then((res) => (res.ok ? res.json() : null))
        .then(setUserProfile);
    }
    return () => window.removeEventListener("spotify-logout", onLogout);
  }, []);

  return (
    <HelmetProvider>
      <Helmet>
        <title>{titleString}</title>
        <link rel="icon" href={logo} />
      </Helmet>
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          minHeight: "100vh",
          width: "100%",
          overflow: "hidden",
        }}
      >
        <Navbar
          userProfile={userProfile}
          loggedIn={loggedIn}
          setLoggedIn={setLoggedIn}
          setUserProfile={setUserProfile}
        />
        <Container
          sx={{
            mt: 5,
            flex: "1 0 auto", // This makes the container take up available space
            mb: 4, // Add some margin before the footer
          }}
        >
          <Routes>
            <Route path="/" element={<Home />} />
            <Route
              path="/top-tracks"
              element={
                <RequireLogin loggedIn={loggedIn}>
                  <TopTracks />
                </RequireLogin>
              }
            />
            <Route
              path="/top-artists"
              element={
                <RequireLogin loggedIn={loggedIn}>
                  <TopArtists />
                </RequireLogin>
              }
            />
            <Route
              path="/search"
              element={
                <RequireLogin loggedIn={loggedIn}>
                  <Search />
                </RequireLogin>
              }
            />
            <Route
              path="/artist/:id"
              element={
                <RequireLogin loggedIn={loggedIn}>
                  <ArtistPage />
                </RequireLogin>
              }
            />
            <Route
              path="/album/:id"
              element={
                <RequireLogin loggedIn={loggedIn}>
                  <AlbumPage />
                </RequireLogin>
              }
            />
            <Route
              path="/track/:id"
              element={
                <RequireLogin loggedIn={loggedIn}>
                  <TrackPage />
                </RequireLogin>
              }
            />
            <Route
              path="/profile"
              element={
                <Profile
                  userProfile={userProfile}
                  setUserProfile={setUserProfile}
                  loggedIn={loggedIn}
                  setLoggedIn={setLoggedIn}
                />
              }
            />
          </Routes>
        </Container>
      </Box>
    </HelmetProvider>
  );
}

export default App;
