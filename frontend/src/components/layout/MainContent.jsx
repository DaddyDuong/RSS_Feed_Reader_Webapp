import { Box } from '@mui/material';

const drawerWidth = 280;

export default function MainContent({ children, sidebarOpen }) {
  return (
    <Box
      component="main"
      sx={{
        flexGrow: 1,
        p: 3,
        width: { sm: `calc(100% - ${drawerWidth}px)` },
        mt: 8, // Account for AppBar height
        minHeight: 'calc(100vh - 64px)', // Full height minus AppBar
        // Ensure content area has subtle transparency to show gradient
        '& > *': {
          position: 'relative',
        }
      }}
    >
      {children}
    </Box>
  );
}
