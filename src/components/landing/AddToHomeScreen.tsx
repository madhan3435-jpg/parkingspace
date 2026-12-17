import { useEffect, useState } from "react";
import { Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const AddToHomeScreen = () => {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    const ua = window.navigator.userAgent;
    setIsIos(/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    setIsInstalled(window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));

    const handlePrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      setShowIosHelp(false);
    };

    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setIsInstalled(true);
      setInstallPrompt(null);
      return;
    }
    if (isIos) {
      setShowIosHelp((visible) => !visible);
      return;
    }
    // Some browsers only expose installation through their own menu.
    setShowIosHelp((visible) => !visible);
  };

  return (
    <div className="mt-4">
      <Button type="button" variant="outline" onClick={handleInstall} className="h-11 rounded-full border-white/30 bg-white/5 px-5 text-white hover:bg-white/10 hover:text-white">
        <Smartphone className="mr-2 h-4 w-4" aria-hidden />
        Add TPS to Home Screen
      </Button>
      {showIosHelp && (
        <div className="mt-3 max-w-md rounded-xl border border-white/15 bg-white/10 p-4 text-sm text-white/85" role="status">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold text-white">{isIos ? "Install using Safari" : "Install TPS from your browser"}</p>
            <button type="button" onClick={() => setShowIosHelp(false)} aria-label="Close install instructions" className="text-white/70 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          {isIos ? (
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Open this page in Safari.</li>
              <li>Tap the Share button.</li>
              <li>Choose “Add to Home Screen”, then tap Add.</li>
            </ol>
          ) : (
            <p className="mt-2">Open your browser menu (⋮) and choose “Install app” or “Add to Home screen”.</p>
          )}
        </div>
      )}
    </div>
  );
};

export default AddToHomeScreen;
