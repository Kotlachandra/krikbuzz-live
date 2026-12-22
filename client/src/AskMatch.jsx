import { useState } from "react";

const suggestions = [
    "Who is the top scorer?",
    "What is the current score?",
    "What is the run rate?",
    "What happened on the last ball?"
];

export default function AskMatch() {
    const [question, setQuestion] = useState("");
    const [askedQuestion, setAskedQuestion] = useState("");
    const [answer, setAnswer] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function askQuestion(value) {
        const query = value.trim();

        if (!query || loading) return;

        setQuestion(query);
        setAskedQuestion(query);
        setLoading(true);
        setAnswer("");
        setError("");

        try {
            const response = await fetch(
                "/api/matches/demo/ask",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        question: query
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Unable to answer question"
                );
            }

            if (typeof data.answer !== "string") {
                throw new Error("Invalid AI response");
            }

            setAnswer(data.answer);

        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    function handleSubmit(event) {
        event.preventDefault();
        askQuestion(question);
    }

    return (
        <section className="panel ask-panel">
            <div className="panel-heading">
                <h2>Ask the Match</h2>
                <span>AI Assistant</span>
            </div>

            <p className="ask-description">
                Ask about live match statistics.
                Answers are based on stored match data.
            </p>

            <div className="ask-suggestions">
                {suggestions.map(item => (
                    <button
                        type="button"
                        key={item}
                        disabled={loading}
                        onClick={() => askQuestion(item)}
                    >
                        {item}
                    </button>
                ))}
            </div>

            <form
                className="chat-form"
                onSubmit={handleSubmit}
            >
                <label htmlFor="match-question">
                    Your question
                </label>

                <input
                    id="match-question"
                    type="text"
                    value={question}
                    maxLength={300}
                    onChange={event =>
                        setQuestion(event.target.value)
                    }
                    placeholder="Ask about this innings..."
                    disabled={loading}
                    required
                />

                <button
                    type="submit"
                    disabled={loading || !question.trim()}
                >
                    {loading ? "Thinking..." : "Ask AI"}
                </button>
            </form>

            {error && (
                <p className="chat-error" role="alert">
                    {error}
                </p>
            )}

            <div aria-live="polite">
                {loading && (
                    <p>Checking match statistics...</p>
                )}

                {answer && (
                    <div className="ask-answer">
                        <p className="ask-question">
                            {askedQuestion}
                        </p>

                        <strong>Match answer</strong>

                        <p>{answer}</p>
                    </div>
                )}
            </div>
        </section>
    );
}