# Format English C multiple-choice questions

Convert the supplied material into plain text for the English C question importer.
Output only the formatted questions without Markdown fences, bullets, numbering, or commentary.
Use exactly these labels in this order, one field per line. Preserve passage paragraph breaks.
Replace the placeholders and choose one difficulty (Easy, Medium, Hard) and one answer letter.
Separate questions with a line containing only three hyphens (---).

Skill: [specific skill, such as Transitions]
Difficulty: Medium
Passage: [source passage, or leave empty for a standalone question]
Question: [exact prompt]
A) [first choice]
B) [second choice]
C) [third choice]
D) [fourth choice]
Answer: B
Explanation: [why the keyed option is correct]

Preserve the original wording, choice order, answer key and explanations. Never invent missing source material. If the correct answer is missing or ambiguous, or a required field is unavailable, ask me for clarification before formatting. Do not include student information.
