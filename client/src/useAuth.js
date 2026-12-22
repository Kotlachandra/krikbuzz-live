import { useEffect, useState } from "react";

export async function api(path, options = {}) {
    const { token, body, method = "GET", signal } = options;

    const headers = {};

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    if (body) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const error = new Error(data.error || "Request failed");
        error.status = response.status;
        throw error;
    }

    return data;
}

function readSession() {
    try {
        return JSON.parse(
            sessionStorage.getItem("krikbuzz-session")
        );
    } catch {
        return null;
    }
}

export default function useAuth() {
    const [session, setSession] = useState(readSession);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const token = session?.token;

    useEffect(() => {
        if (!token) return;

        const controller = new AbortController();

        api("/api/auth/me", {
            token,
            signal: controller.signal
        }).then(data => {
            setSession(previous =>
                previous?.token === token
                    ? { ...previous, user: data.user }
                    : previous
            );
        }).catch(error => {
            if (error.status === 401) {
                sessionStorage.removeItem("krikbuzz-session");
                setSession(null);
            }
        });

        return () => controller.abort();
    }, [token]);

    async function authenticate(mode, body) {
        setBusy(true);
        setError("");

        try {
            const data = await api(`/api/auth/${mode}`, {
                method: "POST",
                body
            });

            sessionStorage.setItem(
                "krikbuzz-session",
                JSON.stringify(data)
            );

            setSession(data);
            return true;

        } catch (error) {
            setError(error.message);
            return false;

        } finally {
            setBusy(false);
        }
    }

    function logout() {
        sessionStorage.removeItem("krikbuzz-session");
        setSession(null);
        setError("");
    }

    return {
        token,
        user: session?.user,
        busy,
        error,
        authenticate,
        logout
    };
}