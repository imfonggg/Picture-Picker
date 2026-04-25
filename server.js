import "dotenv/config";
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import session from "express-session";
import { google } from "googleapis";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors({ origin: "http://localhost:5173", credentials: true }));
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-secret",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false },
  })
);

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI || "http://localhost:5173/callback"
);

async function getAccessToken(tokens) {
  oauth2Client.setCredentials(tokens);
  const { token } = await oauth2Client.getAccessToken();
  return token;
}

const albumDir = path.join(__dirname, "saved-album");
if (!fs.existsSync(albumDir)) fs.mkdirSync(albumDir);
const albumJson = path.join(__dirname, "google-album.json");

function readAlbum() {
  if (!fs.existsSync(albumJson)) return [];
  try { return JSON.parse(fs.readFileSync(albumJson, "utf8")); } catch { return []; }
}

function writeAlbum(items) {
  fs.writeFileSync(albumJson, JSON.stringify(items, null, 2));
}

// --- Auth routes ---

app.get("/api/auth/login", (req, res) => {
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: [
      "https://www.googleapis.com/auth/photospicker.mediaitems.readonly",
      "openid",
      "email",
      "profile",
    ],
    prompt: "consent",
  });
  res.json({ authUrl });
});

app.post("/api/auth/callback", async (req, res) => {
  try {
    const { tokens } = await oauth2Client.getToken(req.body.code);
    // Fetch the user's Google profile to get a stable user ID
    const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userInfo = await userRes.json();
    req.session.tokens = tokens;
    req.session.userId = userInfo.id;
    req.session.userEmail = userInfo.email;
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/api/auth/status", (req, res) => {
  res.json({
    authenticated: !!req.session.tokens,
    email: req.session.userEmail || null,
  });
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

// --- Picker API routes ---

app.post("/api/picker/create", async (req, res) => {
  if (!req.session.tokens) return res.status(401).json({ error: "Not authenticated" });
  try {
    const token = await getAccessToken(req.session.tokens);
    const response = await fetch("https://photospicker.googleapis.com/v1/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    res.json(await response.json());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/picker/status/:sessionId", async (req, res) => {
  if (!req.session.tokens) return res.status(401).json({ error: "Not authenticated" });
  try {
    const token = await getAccessToken(req.session.tokens);
    const response = await fetch(
      `https://photospicker.googleapis.com/v1/sessions/${req.params.sessionId}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    res.json(await response.json());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/picker/items/:sessionId", async (req, res) => {
  if (!req.session.tokens) return res.status(401).json({ error: "Not authenticated" });
  try {
    const token = await getAccessToken(req.session.tokens);
    const response = await fetch(
      `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${req.params.sessionId}&pageSize=100`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    res.json(await response.json());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Proxy image — required because Picker API baseUrls need an Authorization header
app.get("/api/proxy-image", async (req, res) => {
  if (!req.session.tokens) return res.status(401).end();
  const { url } = req.query;
  if (!url) return res.status(400).end();
  try {
    const token = await getAccessToken(req.session.tokens);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) return res.status(response.status).end();
    res.setHeader("Content-Type", response.headers.get("content-type") || "image/jpeg");
    res.send(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    res.status(500).end();
  }
});

// Serve a saved album image — only accessible to the owner
app.get("/api/album-image/:localFile", (req, res) => {
  if (!req.session.userId) return res.status(401).end();
  const filePath = path.join(albumDir, req.params.localFile);
  console.log("album-image request:", { userId: req.session.userId, filePath, exists: fs.existsSync(filePath) });
  if (!filePath.startsWith(albumDir)) return res.status(400).end();
  if (!fs.existsSync(filePath)) return res.status(404).end();
  res.sendFile(filePath);
});

// Save photo to disk and record it under the current user's ID
app.post("/api/google-save", async (req, res) => {
  if (!req.session.tokens) return res.status(401).json({ error: "Not authenticated" });
  const { id, filename, baseUrl } = req.body;
  if (!id) return res.status(400).json({ error: "No id provided" });

  const saved = readAlbum();
  if (!saved.find((item) => item.id === id && item.userId === req.session.userId)) {
    const ext = filename?.split(".").pop() || "jpg";
    const localFile = `${id}.${ext}`;
    const localPath = path.join(albumDir, localFile);

    try {
      const token = await getAccessToken(req.session.tokens);
      const imgRes = await fetch(`${baseUrl}=w1000-h1000`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (imgRes.ok) {
        fs.writeFileSync(localPath, Buffer.from(await imgRes.arrayBuffer()));
        console.log(`Saved ${filename} for ${req.session.userEmail}`);
      } else {
        console.error(`Image download failed: ${imgRes.status}`);
      }
    } catch (err) {
      console.error("Failed to download image:", err.message);
    }

    saved.push({ id, userId: req.session.userId, filename, localFile, savedAt: new Date().toISOString() });
    writeAlbum(saved);
  }

  res.json({ success: true, total: saved.filter((i) => i.userId === req.session.userId).length });
});

// Return only the current user's saved items
app.get("/api/album", (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: "Not authenticated" });
  const items = readAlbum().filter((i) => i.userId === req.session.userId && i.localFile);
  res.json({ items });
});

app.listen(3001, () => console.log("Server running at http://localhost:3001"));
