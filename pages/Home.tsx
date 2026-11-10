import { useAuth } from "@/contexts/AuthContext";
import { Loader2 } from "lucide-react";
import Index from "./Index";
import Landing from "./Landing";

// "/" shows the business page to visitors and the app home to logged-in people
const Home = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }
  return user ? <Index /> : <Landing />;
};

export default Home;
