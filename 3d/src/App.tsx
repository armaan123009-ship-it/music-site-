import { ErrorBoundary } from './components/ErrorBoundary';
import { ShellLayout } from './components/ShellLayout';
import { VeltProvider, useVelt } from './context/VeltContext';
import { ArtistPage } from './pages/ArtistPage';
import { CoverStudioPage } from './pages/CoverStudioPage';
import { EqStudioPage } from './pages/EqStudioPage';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { PlaylistPage } from './pages/PlaylistPage';
import { ProfilePage } from './pages/ProfilePage';
import { SearchPage } from './pages/SearchPage';

function VeltRouter() {
  const { route } = useVelt();

  switch (route) {
    case 'search':
      return <SearchPage />;
    case 'library':
      return <LibraryPage />;
    case 'playlist':
      return <PlaylistPage />;
    case 'artist':
      return <ArtistPage />;
    case 'eq':
      return <EqStudioPage />;
    case 'studio':
      return <CoverStudioPage />;
    case 'profile':
      return <ProfilePage />;
    case 'home':
    default:
      return <HomePage />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <VeltProvider>
        <ShellLayout>
          <VeltRouter />
        </ShellLayout>
      </VeltProvider>
    </ErrorBoundary>
  );
}
