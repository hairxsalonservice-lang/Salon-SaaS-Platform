"use client";

import { useSelector } from "react-redux";
import { RootState } from "@/store";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { UserRole } from "@/lib/api";
import { canAccess, getDefaultPage, type AppPage } from "@/lib/rbac";

import { tokenStorage } from "@/lib/api-client";

interface ProtectedRouteProps {
  children: React.ReactNode;
  page?: AppPage;
  allowedRoles?: UserRole[];
}

export default function ProtectedRoute({
  children,
  page,
  allowedRoles,
}: ProtectedRouteProps) {
  const router = useRouter();
  const { user, isLoading } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (isLoading) return;

    const hasSession = tokenStorage.getAccessToken() || tokenStorage.getRefreshToken();
    if (!hasSession || !user) {
      router.push("/login");
      return;
    }

    const role = user.role as UserRole;

    // Check page-level access from RBAC config
    if (page && !canAccess(role, page)) {
      router.push(`/${getDefaultPage(role)}`);
      return;
    }

    // Check custom role whitelist if provided
    if (allowedRoles && !allowedRoles.includes(role)) {
      router.push(`/${getDefaultPage(role)}`);
    }
  }, [user, isLoading, router, page, allowedRoles]);

  const hasSession =
    typeof window !== "undefined" &&
    Boolean(tokenStorage.getAccessToken() || tokenStorage.getRefreshToken());
  const role = user?.role as UserRole | undefined;
  const isAuthorized =
    Boolean(hasSession && user && role) &&
    (!page || canAccess(role as UserRole, page)) &&
    (!allowedRoles || allowedRoles.includes(role as UserRole));

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-ash text-sm">Loading...</p>
      </div>
    );
  }

  if (!isAuthorized) {
    return null;
  }

  return <>{children}</>;
}