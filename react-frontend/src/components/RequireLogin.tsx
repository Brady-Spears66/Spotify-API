import type { ReactNode } from "react";
import { Box, Button, Typography } from "@mui/material";
import { login } from "../spofity";

const RequireLogin = ({
  loggedIn,
  children,
}: {
  loggedIn: boolean;
  children: ReactNode;
}) => {
  if (loggedIn) return children;

  return (
    <Box
      display="flex"
      flexDirection="column"
      alignItems="center"
      gap={3}
      mt={8}
      textAlign="center"
    >
      <Typography variant="h5">Log in with Spotify to see this page</Typography>
      <Button
        variant="contained"
        size="large"
        onClick={login}
        sx={{ bgcolor: "#1ED760", color: "black" }}
      >
        Login with Spotify
      </Button>
    </Box>
  );
};

export default RequireLogin;
