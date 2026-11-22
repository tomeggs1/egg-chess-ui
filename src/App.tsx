import { Routes, Route } from "react-router-dom";
import NoAuthPage from "./pages/NoAuthPage";
import Layout from "./components/Layouts/Layout";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import HelpPage from "./pages/HelpPage";
import DashboardPage from "./pages/DashboardPage";
import AccountPage from "./pages/AccountPage";
import BoardExplorerPage from "./pages/BoardExplorerPage";
import HpTutorialPage from "./pages/HpTutorialPage";
import HpTutorialLessonPage from "./pages/HpTutorialLessonPage";
import GamePage from "./pages/GamePage";
import GameHistoryPage from "./pages/GameHistoryPage";
import StatsPage from "./pages/StatsPage";
import RankingsPage from "./pages/RankingsPage";
import DailyPuzzlePage from "./pages/DailyPuzzlePage";
import HpPuzzlesPage from "./pages/HpPuzzlesPage";
import HpPuzzleSolvePage from "./pages/HpPuzzleSolvePage";
import PuzzleAcademyPage from "./pages/PuzzleAcademyPage";
import AcademyHallPage from "./pages/AcademyHallPage";
import AcademySessionPage from "./pages/AcademySessionPage";
import NotFoundPage from "./pages/NotFoundPage";
import AdminPage from "./pages/AdminPage";
import { GameCatalogProvider } from "./data/GameCatalogContext";
import RequireAuth from "./auth/RequireAuth";
import RequireAdmin from "./auth/RequireAdmin";

export default function App() {
  return (
    <GameCatalogProvider>
      <Routes>
        <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="help" element={<HelpPage />} />
        <Route path="noauth" element={<NoAuthPage />} />
        <Route path="settings/account" element={<AccountPage />} />
        <Route path="learn/board-explorer" element={<BoardExplorerPage />} />
        <Route path="learn/hp-tutorial" element={<HpTutorialPage />} />
        <Route path="learn/hp-tutorial/:theme" element={<HpTutorialLessonPage />} />
        {/* The SAME solve page as /puzzles/hp/:puzzleId, under the lesson — the
            page reads `theme` from the route to know it is in the course. */}
        <Route path="learn/hp-tutorial/:theme/:puzzleId" element={<HpPuzzleSolvePage />} />
        <Route path="rankings" element={<RankingsPage />} />
        <Route path="puzzles/daily" element={<DailyPuzzlePage />} />
        <Route path="puzzles/hp" element={<HpPuzzlesPage />} />
        <Route path="puzzles/hp/:puzzleId" element={<HpPuzzleSolvePage />} />
        <Route path="game/:gameId" element={<GamePage />} />
        {/* Pages with no signed-out variant. The guard waits out the session
            restore before redirecting — see RequireAuth. */}
        <Route element={<RequireAuth />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="play/history" element={<GameHistoryPage />} />
          <Route path="play/stats" element={<StatsPage />} />
          <Route path="puzzles/academy" element={<PuzzleAcademyPage />} />
          {/* Before :phase for readability only — React Router ranks a static segment
              above a dynamic one regardless of order, which is what keeps "session"
              from being taken for a hall slug. */}
          <Route path="puzzles/academy/session" element={<AcademySessionPage />} />
          <Route path="puzzles/academy/:phase" element={<AcademyHallPage />} />
        </Route>
        {/* The nav only shows this link to admins (see NavBar); this guard is
            the actual gate — redirects a non-admin hitting the URL directly. */}
        <Route element={<RequireAdmin />}>
          <Route path="admin" element={<AdminPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </GameCatalogProvider>
  );
}
