import { useState, useEffect } from "react";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";

interface SavedItem {
  id: string;
  filename: string;
  localFile: string;
  savedAt: string;
}

export default function Album() {
  const [items, setItems] = useState<SavedItem[]>([]);

  useEffect(() => {
    fetch("/api/album", { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setItems((d.items || []).filter((i: SavedItem) => i.localFile)));
  }, []);

  if (items.length === 0) {
    return (
      <Box sx={{ mt: 4 }}>
        <Typography color="text.secondary">No photos saved yet.</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 4, maxWidth: 900, mx: "auto", width: "100%" }}>
      <Grid container spacing={2} columns={3}>
        {items.map((item) => (
          <Grid key={item.id} size={1}>
            <Box sx={{ aspectRatio: "1 / 1", overflow: "hidden", borderRadius: 2 }}>
              <img
                src={`/api/album-image/${item.localFile}`}
                alt={item.filename}
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
            </Box>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
