import Card from "@mui/material/Card";
import CardActions from "@mui/material/CardActions";
import CardMedia from "@mui/material/CardMedia";
import IconButton from "@mui/material/IconButton";
import CheckIcon from "@mui/icons-material/Check";
import ClearIcon from "@mui/icons-material/Clear";
import { Box } from "@mui/material";

interface Props {
  imageUrl: string;
  filename: string;
  mediaId: string;
  baseUrl: string;
  onNext: () => void;
}

export default function ImgMediaCard({ imageUrl, filename, mediaId, baseUrl, onNext }: Props) {
  const handleSave = async () => {
    try {
      const res = await fetch("/api/google-save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id: mediaId, filename, baseUrl }),
      });
      const data = await res.json();
      console.log("Save response:", res.status, data);
    } catch (err) {
      console.error("Save failed:", err);
    }
    onNext();
  };

  const handleDiscard = () => {
    onNext();
  };

  return (
    <Card sx={{ maxWidth: 500 }}>
      <CardMedia
        component="img"
        alt={filename}
        height="500"
        image={imageUrl}
      />
      <CardActions>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <IconButton color="success" size="large" onClick={handleSave}>
            <CheckIcon fontSize="large" />
          </IconButton>
          <IconButton color="error" size="large" onClick={handleDiscard}>
            <ClearIcon fontSize="large" />
          </IconButton>
        </Box>
      </CardActions>
    </Card>
  );
}
