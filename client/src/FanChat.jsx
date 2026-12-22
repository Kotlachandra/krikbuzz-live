import { useEffect, useState } from "react";

function mergeMessages(current, incoming) {
    const messages = new Map();

    for (const message of [...current, ...incoming]) {
        messages.set(String(message.id), message);
    }

    return [...messages.values()]
        .sort((a, b) => {
            const first = BigInt(a.id);
            const second = BigInt(b.id);

            return first < second ? -1 : first > second ? 1 : 0;
        })
        .slice(-50);
}

export default function FanChat({ auth, status }) {
    const [messages, setMessages] = useState([]);
    const [text, setText] = useState("");
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [historyError, setHistoryError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        let active = true;

        function receiveMessage(event) {
            setMessages(current =>
                mergeMessages(current, [event.detail])
            );
        }

        window.addEventListener(
            "krikbuzz:chat",
            receiveMessage
        );

        async function loadChat() {
            try {
                const response = await fetch(
                    "/api/matches/demo/chat",
                    { signal: controller.signal }
                );

                if (!response.ok) {
                    throw new Error("Unable to load chat");
                }

                const data = await response.json();

                if (active) {
                    setMessages(current =>
                        mergeMessages(current, data.messages)
                    );

                    setHistoryError("");
                }

            } catch (err) {
                if (active && err.name !== "AbortError") {
                    setHistoryError("Unable to load chat history.");
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        loadChat();

        return () => {
            active = false;
            controller.abort();

            window.removeEventListener(
                "krikbuzz:chat",
                receiveMessage
            );
        };
    }, [status]);

    async function sendMessage(event) {
        event.preventDefault();

        if (!text.trim() || sending || !auth.token) return;
        if (status !== "Live") return;

        setSending(true);
        setError("");

        try {
            const response = await fetch(
                "/api/matches/demo/chat",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${auth.token}`
                    },
                    body: JSON.stringify({
                        text: text.trim()
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Unable to send message"
                );
            }

            setMessages(current =>
                mergeMessages(current, [data.message])
            );

            setText("");

        } catch (err) {
            setError(err.message);
        } finally {
            setSending(false);
        }
    }

    return (
        <section className="panel chat-panel">
            <div className="panel-heading">
                <h2>Fan Chat</h2>
                <span>AI moderated</span>
            </div>

            <div
                className="chat-messages"
                role="log"
                aria-live="polite"
                aria-label="Fan chat messages"
            >
                {loading && <p>Loading chat...</p>}

                {historyError && (
                    <p role="alert">{historyError}</p>
                )}

                {!loading && !historyError &&
                    messages.length === 0 && (
                    <p>No messages yet. Start the conversation!</p>
                )}

                {messages.map(message => (
                    <article
                        className="chat-message"
                        key={message.id}
                    >
                        <div className="chat-meta">
                            <strong>{message.name}</strong>

                            <time dateTime={message.created_at}>
                                {new Date(
                                    message.created_at
                                ).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit"
                                })}
                            </time>
                        </div>

                        <p>{message.text}</p>
                    </article>
                ))}
            </div>

            {auth.user ? (
                <form
                    className="chat-form"
                    onSubmit={sendMessage}
                >
                    <label htmlFor="chat-input">
                        Your message
                    </label>

                    <input
                        id="chat-input"
                        value={text}
                        onChange={event =>
                            setText(event.target.value)
                        }
                        placeholder="Cheer for your team..."
                        maxLength={500}
                        disabled={sending || status !== "Live"}
                        required
                    />

                    <button
                        type="submit"
                        disabled={
                            sending ||
                            !text.trim() ||
                            status !== "Live"
                        }
                    >
                        {sending ? "Checking..." : "Send"}
                    </button>

                    {error && (
                        <p className="chat-error" role="alert">
                            {error}
                        </p>
                    )}
                </form>
            ) : (
                <p>Log in to join the conversation.</p>
            )}
        </section>
    );
}