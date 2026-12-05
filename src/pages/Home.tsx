import { useAuth } from "@/contexts/AuthContext";
import Index from "./Index";
import Landing from "./Landing";

// Wait for Supabase to restore the saved session before choosing the
// public or signed-in homepage. This avoids showing login/sign-up controls
// briefly to a signed-in person who refreshes the page.
const Home = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background" aria-label="Loading TheParkingSpace">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" role="status" />
      </main>
    );
  }

  return user ? <Index /> : <Landing />;
};

export default Home;
