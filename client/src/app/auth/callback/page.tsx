"use client";
import { useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "../../lib/AuthProvider";
import {
  refresh as apiRefresh,
  getProfile as apiGetProfile,
} from "../../lib/api";

export default function AuthCallbackPage() {
  const search = useSearchParams();
  const router = useRouter();
  const { setAccessToken, setUser } = useAuth();
  const qs = search.toString();

  useEffect(() => {
    if (!qs) return;
    const ok = search.get("ok");

    if (ok === "0") {
      router.replace(`/login`);
      return;
    }

    if (ok === "1") {
      (async () => {
        try {
          const data = await apiRefresh(setAccessToken);
          if (data?.accessToken) {
            const profile = await apiGetProfile(
              data.accessToken,
              setAccessToken
            );
            if (profile) setUser(profile);
            if (
              typeof window !== "undefined" &&
              window.location.pathname !== "/profile"
            ) {
              router.replace("/profile");
            }
            return;
          }
          router.replace("/login");
        } catch {
          router.replace("/login");
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);

  return <div>Logging in...</div>;
}
