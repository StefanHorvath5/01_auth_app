"use client";
import { useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "../../lib/AuthProvider";

export default function AuthCallbackPage() {
  const search = useSearchParams();
  const router = useRouter();
  const { setAccessToken, setUser } = useAuth();
  const qs = search.toString();

  useEffect(() => {
    if (!qs) return;
    const accessToken = search.get("accessToken");
    const id = search.get("id");
    const email = search.get("email");
    const role = search.get("role");

    if (accessToken) {
      setAccessToken(accessToken);
      if (id && email && role) setUser({ id, email, role });

      if (typeof window !== "undefined" && window.location.pathname !== "/profile") {
        router.replace("/profile");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);

  return <div>Logging in...</div>;
}
