import { Header } from "./Header";
import { Footer } from "./Footer";
import { BottomNav } from "./BottomNav";
import { PageTransition } from "./PageTransition";

interface MainLayoutProps {
  children: React.ReactNode;
  hideFooter?: boolean;
  hideBottomNav?: boolean;
}

export const MainLayout = ({ children, hideFooter = false, hideBottomNav = false }: MainLayoutProps) => {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 pb-24 md:pb-0">
        <PageTransition>{children}</PageTransition>
      </main>
      {!hideFooter && <Footer />}
      {!hideBottomNav && <BottomNav />}
    </div>
  );
};
