import { useAuth } from "@/contexts/AuthContext";
import Index from "./Index";
import Landing from "./Landing";

// Render the public landing page immediately. Once Supabase resolves the
// session, signed-in users move to the app home without blocking public HTML.
const Home = () => {
  const { user, loading } = useAuth();
  return user && !loading ? <Index /> : <Landing />;
};

export default Home;
