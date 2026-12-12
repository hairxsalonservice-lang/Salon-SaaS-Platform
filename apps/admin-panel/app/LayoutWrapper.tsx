"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSelector, useDispatch } from "react-redux";
import { Menu } from "lucide-react";
import { RootState } from "@/store";
import { hydrateAuth, logoutThunk } from "@/store/slices/authSlice";
import Sidebar from "@/components/layout/Sidebar";

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useDispatch();
  const { user, isAuthenticated, isLoading } = useSelector((state: RootState) => state.auth);
  const [mounted, setMounted] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const hideSidebar = pathname === "/login";

  useEffect(() => {
    setMounted(true);
    dispatch(hydrateAuth() as any);
  }, [dispatch]);

  useEffect(() => {
    if (!mounted || isLoading) return;
    if (!isAuthenticated && pathname !== "/login") {
      router.replace("/login");
    } else if (isAuthenticated && pathname === "/login") {
      router.replace("/dashboard");
    }
  }, [mounted, isLoading, isAuthenticated, pathname, router]);

  if (!mounted || isLoading) {
    return (
      <div className="min-h-screen bg-subtle flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (!isAuthenticated && pathname !== "/login") return null;

  return (
    <div className="min-h-screen bg-subtle">
      {!hideSidebar && user && (
        <Sidebar
          currentPath={pathname}
          name={user.name}
          email={user.email}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onNavigate={(path) => {
            router.push(path);
            setSidebarOpen(false);
          }}
          onLogout={async () => {
            await dispatch(logoutThunk() as any);
            router.replace("/login");
          }}
        />
      )}
      {!hideSidebar && user ? (
        <div className="lg:ml-56 min-h-screen">
          <div className="lg:hidden sticky top-0 z-30 bg-ink text-white px-4 py-3 flex items-center justify-between border-b border-white/10">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <span className="text-xs font-bold tracking-wide">HAIRX HQ</span>
            <div className="w-8" />
          </div>
          <main className="p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      ) : (
        <>{children}</>
      )}
    </div>
  );
}