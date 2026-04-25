import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import MenuIcon from "@mui/icons-material/Menu";

interface Props {
  onAlbumClick: () => void;
  onHomeClick: () => void;
  onLogoutClick: () => void;
  isAuthenticated: boolean;
  userEmail: string | null;
}

export default function ButtonAppBar({ onAlbumClick, onHomeClick, onLogoutClick, isAuthenticated, userEmail }: Props) {
  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar position="static">
        <Toolbar>
          <IconButton
            size="large"
            edge="start"
            color="inherit"
            aria-label="menu"
            sx={{ mr: 2 }}
            onClick={onHomeClick}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            Picture Picker
          </Typography>
          {isAuthenticated && (
            <>
              {userEmail && (
                <Typography variant="body2" sx={{ mr: 2, opacity: 0.8 }}>
                  {userEmail}
                </Typography>
              )}
              <Button color="inherit" size="large" onClick={onAlbumClick}>
                Album
              </Button>
              <Button color="inherit" size="large" onClick={onLogoutClick}>
                Logout
              </Button>
            </>
          )}
        </Toolbar>
      </AppBar>
    </Box>
  );
}
