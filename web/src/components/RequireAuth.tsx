import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../lib/auth";
import { PageSkeleton } from "./Skeleton";

export function RequireAuth() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageSkeleton />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  return <Outlet />;
}
