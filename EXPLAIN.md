# How VivaPrep works

1. You sign in. Django uses a short-lived token to identify your account and checks ownership whenever you open or answer a session.
2. You upload one source file. Tree-sitter reads its structure without running it.
3. A C++17 module looks for functions, classes, decisions and calls. It ranks important sections and links related code. Python talks to the module through pybind11.
4. Groq reads selected excerpts and asks about code flow, edge cases and efficiency. Each answer gets a score out of ten and feedback. A viva can include up to two follow-ups. If Groq is unavailable, clearly marked local rules estimate how much detail you included.
5. PostgreSQL saves each answer. You can resume from the dashboard. The final percentage averages all answers, including follow-ups. Topics below 70% appear as weak areas. Open an answer in the report to read its feedback again.
