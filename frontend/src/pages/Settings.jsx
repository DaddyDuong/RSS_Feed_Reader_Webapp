import { Box, Typography } from '@mui/material';

export default function Settings() {
  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 600, mb: 2 }}>
        Settings
      </Typography>
      <Typography variant="body1" color="textSecondary">
        User settings and preferences will be configured here.
      </Typography>
    </Box>
  );
}
