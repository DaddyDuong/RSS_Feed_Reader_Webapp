import { Box, CssBaseline, ThemeProvider } from '@mui/material';
import { BrowserRouter as Router } from 'react-router-dom';
import { useUI } from '../../contexts/UIContext';
import { lightTheme, darkTheme } from '../../theme/theme';
import TopBar from './TopBar';
import Sidebar from './Sidebar';
import MainContent from './MainContent';
import CustomSnackbar from './CustomSnackbar';

export default function AppLayout({ children }) {
  const { theme, sidebarOpen } = useUI();
  const currentTheme = theme === 'light' ? lightTheme : darkTheme;

  return (
    <ThemeProvider theme={currentTheme}>
      <CssBaseline />
      <Router>
        <Box sx={{ display: 'flex', minHeight: '100vh' }}>
          <TopBar />
          <Sidebar />
          <MainContent sidebarOpen={sidebarOpen}>
            {children}
          </MainContent>
          <CustomSnackbar />
        </Box>
      </Router>
    </ThemeProvider>
  );
}
