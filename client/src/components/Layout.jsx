import { Outlet } from 'react-router-dom';
import { SubjectProvider } from '../context/SubjectContext';
import AppNavbar from './AppNavbar';

export default function Layout() {
  return (
    <SubjectProvider>
      <div className="app-shell">
        <AppNavbar />
        <main className="container-xl py-4 flex-grow-1">
          <Outlet />
        </main>
        <footer className="app-footer">
          <div className="container-xl d-flex flex-wrap justify-content-between gap-2">
            <span>College PYQ Topic Heatmap &amp; Study Planner</span>
            <span>BTech BED Project · VGU Jaipur</span>
          </div>
        </footer>
      </div>
    </SubjectProvider>
  );
}
