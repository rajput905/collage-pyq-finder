import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Dashboard from './pages/Dashboard';
import Heatmap from './pages/Heatmap';
import Landing from './pages/Landing';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import Planner from './pages/Planner';
import Questions from './pages/Questions';
import Search from './pages/Search';
import Signup from './pages/Signup';
import Subjects from './pages/Subjects';
import Upload from './pages/Upload';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/heatmap" element={<Heatmap />} />
        <Route path="/planner" element={<Planner />} />
        <Route path="/search" element={<Search />} />
        <Route path="/questions" element={<Questions />} />
        <Route
          path="/upload"
          element={
            <ProtectedRoute roles={['cr', 'admin']}>
              <Upload />
            </ProtectedRoute>
          }
        />
        <Route
          path="/subjects"
          element={
            <ProtectedRoute roles={['cr', 'admin']}>
              <Subjects />
            </ProtectedRoute>
          }
        />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
