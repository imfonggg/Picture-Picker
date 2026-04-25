import { useState, useEffect, useRef } from "react";
import ImgMediaCard from "./components/Card";
import AppBar from "./components/AppBar";
import Album from "./components/Album";
import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";

interface MediaItem {
  id: string;
  mediaFile: {
    baseUrl: string;
    filename: string;
  };
}

type AppState = "loading" | "login" | "ready" | "waiting" | "browsing" | "done" | "album";

export default function App() {
  const [appState, setAppState] = useState<AppState>("loading");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const loadItems = async (sessionId: string) => {
    const res = await fetch(`/api/picker/items/${sessionId}`, { credentials: "include" });
    const data = await res.json();
    setMediaItems(data.mediaItems || []);
    setCurrentIndex(0);
    setAppState("browsing");
  };

  const startPolling = (sessionId: string) => {
    setAppState("waiting");
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/picker/status/${sessionId}`, { credentials: "include" });
        const data = await res.json();
        if (data.mediaItemsSet) {
          stopPolling();
          await loadItems(sessionId);
        }
      } catch {
        stopPolling();
        setAppState("ready");
      }
    }, 2000);
  };

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("code");

    if (code) {
      fetch("/api/auth/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code }),
      }).then((r) => r.json()).then((d) => {
        if (d.success) {
          window.history.replaceState({}, "", "/");
          fetch("/api/auth/status", { credentials: "include" })
            .then((r) => r.json())
            .then((s) => setUserEmail(s.email));
          setAppState("ready");
        }
      });
      return;
    }

    fetch("/api/auth/status", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated) {
          setUserEmail(d.email);
          setAppState("ready");
        } else {
          setAppState("login");
        }
      });

    return stopPolling;
  }, []);

  const handleLogin = async () => {
    const res = await fetch("/api/auth/login", { credentials: "include" });
    const { authUrl } = await res.json();
    window.location.href = authUrl;
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    setUserEmail(null);
    setAppState("login");
    stopPolling();
  };

  const handlePickPhotos = async () => {
    const res = await fetch("/api/picker/create", { method: "POST", credentials: "include" });
    const data = await res.json();
    window.open(data.pickerUri, "_blank");
    startPolling(data.id);
  };

  const handleNext = () => {
    const next = currentIndex + 1;
    if (next >= mediaItems.length) {
      setAppState("done");
    } else {
      setCurrentIndex(next);
    }
  };

  const currentItem = mediaItems[currentIndex];

  return (
    <>
      <AppBar
        isAuthenticated={appState !== "loading" && appState !== "login"}
        userEmail={userEmail}
        onAlbumClick={() => setAppState("album")}
        onHomeClick={() => setAppState(appState !== "login" ? "ready" : "login")}
        onLogoutClick={handleLogout}
      />
      <Grid
        container
        direction="column"
        alignItems="center"
        justifyContent="center"
        sx={{ minHeight: "100vh", gap: 2 }}
      >
        {appState === "loading" && <CircularProgress />}

        {appState === "login" && (
          <Button variant="contained" size="large" onClick={handleLogin}>
            Login with Google
          </Button>
        )}

        {appState === "ready" && (
          <Button variant="contained" size="large" onClick={handlePickPhotos}>
            Pick Photos
          </Button>
        )}

        {appState === "waiting" && (
          <>
            <CircularProgress />
            <Typography>Waiting for you to finish picking photos...</Typography>
          </>
        )}

        {appState === "browsing" && currentItem && (
          <ImgMediaCard
            imageUrl={`/api/proxy-image?url=${encodeURIComponent(currentItem.mediaFile.baseUrl + "=w500-h500")}`}
            filename={currentItem.mediaFile.filename}
            mediaId={currentItem.id}
            baseUrl={currentItem.mediaFile.baseUrl}
            onNext={handleNext}
          />
        )}

        {appState === "done" && (
          <>
            <Typography variant="h6">All done!</Typography>
            <Button variant="outlined" onClick={() => setAppState("ready")}>
              Pick more photos
            </Button>
          </>
        )}

        {appState === "album" && <Album />}
      </Grid>
    </>
  );
}
